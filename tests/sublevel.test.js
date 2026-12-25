/**
 * Province → district → subdistrict (js/sublevel.js, js/area-cues.js, the subdistrict view of js/panel.js).
 *
 * The outlines and the place of a record come from the family's shared module (js/shell/subareas.js); this page adds the
 * price reading one level down. A record stands in a subdistrict by its own official code checked against its district,
 * never by a name or by a point nobody verified; a record without a subdistrict stays counted in its district and is
 * named apart. A figure from few prices follows the page's one rule at every level: from one price a subdistrict has its
 * colour and “จาก N แห่ง”, below five a dashed outline and no rank; only the tiers and the line of a hidden upper group
 * wait for five prices, and below five the panel lists the records one by one.
 *
 * tests/fixtures/subdistricts-BKK-cut.json holds two districts of the outline file CityMETER · Administrative Area
 * publishes for Bangkok, their rows as published (ปทุมวัน 1007 and วัฒนา 1039).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {load, ROOT, readJSON, textOf} from './helpers.js';
import {createSubareaStore, installSubareaLayers, provinceOfCode, SUBAREA_BASE, SUBAREA_LAYERS, SUBAREA_FILL_MAX_ZOOM} from '../js/shell/subareas.js';
import {createCodec, serialize} from '../js/shell/url.js';
import {placeRecords, placementFacts, subdistrictLevel, subMeasure, buildSubProfile, subdistrictList, subdistrictListByCode, verifiedPoint, tooFew} from '../js/sublevel.js';
import {priceSummary} from '../js/model.js';
import {installAreaCues, shellReading, CUE_LAYERS} from '../js/area-cues.js';
import {renderSubdistrict, renderDistrict} from '../js/panel.js';
import {buildDistrictProfile} from '../js/profile-model.js';
import {buildBreadcrumb} from '../js/breadcrumb.js';
import {inkFor, needsPlate} from '../js/scales.js';
import {PROXY} from '../js/reading.js';
import {CITY_MIN_ZOOM} from '../js/massing.js';

const FIXTURE = 'tests/fixtures/subdistricts-BKK-cut.json';
const paint = v => { const fill = load().data.scale.fillOf(v); return {fill, ink: inkFor(fill), plate: needsPlate(fill)}; };
const ctxOf = lang => { const {data, index} = load(); return {meta: data.meta, scale: data.scale, paint, index, lang, recordsLoaded: true}; };
/** The two districts of the fixture as the browser's store reads them. */
async function world() {
  const {data, records} = load();
  const store = createSubareaStore({fetchJSON: async url => { assert.equal(url, `${SUBAREA_BASE}BKK.json`); return readJSON(FIXTURE); }});
  await store.ensure('BKK');
  const placement = placeRecords(records.records, store, 'BKK');
  const level = (district, f = {}) => subdistrictLevel(district, {store, placement, records, scale: data.scale, ...f});
  return {data, records, store, placement, level};
}

test('the outlines are the family’s: read by relative URL from CityMETER · Administrative Area, never copied, and no geometry code of this page', async () => {
  assert.equal(SUBAREA_BASE, '../administrativearea/data/subdistricts/');
  assert.ok(!existsSync(join(ROOT, 'data/subdistricts')) && !existsSync(join(ROOT, 'data/frames')), 'this repository ships no outline of its own');
  assert.ok(!existsSync(join(ROOT, 'js/districts.js')), 'the page’s own district outline module is gone');
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /createSubareaStore\(\{fetchJSON, onLoad: onOutlines, onError: onOutlinesFailed\}\)/);
  assert.match(app, /installSubareaLayers\(map, \{beforeId: firstLineLayerId\(map\), lang: LANG\}\)/);
  assert.doesNotMatch(app, /hospital\/data\/frames/);
  for (const file of ['js/sublevel.js', 'js/area-cues.js']) assert.doesNotMatch(readFileSync(join(ROOT, file), 'utf8'), /coordinates|Polygon|inRing|\bshapes\b/, `${file} holds no geometry`);
  const {store} = await world();
  assert.deepEqual(store.unitsOf('1039').map(u => [u.code, u.name, u.nameEn]), [['103901', 'คลองเตยเหนือ', 'Khlong Toei Nuea'], ['103902', 'คลองตันเหนือ', 'Khlong Tan Nuea'], ['103903', 'พระโขนงเหนือ', 'Phra Khanong Nuea']]);
});

