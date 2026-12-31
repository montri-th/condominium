/**
 * Reading purchasing power from the appraisal prices, beyond the average (js/reading.js). The page may say what the price
 * level of the homes of an area or round a building is; it may not say what the residents earn, spend or want. Every
 * sentence here is chosen by the figures alone — one case of each rule below — and the page shows it under the chip
 * “อนุมาน / Inference” with the proxy named (tests/views.test.js checks the views).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './helpers.js';
import {filterUnits, districtsOf, provinceRows, provinces, hiddenTop} from '../js/model.js';
import {summarizeInsight} from '../js/area-insight.js';
import {provinceName} from '../js/panel.js';
import {AROUND_M, PROXY, STANDING_N, standingOf, metresBetween, drawnAt, aroundRecord, areaDecision, countryDecision, recordDecision} from '../js/reading.js';

const districts = () => { const {data} = load(); return districtsOf(filterUnits(data.units, {}, data.groups), 'records'); };
const price = (n, median, upper, holding, tiers, topUnits = 0) => ({n, median, upper, holding, tiers, topUnits, topKnown: topUnits ? 1 : 0});
/** Words the page never uses for a reading of prices: they would claim what the residents earn, spend or want. */
const CLAIMS = /รายได้|กำลังจ่าย|ยินดีจ่าย|ความพร้อมใช้จ่าย|income|willingness|spending|afford|wealth|rich|รวย/i;

test('the proxy is named in both languages and claims a price level only', () => {
  assert.equal(PROXY.th, 'ราคาประเมินของรัฐ ใช้แทนระดับราคาที่อยู่อาศัย ไม่ใช่รายได้ของผู้อยู่');
  assert.equal(PROXY.en, 'The government’s appraisal price stands for the price level of the homes, not for what the residents earn');
  assert.equal(AROUND_M, 1000);
  assert.equal(STANDING_N, 5);
});

test('an area: one sentence by its figures — few, a wide top base, a hidden top group, low, mixed, middle', () => {
  const {data} = load(), scale = data.scale, say = (p, lang = 'th') => areaDecision({name: lang === 'en' ? 'Sample district' : 'เขตตัวอย่าง', price: p, scale, word: lang === 'en' ? 'district' : 'เขต', starts: lang === 'en' ? ['A', 'B'] : ['ก', 'ข'], lang});
  assert.equal(areaDecision({name: 'x', price: null, scale}), null, 'no price: no sentence');
  assert.equal(areaDecision({name: 'x', price: price(0, null, null, 0, [0, 0, 0, 0, 0]), scale}), null);
  const cases = {
    few: price(3, 90000, 120000, 2, [0, 0, 0, 1, 2]),
    top: price(10, 105000, 200000, 9, [0, 0, 1, 3, 6]),
    hidden: price(40, 20000, 150000, 6, [20, 10, 5, 3, 2], 1916),
    low: price(40, 20000, 40000, 0, [20, 15, 5, 0, 0]),
    mixed: price(40, 45000, 150000, 6, [2, 8, 18, 9, 3]),
    middle: price(40, 45000, 70000, 0, [2, 8, 20, 10, 0]),
  };
  for (const [rule, p] of Object.entries(cases)) {
    for (const lang of ['th', 'en']) {
      const d = say(p, lang);
      assert.equal(d.rule, rule, `${rule} (${lang})`);
      assert.ok(d.text.length > 30);
      assert.doesNotMatch(d.text, CLAIMS, `${rule}: no claim about the residents`);
      if (lang === 'en') assert.doesNotMatch(d.text, /[\u0E01-\u0E3A\u0E40-\u0E4E]/, `${rule}: English without Thai`);
    }
  }
  assert.match(say(cases.few).text, /^มีราคาเพียง 3 แห่ง ให้อ่านเป็นรายอาคาร/);
  assert.match(say(cases.top).text, /คอนโด 6 จาก 10 แห่งอยู่ระดับบนสุดของประเทศ/);
  assert.match(say(cases.hidden).text, /^ธุรกิจราคาสูงอย่าเพิ่งตัดเขตตัวอย่างออกเพราะค่ากลางต่ำ ให้เลือกจุดใกล้คอนโด 6 แห่งที่มีห้องระดับบนสุด \(รวมอย่างน้อย 1,916 ห้องชุดเท่าที่รู้\)/);
  assert.match(say(cases.hidden, 'en').text, /6 condominiums .*top-tier units \(at least 1,916 units where known\)/);
  assert.match(say(cases.low).text, /บัญชีไม่มีคอนโดที่มีห้องระดับบนสุด/);
  assert.match(say(cases.mixed).text, /ธุรกิจราคาสูงควรอยู่ใกล้คอนโด 6 แห่งที่มีห้องระดับบนสุด เริ่มที่ก/, 'it names where to begin');
  assert.match(say(cases.middle).text, /ยังไม่มีห้องถึงระดับบนสุดของประเทศ/);
  // The order of the rules: a figure from fewer than five condominiums is never read as the picture of an area.
  assert.equal(say({...cases.top, n: 4}).rule, 'few');
  assert.equal(say({...cases.hidden, tiers: [1, 1, 1, 1, 36], median: 20000}).rule, 'top', 'half of the condominiums in the top tier comes before a low median');
});

