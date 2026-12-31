/**
 * The shipped data against the rule of this release: every record of the appraisal list is in the default view with its
 * status; the two numbers (all records · those that pass the research register's count rule) come from the same
 * records; an area total holds every record once; a point is drawn only with the cue of a position that is not
 * verified, never for a record whose point or area the register holds or finds in conflict, and never outside the
 * record's province.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {load, readJSON, readBytes, sha256, ROOT} from './helpers.js';
import {filterUnits, filterRecords, summarize, statusMixOf, provinceTotals, tableCount, COHORTS, POINT_CODES, STATUS_FILTERS, isDrawn,
  priceSummary, priceOf, hiddenTop, districtsOf, provinceRows, ownBuildings, percentileOf, inStatus, provinces} from '../js/model.js';
import {shardOf} from '../js/section.js';

const N = 8559, M = 8060, CONFLICT = 286, NO_AREA = 213;

test('both numbers: 8,559 records of the appraisal list, 8,060 pass the count rule, 499 wait (286 + 213)', () => {
  const {raw, data, records, report} = load();
  const c = raw.meta.counts;
  assert.deepEqual([c.records, c.counted, c.waiting.area_conflict, c.waiting.no_area], [N, M, CONFLICT, NO_AREA]);
  assert.equal(c.records, c.counted + c.waiting.area_conflict + c.waiting.no_area);
  assert.deepEqual(report.counts, c, 'the build report and the data file state the same counts');
  assert.equal(c.appraisalIds, N, 'one record per id of the appraisal export');
  assert.equal(c.masterIds, 8346, 'the research register holds 8,346 of them');
  assert.equal(c.appraisalIds - c.masterIds, NO_AREA, 'the 213 others are in the appraisal export only');
  assert.equal(c.masterIds - c.counted, CONFLICT, 'the register holds 286 of its ids for an area conflict');
  assert.equal(raw.meta.countRule.catalogCheck.levelRows, M, 'the register’s own catalogue marks the same 8,060');
  assert.deepEqual(raw.meta.show, {rule: raw.meta.show.rule, ruleTh: raw.meta.show.ruleTh, records: N, counted: M, waiting: {area_conflict: CONFLICT, no_area: NO_AREA}});
  assert.match(raw.meta.show.rule, /at the owner’s request/);
  assert.match(raw.meta.show.ruleTh, /ตามที่เจ้าของขอ/);
  assert.equal(records.records.length, N);
  assert.equal(records.counted.length, M);
  assert.equal(records.waiting.length, CONFLICT + NO_AREA);
  assert.equal(data.country.records, N);
  assert.equal(data.country.counted, M);
});

test('the default view shows every record: no filter leaves none out, and each has one status with its words', () => {
  const {raw, data, records} = load();
  assert.equal(STATUS_FILTERS[0], '', 'the default status filter is every status');
  const units = filterUnits(data.units, {}, data.groups);
  const s = summarize(units);
  assert.deepEqual([s.records, s.counted, s.waiting], [N, M, CONFLICT + NO_AREA]);
  assert.equal(filterRecords(records.records, {}).length, N);
  const by = Object.fromEntries(COHORTS.map(c => [c, 0]));
  for (const r of records.records) {
    assert.ok(COHORTS.includes(r.cohort), r.id);
    by[r.cohort]++;
    assert.equal(r.counted, r.cohort === 'counted');
  }
  assert.deepEqual(by, {counted: M, area_conflict: CONFLICT, no_area: NO_AREA});
  for (const c of COHORTS) for (const k of ['th', 'en', 'short', 'shortEn']) assert.ok(raw.meta.status[c][k], `${c}.${k}`);
  assert.match(raw.meta.status.area_conflict.th, /^รอตรวจพื้นที่ · /);
  assert.match(raw.meta.status.no_area.en, /^Waits for a check · /);
  assert.deepEqual(statusMixOf(units, data.groups).map(x => x.records), [M, CONFLICT, NO_AREA]);
});

test('one filter away: the status filter gives the 8,060, the 499 and each reason', () => {
  const {data, records} = load();
  const of = status => [summarize(filterUnits(data.units, {status}, data.groups)).records, filterRecords(records.records, {status}).length];
  assert.deepEqual(of('counted'), [M, M]);
  assert.deepEqual(of('waiting'), [CONFLICT + NO_AREA, CONFLICT + NO_AREA]);
  assert.deepEqual(of('area_conflict'), [CONFLICT, CONFLICT]);
  assert.deepEqual(of('no_area'), [NO_AREA, NO_AREA]);
  // A status the page does not know is no filter at all (never an empty page by a typed address).
  assert.equal(summarize(filterUnits(data.units, {status: 'verified'}, data.groups)).records, N);
});

test('every record has a province and a district of the area index; nobody is left without a province', () => {
  const {records, index} = load();
  const codes = new Set(provinces().map(p => p.code));
  assert.equal(codes.size, 77);
  let noProvince = 0;
  for (const r of records.records) {
    if (!r.province) { noProvince++; continue; }
    assert.ok(codes.has(r.province), `${r.id}: ${r.province}`);
    const area = index.byId.get(r.district);
    assert.ok(area, `${r.id}: district ${r.district}`);
    assert.equal(area.province, r.province, `${r.id}: the district belongs to the province`);
    assert.ok(r.unit && r.unit.id === r.district);
    // A record that passes the count rule is placed by the appraisal map (with its subdistrict) unless the appraisal list names
    // another district; that one, like a waiting record, by the district and province the appraisal list states.
    const byCode = r.counted && r.other?.from !== 'map';
    assert.equal(r.basis, byCode ? 'map' : 'list');
    if (byCode) assert.ok(r.sub?.code?.startsWith(r.district), `${r.id}: subdistrict ${r.sub?.code} of district ${r.district}`);
    else assert.equal(r.sub, null);
  }
  assert.equal(noProvince, 0, 'no record is “province not stated” in this release');
});

test('an area total holds every record once: ids are unique, and districts, provinces and the country add up', () => {
  const {data, records} = load();
  assert.equal(new Set(records.records.map(r => r.id)).size, N, 'no id twice: nothing is counted as a duplicate or a component');
  // district rows = the records of the district, per status and use group
  const want = new Map();
  for (const r of records.records) {
    let m = want.get(r.district);
    if (!m) want.set(r.district, m = COHORTS.map(() => data.groups.map(() => 0)));
    m[COHORTS.indexOf(r.cohort)][r.group.index]++;
  }
  assert.equal(data.units.length, want.size);
  for (const u of data.units) assert.deepEqual(u.m, want.get(u.id), `district ${u.id}`);
  // provinces = the sum of their districts; the country = the sum of the provinces
  const byProvince = provinceTotals(data.units);
  let records2 = 0, counted2 = 0;
  for (const code of data.provinces) {
    const a = data.areaTotals.get(code), p = byProvince.get(code);
    assert.equal(a.records, p?.records || 0, code);
    assert.equal(a.counted, p?.counted || 0, code);
    records2 += a.records; counted2 += a.counted;
  }
  assert.deepEqual([records2, counted2], [N, M]);
  for (let c = 0; c < COHORTS.length; c++) for (let k = 0; k < data.groups.length; k++) {
    assert.equal(data.country.m[c][k], data.units.reduce((n, u) => n + u.m[c][k], 0), `country ${COHORTS[c]} × ${data.groups[k].id}`);
  }
  assert.equal([...data.areaTotals.values()].filter(a => a.records > 0).length, 51, '51 provinces hold a record');
  assert.equal(data.units.length, 176);
});

test('use groups are explicit lists of the appraisal list’s own use labels; every record is in exactly one', () => {
  const {raw, data, records} = load();
  const seen = new Map();
  for (const g of raw.meta.groups) for (const u of g.uses) { assert.ok(!seen.has(u), `use “${u}” in two groups`); seen.set(u, g.id); }
  for (const r of records.records) assert.equal(seen.get(r.use), r.group.id, `${r.id}: ${r.use}`);
  assert.deepEqual(data.groups.map(g => tableCount(data.country.m, '', g.index)), [5661, 600, 1661, 127, 510]);
  assert.deepEqual(data.groups.map(g => tableCount(data.country.m, 'counted', g.index)), [5274, 584, 1652, 124, 426]);
});

test('a counted record whose list names another district stands in the list’s district, without a subdistrict or a pin, on a building only when the evidence agrees on it, and names the map’s statement', () => {
  const {records, index} = load();
  const moved = records.records.filter(r => r.counted && r.basis === 'list');
  assert.equal(moved.length, 187);
  const inProvince = moved.filter(r => r.other?.province !== index.provinceById.get(r.province).name);
  assert.equal(inProvince.length, 17, 'of them in another province too');
  for (const r of moved) {
    assert.equal(r.sub, null, `${r.id}: no subdistrict`);
    assert.equal(r.point, 'held', r.id);
    assert.ok(!r.at, `${r.id}: no pin`);
    assert.ok(!r.link || r.link.how === 'checked', `${r.id}: a building only by a check`);
    assert.equal(r.other?.from, 'map', `${r.id}: the map’s statement is named`);
    assert.ok(r.other.district && r.other.sub && r.other.province, r.id);
    const here = index.byId.get(r.district);
    assert.ok(here.name !== r.other.district || index.provinceById.get(r.province).name !== r.other.province, `${r.id}: the two statements differ`);
  }
  assert.equal(moved.filter(r => r.link).length, 10, 'ten of them have a known building');
  // The example the rule was made for: a condominium named after Sukhumvit 52 no longer stands in Pathum Wan.
  const named = moved.find(r => r.name === 'ควินทารา อาเท่ สุขุมวิท 52');
  assert.deepEqual([named.district, named.other.district, named.other.sub], ['1009', 'ปทุมวัน', 'ปทุมวัน']);
});

test('no counted record is left whose two area statements differ silently, and no drawn point is shared by records of several list districts', () => {
  const {raw, records, points, index} = load();
  const counted = records.records.filter(r => r.counted);
  // A counted record stands where the register's code puts it only if the list names no other district (the data states no second
  // statement); where one is named, the record stands in the list's district and shows the map's statement.
  assert.equal(counted.filter(r => r.basis === 'map' && r.other).length, 0);
  assert.equal(counted.filter(r => r.basis === 'list' && !r.other).length, 0);
  assert.equal(raw.meta.counts.listAreaDiffers.district, counted.filter(r => r.other).length);
  for (const r of counted) if (r.sub) assert.ok(r.sub.code.startsWith(r.district) && index.byId.has(r.district), r.id);
  for (const list of points.byKey.values()) assert.equal(new Set(list.map(r => r.district)).size, 1, `${list[0].id}: one district at one point`);
  assert.deepEqual(raw.meta.counts.points.sharedSeveralListDistricts, {places: 0, records: 0});
});

/* ---------- points ---------- */

