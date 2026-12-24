/**
 * The shipped data against the rule of this release: every record of the appraisal list is in the default view with its
 * status; the two numbers (all records · those that pass the research register's count rule) come from the same
 * records; an area total holds every record once; a point is drawn only with the cue of a position that is not
 * verified, never for a record whose point or area the register holds or finds in conflict, and never outside the
 * record's province.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load, readJSON} from './helpers.js';
import {filterUnits, filterRecords, summarize, statusMixOf, provinceTotals, tableCount, COHORTS, POINT_CODES, STATUS_FILTERS, isDrawn,
  priceSummary, MIN_PRICE_RECORDS, provinces} from '../js/model.js';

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
  assert.match(raw.meta.status.area_conflict.th, /^รอตรวจ · /);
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
    // A record that passes the count rule is placed by the appraisal map (with its subdistrict); a waiting record by
    // the district and province the appraisal list states.
    assert.equal(r.basis, r.counted ? 'map' : 'list');
    if (r.counted) assert.ok(r.sub?.code?.startsWith(r.district), `${r.id}: subdistrict ${r.sub?.code} of district ${r.district}`);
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
  assert.equal(data.units.length, 179);
});

test('use groups are explicit lists of the appraisal list’s own use labels; every record is in exactly one', () => {
  const {raw, data, records} = load();
  const seen = new Map();
  for (const g of raw.meta.groups) for (const u of g.uses) { assert.ok(!seen.has(u), `use “${u}” in two groups`); seen.set(u, g.id); }
  for (const r of records.records) assert.equal(seen.get(r.use), r.group.id, `${r.id}: ${r.use}`);
  assert.deepEqual(data.groups.map(g => tableCount(data.country.m, '', g.index)), [5661, 600, 1661, 127, 510]);
  assert.deepEqual(data.groups.map(g => tableCount(data.country.m, 'counted', g.index)), [5274, 584, 1652, 124, 426]);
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

test('points: 7,950 drawn, every one with the cue of a position that is not verified, none where the register holds or disputes it', () => {
  const {raw, records, points, pointsRaw} = load();
  const c = raw.meta.counts.points;
  const drawn = records.records.filter(r => r.at);
  assert.equal(drawn.length, 7950);
  assert.deepEqual([c.drawn, c.verified, c.unverified], [7950, 0, 7950]);
  assert.deepEqual([pointsRaw.meta.points, pointsRaw.meta.verified, pointsRaw.meta.unverified], [7950, 0, 7950]);
  assert.equal(pointsRaw.meta.published, true);
  assert.match(pointsRaw.meta.drawn, /at the owner’s request/);
  for (const r of records.records) {
    assert.ok(POINT_CODES.includes(r.point), r.id);
    assert.equal(Boolean(r.at), isDrawn(r.point), `${r.id}: a point exactly when its code is a drawn one`);
    if (r.at) { assert.equal(r.point, 'unverified', r.id); assert.equal(r.verified, false, r.id); }
    // The register holds the area of every area-conflict record: no point for any of them.
    if (r.cohort === 'area_conflict') assert.equal(r.point, 'held', r.id);
  }
  const by = {};
  for (const r of records.records) { by[r.cohort] ||= {}; by[r.cohort][r.point] = (by[r.cohort][r.point] || 0) + 1; }
  assert.deepEqual(by.counted, {unverified: 7932, held: 42, conflict: 80, outside: 3, none: 3});
  assert.deepEqual(by.area_conflict, {held: 286});
  assert.deepEqual(by.no_area, {unverified: 18, outside: 16, none: 179});
  // The master selected no point: nothing here is called verified.
  assert.equal(raw.meta.geometry.masterSelectedCoordinateFields, 0);
  assert.deepEqual(raw.meta.geometry.verifiedStatuses, []);
  assert.equal(raw.meta.geometry.words.unverified.th, 'ตำแหน่งยังไม่ยืนยัน');
  assert.equal(raw.meta.geometry.words.unverified.en, 'Position not verified');
  // places: one mark per point; the records that share one stay separate records
  assert.equal(points.keys.length, 5566);
  const sizes = [...points.byKey.values()].map(l => l.length);
  assert.equal(sizes.filter(n => n === 1).length, 4436);
  assert.equal(sizes.filter(n => n > 1).length, 1130);
  assert.equal(sizes.filter(n => n > 1).reduce((a, b) => a + b, 0), 3514);
  assert.equal(Math.max(...sizes), 36);
  assert.deepEqual([c.places, c.alone, c.sharedPlaces, c.sharedRecords, c.largestShare], [5566, 4436, 1130, 3514, 36]);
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

test('appraisal prices: baht per square metre, the latest effective set per record; an area median from 5 records up', () => {
  const {raw, data, records} = load();
  assert.deepEqual(raw.meta.price.unit, {th: 'บาทต่อตารางเมตร', en: 'baht per square metre', short: 'บาท/ตร.ม.', shortEn: 'baht/sq m'});
  assert.equal(raw.meta.price.minRecords, MIN_PRICE_RECORDS);
  for (const r of records.records) {
    if (r.res) { assert.ok(r.res.min <= r.res.median && r.res.median <= r.res.max && r.res.n >= 1, r.id); assert.ok(r.res.min > 0, r.id); }
    for (const o of r.old) assert.ok(o.effective < r.effective || !r.effective, `${r.id}: an earlier set carries an earlier effective date`);
  }
  assert.equal(records.records.filter(r => r.res).length, 8423);
  assert.equal(records.counted.filter(r => r.res).length, 7936);
  assert.equal(records.records.filter(r => r.old.length).length, 6019);
  // the file's area summaries equal the summary of the area's records, for all records and for the counted ones
  const all = priceSummary(records.records), counted = priceSummary(records.counted);
  assert.deepEqual(data.country.pa[0], [all.n, all.median, all.from, all.to, all.undated]);
  assert.deepEqual(data.country.pc[0], [counted.n, counted.median, counted.from, counted.to, counted.undated]);
  for (const u of data.units) {
    const list = records.byDistrict.get(u.id) || [];
    const a = priceSummary(list), c = priceSummary(list.filter(r => r.counted));
    assert.deepEqual(u.pa[0], [a.n, a.median, a.from, a.to, a.undated], `district ${u.id}`);
    assert.deepEqual(u.pc[0], [c.n, c.median, c.from, c.to, c.undated], `district ${u.id} counted`);
    if (a.n < MIN_PRICE_RECORDS) assert.equal(u.pa[0][1], null, `district ${u.id}: no median below ${MIN_PRICE_RECORDS} records`);
  }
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
  for (const text of [JSON.stringify(m), JSON.stringify(recordsRaw.meta), JSON.stringify(pointsRaw.meta)]) {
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