test('the districts of the data: every one with a price gets one sentence; the examples of the work order read as hidden', () => {
  const {data} = load(), scale = data.scale, rules = new Map();
  for (const u of districts()) {
    const d = areaDecision({name: u.name, price: u.price, scale, word: 'เขต', lang: 'th'});
    if (!u.price?.n) { assert.equal(d, null); continue; }
    assert.doesNotMatch(d.text, CLAIMS);
    rules.set(d.rule, (rules.get(d.rule) || 0) + 1);
  }
  assert.deepEqual(Object.fromEntries([...rules].sort()), {few: 57, hidden: 21, low: 50, middle: 13, mixed: 32, top: 3});
  const of = id => { const u = districts().find(x => x.id === id); return [areaDecision({name: u.name, price: u.price, scale, word: 'เขต', lang: 'th'}).rule, u.price.median, u.price.holding]; };
  assert.deepEqual(of('1103'), ['hidden', 15000, 4], 'บางพลี: a low median, four condominiums that hold top-tier units');
  assert.deepEqual(of('1020'), ['hidden', 27800, 8], 'บางกอกน้อย: eight');
  assert.equal(of('1007')[0], 'top', 'ปทุมวัน');
  // The list “พื้นที่ที่ค่ากลางซ่อนกลุ่มบน” ranks by the count of top-tier condominiums, never by the median.
  const hidden = hiddenTop(districts(), scale);
  assert.equal(hidden.length, 22);
  for (const x of hidden) assert.ok(x.price.median < scale.median && x.price.holding > 0);
  for (let i = 1; i < hidden.length; i++) assert.ok(hidden[i - 1].price.tiers[4] >= hidden[i].price.tiers[4], 'most top-tier condominiums first');
  assert.ok(hidden.some((x, i) => i && hidden[i - 1].price.median < x.price.median), 'not in the order of the median');
});

test('standing: an area’s place by median beside its place by upper level, among areas with five prices or more', () => {
  const rows = districts();
  const s = standingOf('1007', rows);
  assert.deepEqual([s.of, s.median, s.upper, s.near.map(x => x.id)], [119, 1, 1, ['1004', '1037']]);
  assert.equal(rows.filter(x => x.price?.n >= STANDING_N).length, 119);
  // An area can stand in the middle by one and near the front by the other: what an average hides.
  const apart = rows.filter(x => x.price?.n >= STANDING_N).map(x => ({id: x.id, s: standingOf(x.id, rows)})).filter(x => x.s.median - x.s.upper >= 30);
  assert.ok(apart.length >= 5, `${apart.length} districts stand 30 places higher by their upper level than by their median`);
  const few = rows.find(x => x.price?.n > 0 && x.price.n < STANDING_N);
  assert.equal(standingOf(few.id, rows), null, 'fewer than five prices: no place');
  assert.equal(standingOf('nowhere', rows), null);
  assert.equal(standingOf('1007', rows.filter(x => x.id === '1007')), null, 'alone: nothing to stand among');
  // Bangkok among the provinces (the province view prints it).
  const {data, records} = load(), units = filterUnits(data.units, {}, data.groups);
  const p = standingOf('BKK', provinceRows(units, {data, records, status: '', type: ''}));
  assert.deepEqual([p.of, p.median, p.upper], [35, 14, 2]);
});