const R = 6371008.8, rad = Math.PI / 180;
/** Metres from a point to a segment (equirectangular, fine at these distances). */
function toSegment([x, y], [ax, ay], [bx, by]) {
  const k = Math.cos(y * rad);
  const px = (x - ax) * k, py = y - ay, qx = (bx - ax) * k, qy = by - ay;
  const len = qx * qx + qy * qy;
  const t = len ? Math.max(0, Math.min(1, (px * qx + py * qy) / len)) : 0;
  return Math.hypot(px - t * qx, py - t * qy) * rad * R;
}
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** 0 inside the province frame, else the metres to its outline. */
function metresOutside(point, geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let best = Infinity;
  for (const rings of polygons) {
    if (inRing(point, rings[0]) && !rings.slice(1).some(h => inRing(point, h))) return 0;
    for (const ring of rings) for (let i = 1; i < ring.length; i++) best = Math.min(best, toSegment(point, ring[i - 1], ring[i]));
  }
  return best;
}

test('points: 7,774 drawn, every one with the cue of a position that is not verified, none where the register holds or disputes it', () => {
  const {raw, records, points, pointsRaw} = load();
  const c = raw.meta.counts.points;
  const drawn = records.records.filter(r => r.at);
  assert.equal(drawn.length, 7774);
  assert.deepEqual([c.drawn, c.verified, c.unverified], [7774, 0, 7774]);
  assert.deepEqual([pointsRaw.meta.points, pointsRaw.meta.verified, pointsRaw.meta.unverified], [7774, 0, 7774]);
  assert.equal(pointsRaw.meta.published, true);
  assert.match(pointsRaw.meta.drawn, /at the owner’s request/);
  for (const r of records.records) {
    assert.ok(POINT_CODES.includes(r.point), r.id);
    assert.equal(Boolean(r.at), isDrawn(r.point), `${r.id}: a point exactly when its code is a drawn one`);
    if (r.at) assert.equal(r.point, 'unverified', r.id);
    // The register holds the area of every area-conflict record: no point for any of them.
    if (r.cohort === 'area_conflict') assert.equal(r.point, 'held', r.id);
  }
  const by = {};
  for (const r of records.records) { by[r.cohort] ||= {}; by[r.cohort][r.point] = (by[r.cohort][r.point] || 0) + 1; }
  assert.deepEqual(by.counted, {unverified: 7756, held: 224, conflict: 77, none: 3});
  assert.deepEqual(by.area_conflict, {held: 286});
  assert.deepEqual(by.no_area, {unverified: 18, outside: 16, none: 179});
  // The master selected no point: nothing here is called verified.
  assert.equal(raw.meta.geometry.masterSelectedCoordinateFields, 0);
  assert.deepEqual(raw.meta.geometry.verifiedStatuses, []);
  assert.equal(raw.meta.geometry.words.unverified.th, 'ตำแหน่งยังไม่ยืนยัน');
  assert.equal(raw.meta.geometry.words.unverified.en, 'Position not verified');
  // places: one mark per point; the records that share one stay separate records
  assert.equal(points.keys.length, 5458);
  const sizes = [...points.byKey.values()].map(l => l.length);
  assert.equal(sizes.filter(n => n === 1).length, 4353);
  assert.equal(sizes.filter(n => n > 1).length, 1105);
  assert.equal(sizes.filter(n => n > 1).reduce((a, b) => a + b, 0), 3421);
  assert.equal(Math.max(...sizes), 36);
  assert.deepEqual([c.places, c.alone, c.sharedPlaces, c.sharedRecords, c.largestShare], [5458, 4353, 1105, 3421, 36]);
});

