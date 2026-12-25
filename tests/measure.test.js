/**
 * What an area shows under the measure in use (js/measure.js). The districts and subdistricts that carry it on the map are
 * drawn by the family's shared module with the page's cues over them: tests/sublevel.test.js.
 * A price is drawn on the one national scale; a count by its rank among the areas being read. n stands beside every
 * figure; a price from fewer than five condominiums keeps its colour with a dashed outline and “จาก N แห่ง”; records
 * without a residential price are “no price” (a hatch), an area without a record is bare — never 0 for a price.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, ROOT} from './helpers.js';
import {filterUnits, districtsOf, provinceRows, METRICS, DEFAULT_METRIC, metricOf, isPrice, valueOf} from '../js/model.js';
import {buildMeasure, figureText, areaTitle} from '../js/measure.js';

import {renderInsightChart} from '../js/charts.js';
import {textOf} from './helpers.js';

const rowsOf = () => { const {data, records} = load(), units = filterUnits(data.units, {}, data.groups); return {units, provinces: provinceRows(units, {data, records, status: '', type: ''}), districts: districtsOf(units, 'records')}; };
const statesOf = m => { const s = {}; for (const v of m.byId.values()) s[v.state] = (s[v.state] || 0) + 1; return s; };

test('four measures, the price first: the median, the upper level, the condominiums that hold top-tier units, the records', () => {
  assert.deepEqual(Object.keys(METRICS), ['median', 'upper', 'top', 'records']);
  assert.equal(DEFAULT_METRIC, 'median');
  assert.deepEqual(Object.values(METRICS).map(m => [m.id, m.kind, isPrice(m.id)]), [['median', 'price', true], ['upper', 'price', true], ['top', 'count', false], ['records', 'count', false]]);
  assert.equal(metricOf('nothing').id, 'median', 'an address with an unknown measure opens on the median');
  const {provinces} = rowsOf(), bkk = provinces.find(x => x.id === 'BKK');
  assert.deepEqual(['median', 'upper', 'top', 'records'].map(m => valueOf(bkk, m)), [38300, 108800, 812, 4010]);
  assert.equal(valueOf({records: 3, price: null}, 'median'), null, 'no residential price is no value, not 0');
  assert.equal(valueOf({records: 0, price: null}, 'records'), 0, 'no record is the list’s measured 0');
  assert.match(METRICS.upper.title, /คอนโด 9 ใน 10 แห่งของพื้นที่มีราคาสูงสุดไม่เกินนี้/, 'the upper level says which percentile it is');
});

test('a price: the national colour, n beside it, a figure from fewer than five flagged; a count: its rank among the areas', () => {
  const {data} = load(), scale = data.scale, {provinces, districts} = rowsOf();
  const median = buildMeasure(provinces, {metric: 'median', scale});
  assert.deepEqual([median.price, median.ramp, statesOf(median), median.fewCount, median.noDataCount, median.zeroCount], [true, null, {measured: 51}, 16, 0, 0]);
  assert.deepEqual(median.byId.get('BKK'), {state: 'measured', fill: scale.fillOf(38300), ink: '#182327', plate: false, outline: null, value: 38300, n: 3933, few: false});
  const few = median.byId.get('LRI');
  assert.deepEqual([few.value, few.n, few.few, few.fill], [7450, 4, true, scale.fillOf(7450)], 'four condominiums: the same colour rule, flagged');
  const upper = buildMeasure(provinces, {metric: 'upper', scale});
  assert.deepEqual([upper.byId.get('BKK').value, upper.byId.get('BKK').fill, upper.byId.get('BKK').ink], [108800, scale.fillOf(108800), '#FFFFFF']);
  // The same price has the same colour for a province and for a district.
  const byDistrict = buildMeasure(districts, {metric: 'median', scale});
  assert.deepEqual([statesOf(byDistrict), byDistrict.fewCount], [{measured: 176}, 57]);
  for (const [id, x] of byDistrict.byId) assert.equal(x.fill, scale.fillOf(x.value), id);
  // Counts: 35 provinces have prices and no condominium with a top-tier unit — a measured 0, with its own outline.
  const top = buildMeasure(provinces, {metric: 'top', scale});
  assert.deepEqual([top.price, statesOf(top), top.zeroCount, top.fewCount, top.byId.get('BKK').value], [false, {measured: 16, measured_zero: 35}, 35, 0, 812]);
  assert.equal(top.ramp.levels.length, 12);
  const records = buildMeasure(provinces, {metric: 'records', scale});
  assert.deepEqual([statesOf(records), records.byId.get('BKK').value, records.byId.get('BKK').fill], [{measured: 51}, 4010, top.byId.get('BKK').fill]);
  // Rows a filter leaves without a price or without a record.
  const made = buildMeasure([{id: 'a', records: 3, price: null}, {id: 'b', records: 0, price: null}, {id: 'c', records: 9, price: {n: 9, median: 50000, upper: 90000, holding: 2}}], {metric: 'median', scale});
  assert.deepEqual([made.byId.get('a').state, made.byId.get('a').fill, made.byId.get('b').state, made.byId.get('c').state, made.noDataCount], ['no_data', null, 'no_record', 'measured', 1]);
  assert.equal(buildMeasure([{id: 'b', records: 0, price: null}, {id: 'c', records: 9, price: null}], {metric: 'records', scale}).byId.get('b').state, 'measured_zero');
});

test('the figure of a row or a tag: the value with its n; fewer than five reads “จาก N แห่ง” even where room is short', () => {
  const {provinces} = rowsOf(), bkk = provinces.find(x => x.id === 'BKK'), lri = provinces.find(x => x.id === 'LRI');
  assert.deepEqual(figureText(bkk, 'median', 'th'), {value: '38,300', note: 'จาก 3,933 แห่ง'});
  assert.deepEqual(figureText(bkk, 'median', 'en', {short: true}), {value: '38,300', note: '· n 3,933'});
  assert.deepEqual(figureText(bkk, 'top', 'th'), {value: '812', note: 'จาก 3,933 แห่ง'});
  assert.deepEqual(figureText(bkk, 'records', 'en'), {value: '4,010', note: 'records'});
  assert.deepEqual([figureText(lri, 'median', 'th', {short: true}), figureText(lri, 'median', 'en', {short: true})], [{value: '7,450', note: 'จาก 4 แห่ง'}, {value: '7,450', note: 'from 4 condominiums'}]);
  assert.deepEqual(figureText({records: 3, price: null}, 'median', 'th'), {value: '—', note: 'ไม่มีราคา'});
  assert.deepEqual(figureText({records: 0, price: null}, 'median', 'en'), {value: '—', note: 'no record'});
  assert.deepEqual(figureText({records: 1, price: null}, 'records', 'en'), {value: '1', note: 'record'});
  assert.equal(areaTitle('กรุงเทพมหานคร', bkk, 'median', 'บาท/ตร.ม.', 'th'), 'กรุงเทพมหานคร · ค่ากลาง 38,300 บาท/ตร.ม. · ระดับบน 108,800 · จาก 3,933 แห่ง · มีห้องระดับบนสุด 812 แห่ง');
  assert.equal(areaTitle('Bangkok', bkk, 'upper', 'baht/sq m', 'en'), 'Bangkok · upper level 108,800 baht/sq m · median 38,300 · from 3,933 condominiums · 812 condominiums with top-tier units');
  assert.equal(areaTitle('Bangkok', bkk, 'top', 'baht/sq m', 'en'), 'Bangkok · 812 condominiums with top-tier units · median 38,300 baht/sq m · upper level 108,800 · from 3,933 condominiums');
  assert.equal(areaTitle('x', {records: 0}, 'median', 'u', 'th'), 'x · บัญชีไม่มีรายการในพื้นที่นี้ตามตัวกรอง');
  assert.equal(areaTitle('x', {records: 2, price: null}, 'median', 'u', 'en'), 'x · 2 records · no residential price');
});

test('the comparison chart: a price from fewer than five condominiums takes no place; it is named under the bars with its n', () => {
  const {data, records, index} = load(), {units} = rowsOf();
  const element = {innerHTML: '', querySelectorAll: () => []};
  const before = globalThis.document;
  globalThis.document = {getElementById: () => element};
  try {
    const draw = (more = {}) => { renderInsightChart({elementId: 'chart', view: 'provinces', metric: 'median', units, allUnits: units, data, records, index, lang: 'th', unit: 'บาท/ตร.ม.', ...more}); return textOf(element.innerHTML); };
    const median = draw();
    assert.match(median, /^ราคาประเมินค่ากลางของคอนโดในพื้นที่ · บาท\/ตร\.ม\. · 35 จังหวัด · สีเดียวกับแผนที่ 1 ประจวบคีรีขันธ์ 55,500 จาก 153 แห่ง 2 /);
    assert.equal((element.innerHTML.match(/class="bar-row/g) || []).length, 30, 'the thirty highest of the 35 ranked provinces');
    assert.match(median, /16 จังหวัดมีราคาน้อยกว่า 5 แห่ง ไม่จัดอันดับ: ชุมพร 93,000 จาก 1 แห่ง · ตราด 71,850 จาก 2 แห่ง · .* · และอีก 8$/);
    assert.doesNotMatch(median.split('ไม่จัดอันดับ')[0], /ชุมพร|ตราด/, 'a single condominium never leads the ranking');
    const en = draw({lang: 'en', unit: 'baht/sq m'});
    assert.match(en, /16 provinces with fewer than 5 prices, not ranked: Chumphon 93,000 from 1 condominium · Trat 71,850 from 2 condominiums · .* · and 8 more$/);
    // A count ranks every area that has one: nothing is left under the bars.
    const count = draw({metric: 'records'});
    assert.match(count, /51 จังหวัด · สีเดียวกับแผนที่ 1 กรุงเทพมหานคร 4,010 รายการ 2 ชลบุรี/);
    assert.doesNotMatch(count, /ไม่จัดอันดับ/);
    const districts = draw({view: 'districts', units: units.filter(u => u.province === 'BKK'), province: 'BKK'});
    assert.match(districts, /· กรุงเทพมหานคร · 49 เขต·อำเภอ 1 เขตปทุมวัน 106,750 จาก 70 แห่ง/);
    assert.match(districts, /1 เขต·อำเภอมีราคาน้อยกว่า 5 แห่ง ไม่จัดอันดับ: เขตพระนคร 50,200 จาก 3 แห่ง$/);
  } finally { globalThis.document = before; }
});