test('addresses: at=BKK/D/1039 opens a district and at=BKK/S/103902 a subdistrict; the code names its province, and both survive a reload', () => {
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /levels: \['P', 'D', 'S'\], place: \{D: 'district', S: 'sub'\}, provinceOf: provinceOfCode,/);
  const codec = createCodec({dataset: 'condo', levels: ['P', 'D', 'S'], place: {D: 'district', S: 'sub'}, provinceOf: provinceOfCode, items: {record: 'record'}, filters: ['search', 'status', 'type', 'province']});
  const write = own => serialize(codec.encode(new URLSearchParams(own))), read = q => codec.decode(q).own.toString();
  assert.equal(write('district=1039'), 'd=condo&at=BKK/D/1039');
  assert.equal(write('sub=103902'), 'd=condo&at=BKK/S/103902');
  assert.equal(write('sub=103902&status=counted'), 'd=condo&at=BKK/S/103902&f.status=counted');
  assert.equal(read('?d=condo&at=BKK/D/1039'), 'district=1039');
  assert.equal(read('?d=condo&at=BKK/S/103902'), 'sub=103902');
  assert.equal(read(`?${write('sub=103902')}`), 'sub=103902', 'what the page writes it reads again');
  // The page writes the code alone while an area is open, and settles an unknown code one level up.
  assert.match(app, /if \(\(mode === 'unit' \|\| mode === 'sub'\) && id\) \{ p\.delete\('province'\); p\.set\(mode === 'sub' \? 'sub' : 'district', id\); \}/);
  assert.match(app, /openedBy\(\{province, kind: 'S', code: id\}, state\.subareas\)\.sub\) up\(\);/);
  assert.match(app, /else if \(hasProvince\(provinceOfCode\(districtCode\)\)\) \$\('province'\)\.value = provinceOfCode\(districtCode\);/, 'a district the page does not know opens its province');
  const crumbs = buildBreadcrumb({province: 'BKK', area: {id: '1039', name: 'วัฒนา', province: 'BKK'}, sub: {id: '103902', name: 'คลองตันเหนือ', province: 'BKK'}});
  assert.deepEqual(crumbs.map(c => [c.level, c.label, c.action]), [['country', 'ประเทศไทย', 'crumb-country'], ['province', 'กรุงเทพมหานคร', 'crumb-province'], ['area', 'เขตวัฒนา', 'crumb-area'], ['sub', 'แขวงคลองตันเหนือ', 'crumb-sub']]);
  assert.equal(crumbs.at(-1).current, true);
});

test('a record stands in a subdistrict by its own official code, checked against its district; never by a name, never by a point nobody verified', async () => {
  const {store, placement, records} = await world();
  const facts = placementFacts(placement);
  assert.deepEqual([facts.records, facts.inDistrict], [4010, 4010], 'every record of Bangkok keeps its district');
  assert.deepEqual(facts.why, {code: 362, point: 0, no_point: 3648, outside: 0, conflict: 0, unread: 0}, 'the fixture holds two districts: 362 records carry one of their seven codes');
  assert.equal(facts.inSubdistrict + facts.unplaced, facts.records, 'placed or named apart: none is dropped');
  // Rules, on records made for the test.
  const rec = (id, district, code, more = {}) => ({id, province: 'BKK', district, sub: code ? {code, name: 'x'} : null, point: 'unverified', lon: 100.5803, lat: 13.73567, ...more});
  const rows = [rec('a', '1039', '103902'), rec('b', '1039', ''), rec('c', '1007', '103902'), rec('d', '1039', '109999'), rec('e', '1039', '', {point: 'verified'}), rec('f', '1039', '', {name: 'คลองตันเหนือ', sub: null})];
  const out = placeRecords(rows, store, 'BKK'), at = id => out.placeOf.get(rows.find(r => r.id === id));
  assert.deepEqual(at('a'), {district: '1039', code: '103902', why: 'code'});
  assert.deepEqual(at('b'), {district: '1039', code: '', why: 'no_point'}, 'no code and a point nobody verified: it stays in its district');
  assert.deepEqual(at('c'), {district: '1007', code: '', why: 'no_point'}, 'a code of another district than the record states places nothing');
  assert.deepEqual(at('d'), {district: '1039', code: '', why: 'no_point'}, 'a code the outlines do not hold places nothing');
  assert.deepEqual(at('e'), {district: '1039', code: '103902', why: 'point'}, 'only a verified point may place a record');
  assert.deepEqual(at('f'), {district: '1039', code: '', why: 'no_point'}, 'a name places nothing');
  assert.equal(verifiedPoint(rows[1]), null);
  assert.equal(records.records.filter(r => r.point === 'verified').length, 0, 'this release holds no verified point: every placement is by code');
  assert.equal(records.records.filter(r => r.sub).length, 7873);
  assert.equal(records.records.filter(r => !r.sub).length, 686, 'the records the page cannot place in a subdistrict: 499 waiting records and 187 whose list names another district');
  assert.equal(records.records.filter(r => !r.sub && !r.counted).length, 499);
  assert.ok(records.records.filter(r => !r.sub).every(r => r.district && (!r.counted || r.other?.from === 'map')));
});