test('every drawn point lies in the province the page shows the record in, within 2 km of its frame', () => {
  const {raw, records, provincesGeo} = load();
  const frames = new Map(provincesGeo.features.map(f => [f.id ?? f.properties.id, f.geometry]));
  assert.equal(raw.meta.geometry.borderToleranceM, 2000);
  let worst = 0;
  for (const r of records.records) {
    if (!r.at) continue;
    const d = metresOutside([r.lon, r.lat], frames.get(r.province));
    worst = Math.max(worst, d);
    assert.ok(d <= 2000, `${r.id}: ${Math.round(d)} m outside ${r.province}`);
  }
  assert.ok(worst <= 2000);
});

test('the points file lists nothing for a record without a drawn point, and is in the order of the records file', () => {
  const {recordsRaw, pointsRaw, records} = load();
  assert.equal(pointsRaw.x.length, N);
  assert.equal(pointsRaw.y.length, N);
  assert.equal(pointsRaw.meta.idsSha256, recordsRaw.meta.idsSha256, 'both files name the same ids in the same order');
  records.records.forEach((r, i) => {
    const has = pointsRaw.x[i] != null && pointsRaw.y[i] != null;
    assert.equal(has, isDrawn(r.point), r.id);
    if (!has) { assert.equal(pointsRaw.x[i], null); assert.equal(pointsRaw.y[i], null); }
  });
});

