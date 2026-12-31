/**
 * Records whose building was looked at one by one (scripts/building-checks.json). The rule of who holds a building stands
 * in scripts/building_checks.py and is used by the full build and by scripts/apply-building-checks.py, which brings the
 * published files up to date from a check alone. Here: the worked cases run, the files are up to date with the checks, the
 * file names no element of the map, no road and no house number, and the records the owner reported stay on their own
 * buildings — two towers whose list gives them one point, and a project whose tower stands 105 m from its point.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, readJSON, readBytes, sha256, ROOT} from './helpers.js';
import {LINK_METHODS, ownBuildings, placeLevel} from '../js/model.js';
import {metresBetween} from '../js/reading.js';
import {sectionsOf, shardOf} from '../js/section.js';
import {stackPlan, stackFeatures, shapesFor, FLOOR_M} from '../js/floor-stack.js';
import {shapeParts, pointInRing, pinFeatures} from '../js/shell/venue-campus.js';

const SIAM = 'ef451e25-0609-4ee5-8d35-f6a4b1567bfa', TWIN = '457e3d15-eb7f-49e0-a1e9-c9cdc083e0fc', RIVA = '1acf8936-f185-4ecd-874a-1f27aeffaeb6';
const python = args => spawnSync('python3', ['-I', ...args], {cwd: ROOT, encoding: 'utf8'});
const missing = python(['--version']).error ? 'python3 is not on this machine' : false;
const doc = readJSON('scripts/building-checks.json');

test('who holds a building: a check, then a name, then every record that matches it', {skip: missing}, () => {
  const run = python(['scripts/building_checks.py']);
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.deepEqual(out.wrong, []);
  assert.ok(out.cases >= 8, `${out.cases} cases`);
});

test('the published files are up to date with the checks, byte for byte', {skip: missing}, () => {
  const run = python(['scripts/apply-building-checks.py', '--check']);
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.equal(JSON.parse(run.stdout).upToDate, true);
});

test('the checks: at least two kinds of facts beside the distance, each with a source; the data says how many and from which file', () => {
  const {raw} = load(), {checks, words, method} = raw.meta.building;
  assert.deepEqual([checks.records, checks.checkedOn, checks.file, checks.sha256], [doc.checks.length, '2026-12-30', 'scripts/building-checks.json', sha256(readBytes('scripts/building-checks.json'))]);
  assert.deepEqual([...method], [...LINK_METHODS]);
  assert.deepEqual(Object.keys(words), ['agreed', 'name', 'size', 'checked', 'plan', 'held', 'none']);
  assert.doesNotMatch(`${words.checked.th} ${words.checked.en} ${words.agreed.th} ${words.agreed.en}`, /ยืนยันแล้ว|เป็นทางการ|\b(verified|official|surveyed)\b/i, 'a desk check, never a survey');
  for (const c of doc.checks) {
    assert.ok(new Set(c.agrees.map(a => a.fact)).size >= 2, c.record);
    for (const a of [...c.agrees, ...c.differs]) assert.ok(a.says && a.source, c.record);
    // No name of a map element, no road and no house number: what a source says is told without them.
    const said = [...c.agrees, ...c.differs, {says: c.study.note}].map(a => a.says).join(' ');
    assert.doesNotMatch(said, /[\u0E01-\u0E3A\u0E40-\u0E4E]|\b(road|soi) \d|\bNo\. ?\d|\d+\/\d+/i, c.record);
  }
});

test('the reading of the whole study: a building two kinds of facts agree on is put in, one they contradict is taken back, and nothing else moves', () => {
  const file = 'scripts/building-links.json', links = readJSON(file), {raw, records} = load(), {links: said, words} = raw.meta.building, c = raw.meta.counts.links;
  const plans = readJSON('scripts/building-plans.json').plans.map(p => p.record);
  const agreed = Object.values(links.agreed).flat(), taken = Object.values(links.held).flat(), held = taken.filter(id => !plans.includes(id)), put = links.links.map(l => l.record), one = doc.checks.map(x => x.record);
  assert.deepEqual([said.found, said.agreed, said.held, said.readOn, said.file, said.sha256], [put.length, agreed.length, held.length, '2026-12-31', file, sha256(readBytes(file))]);
  assert.deepEqual([put.length, agreed.length, taken.length, held.length], [336, 561, 538, 536]);
  assert.equal(new Set([...put, ...agreed, ...taken, ...one]).size, 336 + 561 + 538 + 3, 'a record stands in one part only');
  for (const l of links.links) {
    const r = records.byId.get(l.record);
    assert.ok(new Set(l.facts).size >= 2 && l.facts.every(f => ['name', 'floors', 'pin', 'site', 'buildings'].includes(f)), l.record);
    assert.deepEqual([r.link.how, r.link.own, placeLevel(r)], ['checked', true, 'agreed'], r.name);
    assert.deepEqual(r.link.points, l.buildings.map(b => b.at), r.name);
    assert.equal(l.metres === null, !r.at, `${r.name}: a distance only from a point the page shows`);
    if (l.buildingsInList) assert.ok(r.buildings === l.buildingsInList && r.link.points.length < r.buildings, `${r.name}: one of several buildings`);
  }
  for (const id of held) { const r = records.byId.get(id); assert.deepEqual([r.link, r.held, placeLevel(r)], [null, true, 'address'], r.name); }
  for (const id of agreed) { const r = records.byId.get(id); assert.ok(r.link?.agreed && !r.held, r.name); }
  assert.equal(records.records.filter(r => r.held).length, c.held);
  assert.equal(records.records.filter(r => placeLevel(r) === 'agreed').length, c.agreed);
  // No name of a map element, no address of a source: the file says which kinds of facts agree, never what a private page showed.
  // The one name it keeps is the label the appraisal list itself gives a building (`inList`), and only when it gives every building of the row one.
  assert.doesNotMatch(JSON.stringify(links, (k, v) => (k === 'inList' ? undefined : v)), /[\u0E01-\u0E3A\u0E40-\u0E4E]|https?:|hipflat|ddproperty|propertyhub/i);
  let labelled = 0;
  for (const l of links.links) {
    const names = l.buildings.map(b => b.inList).filter(Boolean), r = records.byId.get(l.record);
    assert.ok([0, l.buildings.length].includes(names.length) && new Set(names).size === names.length, `${r.name}: every building of a row is named, or none`);
    if (names.length) { labelled++; assert.deepEqual(r.link.names, names, r.name); } else assert.equal(r.link.names, undefined, r.name);
  }
  assert.equal(labelled, 36);
  assert.match(words.held.th, /^รู้แค่ที่อยู่ · /); assert.match(words.none.th, /^รู้แค่ที่อยู่ · /); assert.match(words.size.th, /^น่าจะใช่ · /); assert.match(words.name.th, /^น่าจะใช่ · /);
});

test('the records the owner reported stand on their own buildings', () => {
  const {records} = load(), at = id => ownBuildings(records.byId.get(id));
  for (const c of doc.checks) {
    const r = records.byId.get(c.record);
    assert.deepEqual([r.link.how, r.link.own, r.link.metres], ['checked', true, c.metres], r.name);
    assert.deepEqual(r.link.points, c.buildings.map(b => b.at), `${r.name}: the main building first`);
    assert.equal(r.link.points.length, r.buildings, `${r.name}: as many buildings as the list has`);
  }
  // Two records, one point in the list, two towers 120 m apart.
  const [siam, twin] = [SIAM, TWIN].map(id => records.byId.get(id));
  assert.equal(siam.at, twin.at, 'the list gives both one point');
  assert.ok(Math.abs(metresBetween(at(SIAM)[0], at(TWIN)[0]) - 120) < 10);
  assert.deepEqual([siam.topFloor, twin.topFloor], [36, 37]);
  // The two rows of four floors the study had taken are no longer the project's.
  for (const wrong of [[100.54843, 13.68793], [100.54921, 13.68774]]) for (const p of at(RIVA)) assert.ok(metresBetween(p, wrong) > 20, 'not the commercial rows next door');
  assert.ok(metresBetween(at(RIVA)[0], [records.byId.get(RIVA).lon, records.byId.get(RIVA).lat]) > 90, 'the tower stands farther from the list’s point than any building the study took by size');
});

test('the project of six buildings is drawn floor by floor: the tower by its own list, the five low ones by one that is the same for all', () => {
  const features = doc.checks.find(c => c.record === RIVA).buildings.map((b, i) => ({type: 'Feature', geometry: {type: 'Polygon', coordinates: [[b.at, b.at, b.at, b.at]]},
    properties: {site_point: i, height_m: b.levelsInMap ? b.levelsInMap * 3.66 : 5, base_m: 0, height_status: 'basemap_render_height'}}));
  const set = sectionsOf(readJSON(`data/floors/${shardOf(RIVA)}.json`), RIVA)[0], link = load().records.byId.get(RIVA).link;
  const plan = stackPlan({features, set, link, heightKnown: true});
  assert.deepEqual([plan.mode, plan.why], ['floors', '']);
  assert.deepEqual(plan.buildings.map(b => [b.point, b.name, b.estimated]), [[0, 'A', false], [1, 'B1', true], [2, 'B2', true], [3, 'B3', true], [4, 'B4', true], [5, 'C', true]]);
  assert.deepEqual(plan.buildings[1].names, ['B1', 'B2', 'B3', 'B4', 'C']);
});

test('buildings no map holds yet come from the plan their project publishes: placed by at least two other sources, named as the list names them, with the page they were read on', () => {
  const file = 'scripts/building-plans.json', plans = readJSON(file).plans, {raw, records} = load(), said = raw.meta.building.plans;
  assert.deepEqual([said.file, said.sha256, Object.keys(said.records)], [file, sha256(readBytes(file)), plans.map(p => p.record)]);
  for (const p of plans) {
    const r = records.byId.get(p.record), set = sectionsOf(readJSON(`data/floors/${shardOf(p.record)}.json`), p.record)[0];
    const sure = p.placedBy.filter(x => x.metres <= 10 || x.share >= 0.8);
    assert.ok(new Set(sure.map(x => x.from)).size >= 2 && p.placedBy.every(x => x.what && x.from && !(x.metres > 20)), 'two sources that do not lean on each other put the buildings on the same spot');
    assert.equal(p.withinM, Math.max(5, ...p.placedBy.map(x => x.metres || 0)), 'the source that agrees least is told'); assert.ok(readJSON(p.plan).plan.buildings.length === p.buildings.length, 'what was measured is kept');
    assert.deepEqual([r.link.how, r.link.own, r.held, placeLevel(r), r.link.metres], ['plan', true, false, 'agreed', p.metres], r.name);
    assert.deepEqual(r.link.shapes.map(s => [s.name, s.floors, s.from]), p.buildings.map(b => [b.inList, b.floors, b.upper?.from]));
    for (const s of r.link.shapes.filter(s => s.base)) { assert.ok(s.from > 1 && s.from <= s.floors); const rooms = set.buildings.find(b => b.name === s.name); assert.ok(rooms, s.name); }
    assert.equal(r.link.shapes.length, r.buildings, 'as many buildings as the list has');
    assert.equal(Math.max(...p.buildings.map(b => b.floors)), r.topFloor, 'the tallest has the list’s top floor');
    r.link.shapes.forEach((s, i) => {
      assert.ok(pointInRing(r.link.points[i], s.ring), `${s.name}: its point stands in it`);
      assert.deepEqual(s.ring[0], s.ring.at(-1), 'closed');
      r.link.shapes.forEach((o, k) => { if (k !== i) for (const v of o.ring) assert.ok(!pointInRing(v, s.ring), `${s.name} and ${o.name} do not run into each other`); });
    });
    assert.match(said.records[p.record].url, /^https:\/\//); assert.equal(said.records[p.record].withinM, p.withinM);
    // Drawn: each building by its own price list, as high as its floors.
    const parts = shapeParts(shapesFor(r.link.shapes)), plan = stackPlan({features: pinFeatures(r.id, {parts, method: 'listed'}), set, link: r.link, heightKnown: true});
    assert.deepEqual([plan.mode, plan.why], ['floors', '']);
    assert.deepEqual(plan.buildings.map(b => [b.name, b.names, b.estimated]), p.buildings.map(b => [b.inList, [b.inList], true]));
    // As high as the floors its list names: a list with a half floor (0.5, beside the ground floor) has one more than the project counts.
    plan.buildings.forEach((b, i) => assert.ok([0, 1].includes(Math.round(b.heightM / FLOOR_M) - p.buildings[i].floors), `${b.name}: ${b.heightM / FLOOR_M} floors drawn`));
    // A tower on a wider base: the floors below it have the outline of the base, the floors with rooms that of the tower.
    const slabs = stackFeatures(plan, {colourOf: () => '#123456'}).features.filter(f => f.properties.role === 'floor');
    const span = f => { const o = f.geometry.coordinates[0]; return Math.abs(o.slice(1).reduce((s, q, i) => s + (o[i][0] - o[0][0]) * (q[1] - o[0][1]) - (q[0] - o[0][0]) * (o[i][1] - o[0][1]), 0)); };
    for (const b of p.buildings.filter(b => b.upper)) {
      const mine = slabs.filter(f => f.properties.building === b.inList), first = mine.filter(f => f.properties.level === b.upper.from);
      assert.equal(first.length, 1, `${b.inList}: one slab for floor ${b.upper.from}`);
      const low = mine.filter(f => f.properties.base < first[0].properties.base), high = mine.filter(f => f.properties.base >= first[0].properties.base);
      assert.ok(low.length && high.length && low.length + high.length === plan.buildings.find(x => x.name === b.inList).slots, `${b.inList}: every floor once`);
      for (const f of low) assert.ok(span(f) > span(first[0]) * 1.2, `${b.inList}: a floor below ${b.upper.from} has the outline of the base`);
      for (const f of high) assert.ok(Math.abs(span(f) / span(first[0]) - 1) < 0.01, `${b.inList}: a floor from ${b.upper.from} has the outline of the tower`);
    }
  }
  // The project the owner showed: three towers in a row, 39, 53 and 59 floors, about 40 m apart.
  const park = records.byId.get('b96a046e-d74c-4978-9d0d-b4400c6fc6ef');
  assert.deepEqual(park.link.shapes.map(s => s.floors), [39, 53, 59]);
  for (const [a, b] of [[0, 1], [1, 2]]) assert.ok(Math.abs(metresBetween(park.link.points[a], park.link.points[b]) - 41) < 5);
  assert.match(raw.meta.building.words.plan.th, /ผังที่โครงการเผยแพร่/); assert.match(raw.meta.building.words.plan.en, /site plan the project publishes/);
});

test('the page stands a tied record in its building, not at the list’s point: the tag, and where the shell goes on reading', () => {
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /const \[lon, lat\] = ownBuildings\(r\)\?\.\[0\] \|\| \(Number\.isFinite\(r\.lon\) \? \[r\.lon, r\.lat\] : r\.link\.points\[0\]\);/);
});