test('round a building: the condominiums within 1 km of where the page draws it, and the nearest of the top tier', () => {
  const {data, records} = load(), check = records.byId.get('e10b0ef7-2e88-4f75-be5b-6d750a688c3e');
  assert.deepEqual(drawnAt(check), [100.53936, 13.73541], 'a record tied to its building is measured from the building');
  assert.notDeepEqual(drawnAt(check), [check.lon, check.lat]);
  const loose = records.records.find(r => r.at && !r.link);
  assert.deepEqual(drawnAt(loose), [loose.lon, loose.lat], 'else from the list’s reference point');
  assert.equal(drawnAt(records.records.find(r => !r.at && !r.link)), null);
  const placed = records.records.find(r => !r.at && r.link);
  assert.deepEqual(drawnAt(placed), placed.link.points[0], 'a record whose own point is held back stands on its known building');
  assert.ok(Math.abs(metresBetween([100.5, 13.7], [100.5, 13.709]) - 995) < 2);
  const a = aroundRecord(check, records.records, data.scale);
  assert.deepEqual([a.radiusM, a.list.length, a.price.n, a.price.median, a.top], [1000, 25, 25, 120000, 21]);
  assert.ok(a.list.every((x, i) => x.metres <= 1000 && x.record !== check && (!i || a.list[i - 1].metres <= x.metres)), 'nearest first, itself left out');
  assert.deepEqual([a.nearestTop.record.tier, Math.round(a.nearestTop.metres)], [4, 40]);
  assert.equal(aroundRecord(records.records.find(r => !r.at && !r.link), records.records, data.scale), null, 'no point: nothing is said about its surroundings');
});

test('a building: one sentence by its figures — one real record of every rule', () => {
  const {data, records} = load(), scale = data.scale;
  const cases = {
    no_price: '02fc61cd-c8e3-4496-a60a-ccd76002b440', top_alone: '30a6c000-73be-4e6b-92aa-c2da6c13a03c', top_cluster: '00bfc013-3fc6-4b5d-96e5-e740ee03b15d',
    top_thin: '027efe5c-0154-4974-ac9e-5daa2ab6883d', top_single: '10583e0f-1d7f-4bb5-8ff4-019f7521c010', beside_top: '001b6b0d-3743-4b89-aa97-ecf293c50c49',
    some_floors: '00d7b27e-ad25-42b0-b5d5-5a105641e38a', level: '000d1ce0-6d4f-4000-abf6-5dc710ee05d4',
  };
  for (const [rule, id] of Object.entries(cases)) {
    const record = records.byId.get(id), around = aroundRecord(record, records.records, scale);
    for (const lang of ['th', 'en']) {
      const d = recordDecision({record, around, scale, lang});
      assert.equal(d.rule, rule, `${id} (${lang})`);
      assert.doesNotMatch(d.text, CLAIMS, `${rule}: no claim about the residents`);
      if (lang === 'en') assert.doesNotMatch(d.text, /[\u0E01-\u0E3A\u0E40-\u0E4E]/, `${rule}: English without Thai`);
    }
  }
  const check = records.byId.get('e10b0ef7-2e88-4f75-be5b-6d750a688c3e'), d = recordDecision({record: check, around: aroundRecord(check, records.records, scale), scale, lang: 'th'});
  assert.deepEqual([d.rule, d.text], ['top_cluster', 'รอบ 1 กม. มีคอนโดระดับบนสุดอีก 21 แห่ง ธุรกิจราคาสูงจึงมีฐานที่อยู่อาศัยทั้งย่าน ไม่ต้องพึ่งอาคารนี้อาคารเดียว']);
  // Every record of the list gets exactly one rule.
  const count = new Map();
  for (const r of records.records) { const rule = recordDecision({record: r, around: aroundRecord(r, records.records, scale), scale}).rule; count.set(rule, (count.get(rule) || 0) + 1); }
  assert.deepEqual(Object.fromEntries([...count].sort()), {beside_top: 2436, level: 5081, no_price: 136, some_floors: 60, top_alone: 23, top_cluster: 622, top_single: 50, top_thin: 151});
});

test('the country: where a premium business looks first and what a screen by averages would pass over', () => {
  const {data, records} = load(), units = filterUnits(data.units, {}, data.groups);
  for (const lang of ['th', 'en']) {
    const nameOf = c => provinceName(c, lang);
    const insight = summarizeInsight(units, {data, records, status: '', type: '', province: '', provinces: provinces(), nameOf});
    const d = countryDecision({insight, scale: data.scale, lang, nameOf: x => x.name});
    assert.equal(d.rule, 'country');
    assert.doesNotMatch(d.text, CLAIMS);
    if (lang === 'th') assert.match(d.text, /^ธุรกิจราคาสูงเริ่มดูที่กรุงเทพมหานคร.* เพราะมีคอนโดระดับบนสุด 92% ของประเทศ แล้วจึงดูอีก 22 เขต·อำเภอ/);
    else assert.match(d.text, /^A premium business looks first at Bangkok, Phuket and Nakhon Ratchasima, which hold 92% of the country’s top-tier condominiums, then at 22 more districts/);
  }
  assert.equal(countryDecision({insight: {items: [], by: 'price'}, scale: data.scale}), null);
  assert.equal(countryDecision({insight: {items: [{name: 'x'}], by: 'records', hidden: []}, scale: data.scale}), null, 'a finding that is not about the price gives no sentence');
});