/* ---------- prices ---------- */

test('appraisal prices: baht per square metre, the latest effective set per record; every area summary equals the summary of its records', () => {
  const {raw, data, records} = load(), scale = data.scale;
  assert.deepEqual(raw.meta.price.unit, {th: 'บาทต่อตารางเมตร', en: 'baht per square metre', short: 'บาท/ตร.ม.', shortEn: 'baht/sq m'});
  for (const r of records.records) {
    if (r.res) { assert.ok(r.res.min <= r.res.median && r.res.median <= r.res.max && r.res.n >= 1, r.id); assert.ok(r.res.min > 0, r.id); }
    for (const o of r.old) assert.ok(o.effective < r.effective || !r.effective, `${r.id}: an earlier set carries an earlier effective date`);
  }
  assert.equal(records.records.filter(r => r.res).length, 8423);
  assert.equal(records.counted.filter(r => r.res).length, 7936);
  assert.equal(records.records.filter(r => r.old.length).length, 6019);
  assert.deepEqual(priceOf(data.country.pa[0]), priceSummary(records.records, scale));
  assert.deepEqual(priceOf(data.country.pc[0]), priceSummary(records.counted, scale));
  for (const u of data.units) {
    const list = records.byDistrict.get(u.id) || [];
    assert.deepEqual(u.price, priceSummary(list, scale), `district ${u.id}`);
    assert.deepEqual(priceOf(u.pc[0]), priceSummary(list.filter(r => r.counted), scale), `district ${u.id} counted`);
  }
  // …and under every use group, for the provinces too (what the filters read)
  for (const status of ['', 'counted']) for (const g of data.groups) for (const row of provinceRows(filterUnits(data.units, {status, type: g.id}, data.groups), {data, status, type: g.id})) {
    assert.deepEqual(row.price, priceSummary(records.records.filter(r => r.province === row.code && r.group.id === g.id && inStatus(r, status)), scale), `${row.code} ${status} ${g.id}`);
  }
});