test('the subdistricts of a district: one row per outline with its records, its price summary and its n; the records without a subdistrict apart', async () => {
  const {data, level} = await world(), lv = level('1039');
  assert.deepEqual(lv.rows.map(x => [x.id, x.records, x.counted, x.price.n, x.price.median, x.price.upper, x.price.holding]),
    [['103901', 83, 83, 79, 73500, 186300, 39], ['103902', 155, 155, 151, 80400, 208000, 81], ['103903', 54, 54, 53, 71800, 128600, 23]]);
  assert.deepEqual(lv.byId.get('103902').price.tiers, [3, 9, 35, 29, 75]);
  assert.equal(lv.total, 300);
  assert.deepEqual(lv.lost.map(r => [r.cohort, r.sub]).sort(), [['area_conflict', null], ['area_conflict', null], ...Array(6).fill(['counted', null])], 'eight records of วัฒนา have no subdistrict: two wait, six stand there by the list’s statement');
  assert.equal(lv.rows.reduce((n, x) => n + x.records, 0) + lv.lost.length, lv.total, 'every record of the district is in a row or named apart');
  const {units} = data, district = units.find(u => u.id === '1039');
  assert.equal(district.records, 300, 'the district keeps all of them in its own figures');
  // The same measure and the same national scale as the districts: the colour of a median is the scale's, whatever the level.
  const m = subMeasure(lv, {metric: 'median', scale: data.scale});
  assert.deepEqual(lv.rows.map(x => [m.byId.get(x.id).state, m.byId.get(x.id).value, m.byId.get(x.id).fill]), [['measured', 73500, data.scale.fillOf(73500)], ['measured', 80400, data.scale.fillOf(80400)], ['measured', 71800, data.scale.fillOf(71800)]]);
  assert.ok(data.scale.lut.includes(m.byId.get('103902').fill) && data.scale.lut.length === 41, 'one of the 41 samples');
  assert.equal(m.byId.get('103902').n, 151, 'n stays beside the value');
  // A status the file carries no summary for is read from the records, one level down as well.
  const waiting = level('1039', {status: 'waiting'});
  assert.deepEqual([waiting.total, waiting.lost.length, waiting.rows.map(x => x.records)], [2, 2, [0, 0, 0]]);
  assert.deepEqual([...subMeasure(waiting, {metric: 'records', scale: data.scale}).byId.values()].map(x => x.state), ['unknown', 'unknown', 'unknown'], 'no record placed while some are unplaced: not a known zero');
  assert.equal(level('9999'), null, 'a district the outlines do not hold has no level');
});

test('a figure from few prices, the one rule of the page: from one price a subdistrict has its colour and its n; below five it is dashed and takes no rank', async () => {
  const {data, level} = await world(), lv = level('1007'), scale = data.scale;
  assert.equal(scale.fewBelow, 5);
  assert.deepEqual(lv.rows.map(x => [x.id, x.name, x.records, x.price.n]), [['100701', 'รองเมือง', 4, 4], ['100702', 'วังใหม่', 7, 7], ['100703', 'ปทุมวัน', 1, 1], ['100704', 'ลุมพินี', 58, 57]]);
  assert.deepEqual(lv.rows.map(x => tooFew(x.price, scale)), [true, false, true, false]);
  // The median of one and of four condominiums is drawn in its own colour of the national scale, as that of 57: `few` alone tells them apart.
  const median = subMeasure(lv, {metric: 'median', scale});
  assert.deepEqual(lv.rows.map(x => { const c = median.byId.get(x.id); return [c.state, c.value, c.fill, c.few, c.n]; }),
    [['measured', 89950, '#2E7A67', true, 4], ['measured', 80300, '#327E6C', false, 7], ['measured', 148500, '#25715D', true, 1], ['measured', 111400, '#2A7562', false, 57]]);
  for (const x of lv.rows) assert.equal(median.byId.get(x.id).fill, scale.fillOf(x.price.median), 'the colour of its own median, one of the 41 samples');
  assert.ok(lv.rows.every(x => scale.lut.includes(median.byId.get(x.id).fill)), 'no subdistrict with a price stays without a colour');
  const upper = subMeasure(lv, {metric: 'upper', scale});
  assert.deepEqual(lv.rows.map(x => [upper.byId.get(x.id).state, upper.byId.get(x.id).value, upper.byId.get(x.id).few]), [['measured', 151400, true], ['measured', 143800, false], ['measured', 154000, true], ['measured', 271200, false]]);
  assert.deepEqual([median.fewCount, upper.fewCount, median.noDataCount, median.unknownCount], [2, 2, 0, 0], 'two dashed subdistricts under a price');
  const top = subMeasure(lv, {metric: 'top', scale});
  assert.deepEqual(lv.rows.map(x => [top.byId.get(x.id).state, top.byId.get(x.id).value, top.byId.get(x.id).few]), [['measured', 2, false], ['measured', 6, false], ['measured', 1, false], ['measured', 41, false]], 'how many hold a top-tier unit is a count: no dashes');
  assert.equal(top.fewCount, 0);
  // The list of the district's panel: the ranked ones; then those below five with their median and n, without a rank; then the record without a subdistrict.
  const list = subdistrictList(lv, scale);
  assert.deepEqual([list.ranked.map(x => x.id), list.thin.map(x => [x.id, x.price.median, x.price.n]), list.empty, list.lost, list.total, list.clickable], [['100704', '100702'], [['100703', 148500, 1], ['100701', 89950, 4]], 0, 1, 71, true]);
  // The profile of a thin subdistrict keeps its median; it has no place among its peers and no hidden upper group.
  const thin = buildSubProfile('100703', lv, {scale}), full = buildSubProfile('100704', lv, {scale});
  assert.deepEqual([thin.few, thin.price.median, thin.price.n, thin.standing, thin.hidden, thin.records.length, thin.share], [true, 148500, 1, null, false, 1, {value: 1, total: 71}]);
  assert.deepEqual([full.few, full.standing.of, full.standing.median, full.standing.upper, full.lost], [false, 2, 1, 1, 1], 'only the subdistricts with five prices or more are compared');
  assert.equal(buildSubProfile('100799', lv, {scale}), null);
});

/** The same district with one subdistrict cut down to its `k` highest-priced condominiums: the two sides of five. */
function cut(lv, id, k, scale) {
  const rows = lv.rows.map(x => { if (x.id !== id) return x; const list = x.list.filter(r => r.res).slice(0, k); return {...x, list, records: list.length, counted: list.filter(r => r.counted).length, price: priceSummary(list, scale)}; });
  return {...lv, rows, byId: new Map(rows.map(x => [x.id, x])), total: rows.reduce((n, x) => n + x.records, 0) + lv.lost.length};
}

