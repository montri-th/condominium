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
import {stackPlan} from '../js/floor-stack.js';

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
  assert.deepEqual(Object.keys(words), ['agreed', 'name', 'size', 'checked', 'held', 'none']);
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
  const agreed = Object.values(links.agreed).flat(), held = Object.values(links.held).flat(), put = links.links.map(l => l.record), one = doc.checks.map(x => x.record);
  assert.deepEqual([said.found, said.agreed, said.held, said.readOn, said.file, said.sha256], [put.length, agreed.length, held.length, '2026-12-31', file, sha256(readBytes(file))]);
  assert.deepEqual([put.length, agreed.length, held.length], [112, 567, 586]);
  assert.equal(new Set([...put, ...agreed, ...held, ...one]).size, 112 + 567 + 586 + 3, 'a record stands in one part only');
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
  assert.doesNotMatch(readBytes(file).toString('utf8'), /[\u0E01-\u0E3A\u0E40-\u0E4E]|https?:|hipflat|ddproperty|propertyhub/i);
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

test('the page stands a tied record in its building, not at the list’s point: the tag, and where the shell goes on reading', () => {
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /const \[lon, lat\] = ownBuildings\(r\)\?\.\[0\] \|\| \(Number\.isFinite\(r\.lon\) \? \[r\.lon, r\.lat\] : r\.link\.points\[0\]\);/);
});