test('the national scale: 40 cuts and 6 ticks are percentiles of the condominiums’ own medians, the five tiers start at P0, P25, P50, P75 and P90', () => {
  const {raw, data, records} = load(), scale = data.scale;
  const medians = records.records.filter(r => r.res).map(r => r.res.median).sort((a, b) => a - b);
  assert.equal(scale.of, medians.length);
  assert.deepEqual([...scale.cuts], Array.from({length: 40}, (_, i) => percentileOf(medians, ((i + 0.5) / 40) * 100)));
  assert.deepEqual(scale.ticks.map(t => [t.p, t.value]), [[10, 9800], [25, 15000], [50, 34150], [75, 56500], [90, 80500], [99, 171000]]);
  for (const t of scale.ticks) assert.equal(t.value, percentileOf(medians, t.p));
  assert.deepEqual(scale.tiers.map(t => [t.id, t.from, t.value]), [['low', 0, 3050], ['lowmid', 25, 15000], ['upmid', 50, 34150], ['high', 75, 56500], ['top', 90, 80500]]);
  assert.deepEqual([scale.lowest, scale.highest, scale.highestPrice], [3050, 433500, 506400]);
  assert.deepEqual(raw.meta.counts.price.tiers, [2072, 2134, 2111, 1260, 846]);
  assert.deepEqual(priceOf(data.country.pa[0]).tiers, raw.meta.counts.price.tiers);
  assert.equal(raw.meta.counts.price.holdingTop, 1048, 'condominiums that hold a unit priced in the country’s top 10 %');
  // a tier is the tier of the record's own median
  for (const r of records.records) if (r.res) assert.equal(r.tier, scale.tiers.filter(t => r.res.median >= t.value).at(-1)?.index ?? 0, r.id);
  assert.equal(raw.meta.price.fewBelow, 5);
  assert.equal(raw.meta.price.upperPercentile, 90);
});

test('areas whose median hides an upper group: median below the country’s, yet top-tier units; ranked by the number of top-tier condominiums', () => {
  const {data} = load();
  const list = hiddenTop(districtsOf(data.units, 'records'), data.scale);
  assert.equal(list.length, 22);
  assert.deepEqual(list.slice(0, 5).map(x => [x.name, x.price.median, x.price.tiers[4], x.price.holding]), [['บางนา', 28750, 12, 13], ['บางกะปิ', 16450, 9, 10], ['บางกอกน้อย', 27800, 8, 8], ['สวนหลวง', 21250, 6, 11], ['บางเขน', 22825, 6, 8]]);
  for (const x of list) assert.ok(x.price.median < data.scale.median && x.price.holding > 0, x.id);
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].price.tiers[4] >= list[i].price.tiers[4], 'never by the median');
  const phli = list.find(x => x.name === 'บางพลี');
  assert.deepEqual([phli.price.n, phli.price.median, phli.price.tiers[4], phli.price.holding], [157, 15000, 3, 4]);
});

/* ---------- the prices floor by floor, the buildings, the units ---------- */