test('both sides of five: four prices keep their colour under a dashed outline, unranked and read one by one; five are solid, ranked, with the tiers', async () => {
  const {data, store, level} = await world(), scale = data.scale, lv = level('1007');
  const read = k => { const c = cut(lv, '100702', k, scale), profile = buildSubProfile('100702', c, {scale});
    return {m: subMeasure(c, {metric: 'median', scale}), row: c.byId.get('100702'), profile, list: subdistrictList(c, scale), html: lang => renderSubdistrict(profile, {...ctxOf(lang), districtArea: store.find('1007')})}; };
  const four = read(4), five = read(5), at = x => { const c = x.m.byId.get('100702'); return [c.state, c.value, c.fill, c.few, c.n]; };
  // The map: both are coloured by their median; the dashed outline is the only difference.
  assert.deepEqual(at(four), ['measured', 117425, scale.fillOf(117425), true, 4]);
  assert.deepEqual(at(five), ['measured', 100800, scale.fillOf(100800), false, 5]);
  assert.deepEqual([four.m.fewCount, five.m.fewCount], [3, 2]);
  // The rank: below five a subdistrict takes none, in the district's list and among its peers.
  assert.deepEqual([four.list.ranked.map(x => x.id), four.list.thin.map(x => x.id)], [['100704'], ['100703', '100702', '100701']]);
  assert.deepEqual([five.list.ranked.map(x => x.id), five.list.thin.map(x => x.id)], [['100704', '100702'], ['100703', '100701']]);
  assert.deepEqual([four.profile.few, four.profile.standing, five.profile.few, five.profile.standing.of, five.profile.standing.median], [true, null, false, 2, 2]);
  // The panel: the median with “จาก N แห่ง” on both sides; the tiers only from five; below five every record with its own price.
  const A = textOf(four.html('th')), B = textOf(five.html('th'));
  assert.match(A, /117,425 บาท\/ตร\.ม\. ค่ากลาง จาก 4 แห่ง สูงเป็น 3\.4 เท่าของค่ากลางประเทศ · น้อยกว่า 5 แห่ง จึงไม่จัดอันดับและไม่แจกแจงระดับราคา ให้อ่านราคารายแห่งด้านล่าง/);
  assert.match(B, /100,800 บาท\/ตร\.ม\. ค่ากลาง จาก 5 แห่ง สูงเป็น 3\.0 เท่าของค่ากลางประเทศ · มีคอนโดระดับบนสุดของประเทศ 3 แห่ง อีก 2 แห่งมีบางห้อง/);
  assert.match(B, /เทียบ 2 แขวงในเขตปทุมวันที่มีราคาตั้งแต่ 5 แห่ง: ค่ากลางอันดับ 2 · ระดับบนอันดับ 2/);
  assert.match(textOf(four.html('en')), /117,425 baht\/sq m median from 4 condominiums 3\.4 times the country’s median · fewer than 5 condominiums: no rank and no breakdown by price tier; read each price below/);
  assert.match(textOf(five.html('en')), /100,800 baht\/sq m median from 5 condominiums 3\.0 times the country’s median · It holds 3 condominiums of the country’s top tier and 2 more with some top-tier units/);
  for (const lang of ['th', 'en']) {
    const a = four.html(lang), b = five.html(lang);
    assert.doesNotMatch(a, /class="tier-block"|class="price-ladder"|power-section/, 'four prices: no tiers');
    assert.match(b, /class="price-ladder"[\s\S]*class="tier-block"/, 'five prices: the ladder and the five tiers');
    assert.deepEqual([...b.matchAll(/<li class="[^"]*"><i class="tier-swatch"[^>]*><\/i><b class="data-number">(\d+)<\/b>/g)].map(m => Number(m[1])), [0, 0, 0, 2, 3]);
    assert.equal((a.match(/data-action="select-record"/g) || []).length, 4, 'four prices: each condominium with its own price');
    assert.doesNotMatch(a, /data-action="open-table"/);
    assert.match(a, /data-rule="few"/);
    assert.doesNotMatch(b, /data-rule="few"/);
  }
  assert.doesNotMatch(A, /ค่ากลางอันดับ|ระดับบน [\d,]+|มีคอนโดระดับบนสุด/);
});

test('the line of an upper group a low median hides waits for five prices, on the panel and on the map', async () => {
  const {data, store, level} = await world(), scale = data.scale, lv = level('1007');
  // A subdistrict made for the test: a median below the country's with one condominium of the top tier, from four prices and from five.
  const made = n => { const price = {n, median: 20000, from: '2020-01-01', to: '2023-01-01', undated: 0, upper: 90000, holding: 1, tiers: [1, n - 2, 0, 0, 1], topUnits: 0, topKnown: 0};
    const rows = lv.rows.map(x => (x.id === '100702' ? {...x, price} : x)); return {...lv, rows, byId: new Map(rows.map(x => [x.id, x]))}; };
  const four = buildSubProfile('100702', made(4), {scale}), five = buildSubProfile('100702', made(5), {scale});
  assert.ok(20000 < scale.median && 90000 >= scale.topFrom);
  assert.deepEqual([four.few, four.hidden, five.few, five.hidden], [true, false, false, true]);
  const text = p => textOf(renderSubdistrict(p, {...ctxOf('th'), districtArea: store.find('1007')}));
  assert.match(text(five), /20,000 บาท\/ตร\.ม\. ค่ากลาง จาก 5 แห่ง ต่ำกว่าค่ากลางประเทศ 41% · แต่มีคอนโดระดับบนสุดของประเทศ 1 แห่ง/);
  assert.match(text(four), /20,000 บาท\/ตร\.ม\. ค่ากลาง จาก 4 แห่ง ต่ำกว่าค่ากลางประเทศ 41% · น้อยกว่า 5 แห่ง จึงไม่จัดอันดับและไม่แจกแจงระดับราคา/);
  assert.doesNotMatch(text(four), /แต่มี|มีคอนโดระดับบนสุดของประเทศ/);
  // On the map the focus stroke of a hidden upper group follows the same rule for subdistricts; provinces and districts keep theirs.
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /const least = lv\?\.kind === 'S' \? scale\.fewBelow : 1;/);
  assert.match(app, /const rows = !lv \? \[\] : lv\.kind === 'S' \? lv\.sub\?\.rows \|\| \[\] : state\.unitScope;\n  const least = /, 'the subdistricts of the open district, else the districts of the province');
  assert.match(app, /m\?\.get\(x\.id\)\?\.state === 'measured' && x\.price\.n >= least && x\.price\.median < scale\.median && x\.price\.holding > 0/);
});

test('the subdistrict panel: the median, the five tiers, the upper level and every value with its n, as a district one level down', async () => {
  const {data, store, level} = await world(), lv = level('1039');
  for (const lang of ['th', 'en']) {
    const html = renderSubdistrict(buildSubProfile('103902', lv, {scale: data.scale}), {...ctxOf(lang), districtArea: store.find('1039')}), t = textOf(html);
    if (lang === 'th') {
      assert.match(t, /แขวง · เขตวัฒนา · กรุงเทพมหานคร/);
      assert.match(t, /แขวงคลองตันเหนือ/);
      assert.match(t, /80,400 บาท\/ตร\.ม\. ค่ากลาง จาก 151 แห่ง/);
      assert.match(t, /สูงเป็น 2\.4 เท่าของค่ากลางประเทศ · มีคอนโดระดับบนสุดของประเทศ 75 แห่ง อีก 6 แห่งมีบางห้อง/);
      assert.match(t, /ระดับบน 208,000/);
      assert.match(t, /เทียบ 3 แขวงในเขตวัฒนาที่มีราคาตั้งแต่ 5 แห่ง: ค่ากลางอันดับ 1 · ระดับบนอันดับ 1/);
      assert.match(t, /155 รายการในบัญชีราคาประเมิน/);
      assert.match(t, /52% ของ 300 รายการในเขตวัฒนา/);
      assert.match(t, /ยังระบุแขวงไม่ได้ 8 แห่งในเขตวัฒนา เป็นรายการรอตรวจพื้นที่ หรือรายการที่บัญชีราคาประเมินระบุคนละเขตกับรหัสของทะเบียนวิจัย จึงนับไว้ที่ระดับเขต ไม่อยู่ในแขวงใด/);
      assert.match(t, /ไม่จัดจากชื่อ และไม่จัดจากจุดที่ยังไม่มีใครยืนยัน/);
      assert.match(t, /ขอบเขตแขวง: คลองตันเหนือ เขตวัฒนา กรุงเทพมหานคร, CityMETER/);
      assert.ok(t.includes(PROXY.th) && /อนุมาน/.test(t), 'the reading is an inference and names its proxy');
    } else {
      assert.match(t, /Subdistrict · Watthana · Bangkok/);
      assert.match(t, /80,400 baht\/sq m median from 151 condominiums/);
      assert.match(t, /Among 3 subdistricts of Watthana with five prices or more: median 1 · upper level 1/);
      assert.match(t, /No subdistrict is known yet for 8 records of Watthana: they wait for an area check, or the appraisal list names another district than the research register’s code; they are counted in the district, in no subdistrict/);
      assert.match(t, /Subdistrict boundary: Khlong Tan Nuea, Watthana, Bangkok, CityMETER/);
      assert.ok(t.includes(PROXY.en) && /Inference/.test(t));
    }
    // The five tiers of the country, each with its count: 3 + 9 + 35 + 29 + 75 = 151.
    const tiers = [...html.matchAll(/<li class="[^"]*"><i class="tier-swatch"[^>]*><\/i><b class="data-number">([\d,]+)<\/b>/g)].map(m => Number(m[1].replace(/,/g, '')));
    assert.deepEqual(tiers, [3, 9, 35, 29, 75], lang);
    assert.match(html, /data-action="select-unit" data-id="1039"/, 'the way up to the district');
    assert.match(html, /data-rule="top"|data-rule="mixed"|data-rule="hidden"|data-rule="middle"|data-rule="low"/, 'it ends with what it means for a decision');
    assert.equal((html.match(/data-action="select-record"/g) || []).length, 15, 'its condominiums, the highest price first; the table holds them all');
    assert.match(html, /data-action="open-table"/);
    assert.doesNotMatch(t.replace(PROXY.th, '').replace(PROXY.en, ''), /รายได้|กำลังจ่าย|willingness|income|spending/i, 'beyond the proxy sentence, no word of what residents earn or spend');
  }
});

test('a subdistrict with fewer than five prices: its median with “จาก N แห่ง”, then its records one by one — no tiers, no place, no hidden line', async () => {
  const {data, store, level} = await world(), lv = level('1007');
  const th = renderSubdistrict(buildSubProfile('100703', lv, {scale: data.scale}), {...ctxOf('th'), districtArea: store.find('1007')}), t = textOf(th);
  assert.match(t, /แขวงปทุมวัน/);
  assert.match(t, /148,500 บาท\/ตร\.ม\. ค่ากลาง จาก 1 แห่ง สูงเป็น 4\.3 เท่าของค่ากลางประเทศ · น้อยกว่า 5 แห่ง จึงไม่จัดอันดับและไม่แจกแจงระดับราคา ให้อ่านราคารายแห่งด้านล่าง/);
  assert.match(t, /ราคารายแห่ง/);
  assert.equal((th.match(/data-action="select-record"/g) || []).length, 1, 'its one record, with its own price');
  assert.match(t, /148,500 สูงสุด 154,000/);
  assert.doesNotMatch(t, /ควินทารา อาเท่/, 'the condominium named after Sukhumvit 52 is not of this subdistrict');
  assert.doesNotMatch(t, /ค่ากลางอันดับ|ระดับบน [\d,]+|มีคอนโดระดับบนสุด|แต่มี/, 'no place among its peers, no upper level, no line of an upper group');
  assert.doesNotMatch(th, /class="price-ladder"|class="tier-block"/, 'no ladder and no tiers from one price');
  assert.match(th, /data-rule="few"/);
  assert.match(t, /มีราคาเพียง 1 แห่ง ให้อ่านเป็นรายอาคาร อย่าเพิ่งใช้แทนภาพทั้งแขวง/);
  assert.match(t, /ยังระบุแขวงไม่ได้ 1 แห่งในเขตปทุมวัน/);
  const en = textOf(renderSubdistrict(buildSubProfile('100701', lv, {scale: data.scale}), {...ctxOf('en'), districtArea: store.find('1007')}));
  assert.match(en, /89,950 baht\/sq m median from 4 condominiums 2\.6 times the country’s median · fewer than 5 condominiums: no rank and no breakdown by price tier; read each price below/);
  assert.match(en, /The price of each condominium/);
  assert.match(en, /No subdistrict is known yet for 1 record of Pathum Wan: it waits for an area check, or the appraisal list names another district than the research register’s code; it is counted in the district, in no subdistrict/);
  assert.doesNotMatch(en, /median 1 ·|Upper [\d,]+|of the country’s top tier/);
});

test('the district panel lists its subdistricts: ranked from five prices up; below five the median with its n under a dashed swatch, unranked; the unplaced in one line', async () => {
  const {data, records, level} = await world(), unit = id => data.units.find(x => x.id === id);
  const html7 = renderDistrict(buildDistrictProfile(unit('1007'), {data, records, units: data.units, level: level('1007')}), ctxOf('th')), th = textOf(html7);
  assert.match(th, /แขวงเรียงตามค่ากลางราคาประเมิน/);
  assert.match(th, /1 ลุมพินี มีห้องระดับบนสุด 41 แห่ง 111,400 จาก 57 แห่ง 2 วังใหม่ มีห้องระดับบนสุด 6 แห่ง 80,300 จาก 7 แห่ง/);
  assert.match(th, /แขวงที่มีราคาน้อยกว่า 5 แห่ง ไม่จัดอันดับ ปทุมวัน มีห้องระดับบนสุด 1 แห่ง 148,500 จาก 1 แห่ง รองเมือง มีห้องระดับบนสุด 2 แห่ง 89,950 จาก 4 แห่ง/);
  assert.match(th, /ยังระบุแขวงไม่ได้ 1 แห่ง เป็นรายการรอตรวจพื้นที่ หรือรายการที่บัญชีราคาประเมินระบุคนละเขตกับรหัสของทะเบียนวิจัย จึงนับไว้ที่ระดับเขต ไม่อยู่ในแขวงใด/);
  // Below five: the same colour of the scale under a dashed swatch (class is-few), and no rank number.
  const rowOf = id => html7.match(new RegExp(`<button type="button" class="([^"]*)" data-action="select-sub" data-id="${id}" aria-label="([^"]*)">\\s*<span class="rank-index data-number" aria-hidden="true">(\\d*)</span><i class="price-swatch" style="background:(#[0-9A-F]{6})"`));
  assert.deepEqual(rowOf('100703').slice(1), ['area-row is-few', 'ปทุมวัน ค่ากลาง 148,500 บาท/ตร.ม. จาก 1 แห่ง น้อยกว่า 5 แห่ง ไม่จัดอันดับ', '', data.scale.fillOf(148500)]);
  assert.deepEqual(rowOf('100701').slice(1), ['area-row is-few', 'รองเมือง ค่ากลาง 89,950 บาท/ตร.ม. จาก 4 แห่ง น้อยกว่า 5 แห่ง ไม่จัดอันดับ', '', data.scale.fillOf(89950)]);
  assert.deepEqual(rowOf('100702').slice(1), ['area-row', 'อันดับ 2 วังใหม่ ค่ากลาง 80,300 บาท/ตร.ม. จาก 7 แห่ง', '2', data.scale.fillOf(80300)]);
  assert.match(readFileSync(join(ROOT, 'styles.css'), 'utf8'), /\.area-row\.is-few \.price-swatch \{ border-style: dashed;/);
  const html = renderDistrict(buildDistrictProfile(unit('1039'), {data, records, units: data.units, level: level('1039')}), ctxOf('en'));
  assert.deepEqual([...html.matchAll(/data-action="select-sub" data-id="(\d+)"/g)].map(m => m[1]), ['103902', '103901', '103903'], 'a row opens its subdistrict, the highest median first');
  assert.match(textOf(html), /No subdistrict is known yet for 8 records: they wait for an area check, or the appraisal list names another district than the research register’s code; they are counted in the district, in no subdistrict/);
  assert.match(textOf(renderDistrict(buildDistrictProfile(unit('1007'), {data, records, units: data.units, level: level('1007')}), ctxOf('en'))), /Subdistricts with fewer than five prices: not ranked Pathum Wan 1 with top-tier units 148,500 from 1 condominium Rong Mueang 2 with top-tier units 89,950 from 4 condominiums/);
  // A site without the outlines: the same list by the records' own codes, not to be opened.
  const {ranked, thin, lost, clickable, empty} = subdistrictListByCode(records.byDistrict.get('1007'), data.scale);
  assert.deepEqual([ranked.map(x => x.id), thin.map(x => x.id), lost, clickable, empty], [['100704', '100702'], ['100703', '100701'], 1, false, null]);
  const plain = renderDistrict(buildDistrictProfile(unit('1007'), {data, records, units: data.units}), ctxOf('th'));
  assert.doesNotMatch(plain, /data-action="select-sub"/);
  assert.match(textOf(plain), /ปทุมวัน มีห้องระดับบนสุด 1 แห่ง 148,500 จาก 1 แห่ง/);
  assert.match(textOf(plain), /ยังระบุแขวงไม่ได้ 1 แห่ง/);
});


/* ---------- the map: the shell draws the areas, the page adds its cues ---------- */

function fakeMap() {
  const sources = new Map(), layers = [], states = new Map(), handlers = [];
  const key = t => `${t.source}/${t.id}`;
  return {sources, layers, states,
    getStyle: () => ({layers: [{id: 'road', type: 'line'}]}), hasImage: () => true, addImage() {}, removeImage() {},
    addSource: (id, def) => sources.set(id, {...def, setData(d) { this.data = d; }}), getSource: id => sources.get(id), removeSource: id => sources.delete(id),
    addLayer: (def, before) => { const i = before ? layers.findIndex(l => l.id === before) : -1; if (i >= 0) layers.splice(i, 0, def); else layers.push(def); },
    getLayer: id => layers.find(l => l.id === id), removeLayer: id => layers.splice(layers.findIndex(l => l.id === id), 1),
    setLayoutProperty: (id, k, v) => { const l = layers.find(x => x.id === id); l.layout = {...l.layout, [k]: v}; },
    setFeatureState: (t, s) => states.set(key(t), {...states.get(key(t)), ...s}), removeFeatureState: t => states.delete(key(t)),
    on: (...a) => handlers.push(a), off() {}, getCanvas: () => ({style: {}}), queryRenderedFeatures: () => [{properties: {area: '103902'}}],
    state: (source, id) => states.get(`${source}/${id}`) || {}};
}

test('the areas on the map: the data colour as it is, also from fewer than five prices under dashes; a hatch for no price; bare ground for no record; an outline for a hidden upper group', async () => {
  const {store} = await world(), map = fakeMap();
  const layers = installSubareaLayers(map, {beforeId: 'road', lang: 'th'}), cues = installAreaCues(map);
  const source = map.getLayer(SUBAREA_LAYERS.outline).source;
  assert.deepEqual(Object.values(CUE_LAYERS).map(id => map.getLayer(id).source), [source, source, source], 'the cues are lines on the shell’s own outlines');
  const order = id => map.layers.findIndex(l => l.id === id);
  assert.ok(order(CUE_LAYERS.hidden) < order(SUBAREA_LAYERS.hover) && order(CUE_LAYERS.hidden) < order(SUBAREA_LAYERS.selected), 'under the hover and the selection');
  assert.ok(order(CUE_LAYERS.few) > order(SUBAREA_LAYERS.frame), 'over the frame of the open district: the dashes read all the way round');
  assert.deepEqual(map.getLayer(CUE_LAYERS.few).paint['line-dasharray'], [2.2, 1.8]);
  for (const id of Object.values(CUE_LAYERS)) assert.equal(map.getLayer(id).maxzoom, SUBAREA_FILL_MAX_ZOOM, 'the cues go with the fills');
  const fill = map.getLayer(SUBAREA_LAYERS.fill).paint;
  assert.deepEqual(fill['fill-opacity'], ['case', ['boolean', ['feature-state', 'filled'], false], 1, 0], 'an area is filled with its colour or not at all: never thinned');
  // 100701: a median from four condominiums (coloured, dashed) · 100702: from seven, hiding an upper group · 100703: records without a price · 100704: a count of 0.
  const state = {'100701': 'measured', '100702': 'measured', '100703': 'no_data', '100704': 'measured_zero'}, colour = {'100701': '#2E7A67', '100702': '#327E6C', '100704': '#F4F0E7'}, few = new Set(['100701']);
  const areas = store.unitsOf('1007');
  const draw = filled => {
    layers.update({areas, frame: true, selected: '', ...shellReading({stateOf: c => state[c] || 'no_record', fillOf: c => colour[c] || '', filled})});
    cues.update({codes: areas.map(a => a.code), visible: filled, cueOf: c => ({zero: state[c] === 'measured_zero', few: few.has(c), hidden: c === '100702'})});
  };
  draw(true);
  const fillSource = map.getLayer(SUBAREA_LAYERS.fill).source;
  const paintOf = c => { const s = map.state(fillSource, c); return [s.fill, s.filled, s.unknown]; }, cueOf = c => { const s = map.state(source, c); return [s.cueZero, s.cueFew, s.cueHidden]; };
  assert.deepEqual(paintOf('100702'), ['#327E6C', true, false], 'the colour of the scale, solid');
  assert.deepEqual(paintOf('100701'), ['#2E7A67', true, false], 'fewer than five prices: the colour of its median all the same');
  assert.deepEqual(paintOf('100704'), ['#F4F0E7', true, false], 'a measured zero of a count: the lowest fill');
  assert.deepEqual(paintOf('100703').slice(1), [false, true], 'records without a price: the hatch, no colour');
  assert.deepEqual([cueOf('100701'), cueOf('100702'), cueOf('100704')], [[false, true, false], [false, false, true], [true, false, false]], 'dashes below five, the focus stroke of a hidden upper group, the zero outline');
  assert.equal(map.state(source, '100702').zero, false, 'the shell’s own zero outline stays off: the page’s cue says it');
  // While a subdistrict or a record is open the fills and the cues step back; the outlines stay.
  draw(false);
  assert.deepEqual([paintOf('100702').slice(1), paintOf('100701').slice(1), cueOf('100701'), cueOf('100702')], [[false, false], [false, false], [false, false, false], [false, false, false]]);
  assert.equal(layers.hitTest({x: 1, y: 1}), '103902', 'the page’s one click handler asks the shell which area is under the pointer');
  // An area the list holds no record in stays bare: no colour, no hatch.
  const others = store.unitsOf('1039');
  layers.update({areas: others, frame: true, selected: '', ...shellReading({stateOf: () => 'no_record', fillOf: () => '', filled: true})});
  assert.deepEqual(others.map(a => paintOf(a.code).slice(1)), [[false, false], [false, false], [false, false]]);
  cues.dispose(); layers.dispose();
  assert.deepEqual([map.layers.length, map.sources.size], [0, 0], 'the cues go first, then the shell removes its layers and sources');
});


test('the page gates what carries the reading: fills, then the condominiums', () => {
  // The legend says what dashed means in the same words at every level, and a subdistrict's chip is a district's: the figure with its n.
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /areas && m\?\.fewCount \? item\('legend-few', t\('น้อยกว่า 5 แห่ง', 'fewer than 5'\)\) : '',/);
  assert.equal(readFileSync(join(ROOT, 'js/app.js'), 'utf8').match(/item\('legend-few'/g).length, 1);
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /function subFigure\(x, m\) \{\n  if \(m\?\.state === 'unknown'\) return \{value: '—', note: t\('ยังไม่ทราบ', 'not known'\)\};\n  return figureText\(x, state\.metric, LANG, \{short: true, fewBelow: state\.data\.scale\.fewBelow\}\);/);
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /const DISTRICT_FILL_MAX_ZOOM = 13, DISTRICT_CHIP_MAX_ZOOM = 13\.5, DISTRICT_FIT_MAX_ZOOM = 12\.9;/);
  assert.ok(12.9 < CITY_MIN_ZOOM, 'a district is framed below the zoom where the base map’s buildings appear: its subdistricts read as areas of colour');
  assert.match(app, /return mode === 'unit' && lv\?\.kind === 'S' && Boolean\(lv\.measure\) && zoom < SUBAREA_FILL_MAX_ZOOM;/, 'the subdistricts of an open district are filled until one of them or a record opens');
  assert.match(app, /return mode === 'unit' && lv\?\.kind === 'S' && lv\.measure \? SUBAREA_FILL_MAX_ZOOM : OPEN_ZOOM;/, 'the condominiums wait until those fills end');
  assert.match(app, /'subareas': \['ขอบเขตเขต อำเภอ แขวง และตำบล'/, 'a site without the outlines says so once');
  assert.equal(SUBAREA_FILL_MAX_ZOOM, 14.5);
  assert.match(app, /if \(map\.getZoom\(\) < CITY_MIN_ZOOM && fillsOn\(map\.getZoom\(\)\)\) return null;/, 'while areas are filled the camera calls for no context buildings below the base map’s own');
  // The chips: a subdistrict's has more places to stand, a district's leaves at its own zoom, and a chip keeps the width of its words.
  const labels = readFileSync(join(ROOT, 'js/map-layers.js'), 'utf8'), css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
  assert.match(labels, /for \(const \[dx, dy\] of e\.tries \|\| tries \|\|/);
  assert.match(labels, /e\.visible && inWindow && zoom < e\.maxZoom && shown < maxLabels/);
  assert.match(app, /center: x\.area\.label, tries: SUB_CHIP_TRIES, \.\.\.more\};/);
  assert.match(css, /\.neighborhood-label, \.province-label \{[^}]*width: max-content; max-width: 200px;/);
  assert.match(css, /\.lost-line > span \{ min-width: 0; \}/);
});