test('floor files: 64 shards that hold every record once, within the budget of the portal', () => {
  const {raw, records, report} = load();
  const names = readdirSync(join(ROOT, 'data/floors')).sort();
  assert.deepEqual(names, Array.from({length: 64}, (_, i) => `${i.toString(16).padStart(2, '0')}.json`));
  let bytes = 0, held = 0;
  const digest = [];
  for (const name of names) {
    const size = statSync(join(ROOT, 'data/floors', name)).size;
    bytes += size;
    assert.ok(size <= 300_000, `${name}: ${size} bytes`);
    digest.push(`${name} ${sha256(readBytes(`data/floors/${name}`))}`);
    const file = readJSON(`data/floors/${name}`);
    assert.equal(file.meta.appraisalSha256, raw.meta.appraisal.sha256);
    for (const id of Object.keys(file.records)) { assert.equal(`${shardOf(id)}.json`, name, id); assert.ok(records.byId.has(id), id); held++; }
  }
  assert.equal(held, N);
  assert.ok(bytes <= 12_000_000, `${bytes} bytes in all`);
  assert.deepEqual(report.floorFiles.sha256, sha256(digest.join('\n')), 'the build report names the same files');
  assert.equal(report.floorFiles.bytes, bytes);
  assert.ok(statSync(join(ROOT, 'data/records.json')).size <= 2_400_000);
});

test('floor files agree with the record: the lowest and the highest residential price, the priced floors, the top floor', () => {
  const {raw, records} = load();
  const f = raw.meta.counts.floors;
  assert.deepEqual([f.recordsWithResidentialFloor, f.highestFloor, f.unread.names, f.unread.records], [8423, 86, 27, 95]);
  let priced = 0;
  for (let i = 0; i < 64; i += 5) {
    const file = readJSON(`data/floors/${i.toString(16).padStart(2, '0')}.json`), room = file.classes.map(c => /^(room|penthouse)([*+@]|$)/.test(c));
    for (const [id, sets] of Object.entries(file.records)) {
      const r = records.byId.get(id), [effective, buildings] = sets[0], prices = [], floors = new Set();
      assert.equal(effective, r.effective, `${id}: the latest set first`);
      buildings.forEach(([, levels, , units = [], unread = []], b) => {
        for (const [level, ...cells] of levels) for (let k = 0; k < cells.length; k += 2) if (room[cells[k]]) { prices.push(cells[k + 1]); floors.add(`${b}:${level}`); }
        for (const [k, price, low, high] of units) if (room[k]) { prices.push(price); floors.add(`${b}:${low}`); floors.add(`${b}:${high}`); }
        for (const [, k, price] of unread) if (room[k] && price) prices.push(price);
      });
      if (r.res) assert.deepEqual([Math.min(...prices), Math.max(...prices)], [r.res.min, r.res.max], id);
      else assert.equal(prices.length, 0, id);
      assert.equal(floors.size, r.pricedFloors, id);
      priced++;
    }
  }
  assert.ok(priced > 1500);
});

test('buildings: a link is published by the same name, by a check, or from probability 0.5; one that several records match is nobody’s own', () => {
  const {raw, records} = load();
  const c = raw.meta.counts.links;
  assert.deepEqual([c.own, c.shared, c.held, c.named_as_another_record, c.below_threshold, c.no_building_near, c.no_point], [3010, 2025, 536, 9, 1661, 545, 773]);
  assert.deepEqual([c.agreed, c.byName, c.bySize, c.byCheck, c.byPlan, c.severalBuildings], [826, 408, 4286, 339, 2, 635]);
  assert.equal(c.own + c.shared + c.held + c.named_as_another_record + c.below_threshold + c.no_building_near + c.no_point, N, 'every record has one link status');
  const owners = new Map();
  let own = 0, shared = 0;
  for (const r of records.records) {
    if (!r.link) { assert.equal(ownBuildings(r), null); continue; }
    assert.ok(r.at || ['checked', 'plan'].includes(r.link.how), `${r.id}: a link starts from a drawn point, from a check or from a plan`);
    assert.ok(['name', 'checked', 'plan'].includes(r.link.how) || r.link.p >= raw.meta.building.minProbability, r.id);
    assert.ok(r.link.points.length >= 1, r.id);
    if (r.link.own) { own++; assert.deepEqual(ownBuildings(r), r.link.points); for (const p of r.link.points) { const k = p.join(); assert.ok(!owners.has(k), `${r.id}: the building at ${k} is another record's own`); owners.set(k, r.id); } }
    else { shared++; assert.ok(r.link.shared >= 2, r.id); assert.equal(ownBuildings(r), null, 'a shared building is not the record’s own'); }
  }
  assert.deepEqual([own, shared], [3010, 2025]);
  const check = records.byId.get('e10b0ef7-2e88-4f75-be5b-6d750a688c3e');
  assert.deepEqual([check.link.how, check.link.own, check.link.points.length, check.topFloor, check.units, check.tier], ['size', true, 1, 33, 266, 4]);
  // The study's map names stay out of the public files: a link holds numbers only, the words of meta.building name no building.
  for (const lk of load().recordsRaw.cols.lk) if (lk) assert.ok(lk.every((v, i) => Number.isFinite(v) || i === 1 && v === null), 'a link is numbers only; no distance for a record without a drawn point');
  assert.doesNotMatch(JSON.stringify(raw.meta.building), /osm_name/);
});

test('units: only sure joins with the land register; “at least” where more registrations begin with the name', () => {
  const {raw, records, recordsRaw} = load();
  const c = raw.meta.counts.units;
  assert.deepEqual([c.registrations, c.joined, c.withUnits, c.atLeast], [7181, 3677, 3674, 58]);
  assert.equal(records.records.filter(r => r.units).length, 3674);
  assert.equal(recordsRaw.unitsAtLeast.length, 58);
  for (const i of recordsRaw.unitsAtLeast) assert.ok(records.records[i].units > 0 && records.records[i].unitsAtLeast);
  for (const r of records.records) assert.ok(r.units === null || r.units > 0, `${r.id}: units ${r.units}`);
});

test('a missing building or floor count stays missing (never zero)', () => {
  const {records} = load();
  for (const r of records.records) {
    assert.ok(r.floors === null || r.floors > 0, `${r.id}: floors ${r.floors}`);
    assert.ok(r.buildings === null || r.buildings > 0, `${r.id}: buildings ${r.buildings}`);
  }
});

/* ---------- provenance ---------- */

test('the data names its sources by title, tab, date and SHA-256 — never by a link or a path', () => {
  const {raw, recordsRaw, pointsRaw} = load();
  const m = raw.meta;
  assert.equal(m.master.title, 'CityMETER Condominium Thailand — Research Master');
  assert.equal(m.master.exportSha256, '849d32bde89ae6ea954c0ed987c204ae1352273f23cf27b9f702303e6635aedb');
  assert.equal(m.master.exportedOn, '2026-12-24');
  assert.equal(m.master.url, undefined);
  assert.equal(m.appraisal.sha256, '4cb9a6a84010e46bf6caef12b7be5cf83a4798c0ed2bf313495ee7f9526add6a');
  assert.deepEqual([m.appraisal.rows, m.appraisal.ids], [246397, N]);
  assert.equal(m.readOn, '2026-12-24');
  assert.equal(m.registryId, 'research.TH.condominium');
  assert.equal(m.registryGroup, 'Land');
  assert.equal(m.building.readOn, '2026-12-25');
  assert.match(m.building.studySha256, /^[0-9a-f]{64}$/);
  assert.equal(m.units.tab, '16_PLACE_HISTORY_DOL_CONDO');
  // The one address the data carries: the project's own page a site plan was read on (scripts/building-plans.json), which the panel links to.
  const plans = Object.fromEntries(Object.entries(m.building.plans.records).map(([id, {url, ...p}]) => { assert.match(url, /^https:\/\/[\w./%-]+$/); return [id, p]; }));
  for (const text of [JSON.stringify({...m, building: {...m.building, plans}}), JSON.stringify(recordsRaw.meta), JSON.stringify(pointsRaw.meta), JSON.stringify(readJSON('data/floors/00.json').meta)]) {
    assert.doesNotMatch(text, /https?:\/\//, 'no address in the meta');
    assert.doesNotMatch(text, /\/home\/|\/mnt\/|\.csv|\.xlsx/, 'no file path or file name of an input');
  }
  // the frames come from the family: the repository, the commit and the SHA-256 of the two files they were taken from
  assert.equal(m.frames.repository, 'montri-th/housingestate');
  assert.match(m.frames.commit, /^[0-9a-f]{40}$/);
  assert.deepEqual(Object.keys(m.frames.files), ['data/area-index.json', 'data/provinces.geojson']);
  for (const h of Object.values(m.frames.files)) assert.match(h, /^[0-9a-f]{64}$/);
  assert.deepEqual(readJSON('data/area-index.json').metadata.from, m.frames);
  assert.equal(readJSON('data/build-report.json').readOn, m.readOn);
});
