/**
 * The area's context over time (js/trend-view.js; the demo hub's new-demo guide §7). Two readings, both published by
 * CityMETER · Administrative Area and read by relative URL: condominiums registered with the Department of Lands by
 * year (province and country) and people in the civil register by month (country, province, district). They are
 * context for the area — another register and another unit than the appraisal records of this page — and never a
 * series of this dataset. The fixtures are cuts of the published files.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, readJSON, textOf, ROOT} from './helpers.js';
import {REGISTRATIONS_FILE, POPULATION_BASE, REGISTRATIONS_ID, POPULATION_ID, trendAt, provinceAt, populationFile, populationDoc, validTrend,
  trendBlock, registrationsBlock, populationBlock, trendSources, registrationsAllZero, REGISTRATIONS_MONTH_FILE, monthlyDocs, openYear, fullYears, openYearLine} from '../js/trend-view.js';
import {TREND_SCHEMA, direction} from '../js/shell/trend.js';
import {trendSection, renderOverview, provinceName} from '../js/panel.js';
import {buildOverview} from '../js/profile-model.js';
import {summarizeInsight} from '../js/area-insight.js';
import {filterUnits, provinces, provinceRows} from '../js/model.js';
import {buildMeasure} from '../js/measure.js';
import {inkFor, needsPlate} from '../js/scales.js';

const registrations = readJSON('tests/fixtures/condo-registrations-cut.json');
const pack = readJSON('tests/fixtures/population-pack-cut.json');
const people = populationDoc(pack);
const names = {TH: ['ประเทศไทย', 'Thailand'], BKK: ['กรุงเทพมหานคร', 'Bangkok'], AYA: ['พระนครศรีอยุธยา', 'Phra Nakhon Si Ayutthaya'], 'BKK/D/1030': ['เขตจตุจักร', 'Chatuchak']};
const nameOf = lang => at => names[at]?.[lang === 'en' ? 1 : 0] || at;
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E4E]/;

test('both readings are read by relative URL from Administrative Area, by the shared trend module', () => {
  assert.equal(REGISTRATIONS_FILE, '../administrativearea/data/trend/condo-registrations.json');
  assert.equal(POPULATION_BASE, '../administrativearea/data/trend/population-pack/');
  assert.equal(populationFile('TH'), '../administrativearea/data/trend/population-pack/TH.json');
  assert.equal(populationFile('BKK/D/1030'), '../administrativearea/data/trend/population-pack/BKK.json', 'a district reads its province’s pack');
  const src = readFileSync(join(ROOT, 'js/trend-view.js'), 'utf8');
  assert.match(src, /from '\.\/shell\/trend\.js'/);
  assert.doesNotMatch(src, /https?:\/\//, 'no absolute address: the demos stand side by side');
  // This dataset ships no series of its own.
  assert.throws(() => readFileSync(join(ROOT, 'data/trend/index.json')), /ENOENT/);
});

test('addresses: the country, a province, a district; the registrations file stops at the province', () => {
  assert.equal(trendAt({}), 'TH');
  assert.equal(trendAt({province: 'BKK'}), 'BKK');
  assert.equal(trendAt({province: 'BKK', area: {id: '1030', province: 'BKK'}}), 'BKK/D/1030');
  assert.equal(provinceAt('BKK/D/1030'), 'BKK');
  assert.equal(provinceAt('TH'), 'TH');
  assert.equal(provinceAt(''), 'TH');
});

test('the fixtures are the contract and name the measure each reading expects', () => {
  assert.equal(registrations.schema, TREND_SCHEMA);
  assert.ok(validTrend(registrations, REGISTRATIONS_ID));
  assert.ok(!validTrend(registrations, POPULATION_ID), 'a file of another measure is refused');
  assert.equal(pack.schema, 'citymeter-trend-pack/1');
  assert.ok(validTrend(people, POPULATION_ID));
  assert.ok(!validTrend(null, POPULATION_ID));
  assert.equal(registrations.time.grain, 'year');
  assert.equal(people.time.grain, 'month');
  assert.equal(registrations.boundary.level, 'province');
});

test('condominiums registered by year: the province’s line, also for a district; the country without the province’s question', () => {
  const bkk = registrationsBlock(registrations, 'BKK', {nameOf: nameOf('th'), lang: 'th'});
  assert.match(bkk, /data-measure="condo-registrations"/);
  const t = textOf(bkk);
  assert.match(t, /อาคารชุดจดทะเบียนใหม่ในจังหวัดนี้มากขึ้นหรือน้อยลง/, 'the file’s question, written for a province');
  assert.match(t, /กรุงเทพมหานคร · อาคารชุดจดทะเบียนใหม่: 65 แห่งในปี 2567/);
  assert.match(t, /ดูเป็นตาราง/);
  // a district reads the line of its province and says whose line it is
  const district = registrationsBlock(registrations, 'BKK/D/1030', {nameOf: nameOf('th'), lang: 'th'});
  assert.match(textOf(district), /กรุงเทพมหานคร · อาคารชุดจดทะเบียนใหม่: 65 แห่งในปี 2567/);
  // the country: the same reading without the question about “this province”
  const th = textOf(registrationsBlock(registrations, 'TH', {nameOf: nameOf('th'), lang: 'th'}));
  assert.match(th, /ประเทศไทย · อาคารชุดจดทะเบียนใหม่: 143 แห่งในปี 2567 จาก 368 แห่งในปี 2557/);
  assert.doesNotMatch(th, /ในจังหวัดนี้/);
  // the last year is not yet complete in the file: it is never drawn as a zero
  assert.deepEqual(registrations.areas.TH.at(-1), ['2025', null, 'not_yet']);
  assert.doesNotMatch(th, /ในปี 2568/);
  // English
  const en = textOf(registrationsBlock(registrations, 'BKK', {nameOf: nameOf('en'), lang: 'en'}));
  assert.match(en, /Bangkok · Condominiums registered: 65 condominiums in 2024/);
  assert.ok(!THAI.test(en), en.match(/\S*[\u0E01-\u0E3A\u0E40-\u0E4E]\S*/)?.[0]);
  // a place the file does not hold: no section (never an empty chart)
  assert.equal(registrationsBlock(registrations, 'CMI', {nameOf: nameOf('th')}), '');
  assert.equal(trendBlock(registrations, 'BKK', {id: POPULATION_ID}), '', 'a reading asked of the wrong file is left out');
});

test('people in the register by month: the place itself, country, province or district', () => {
  for (const at of ['TH', 'BKK', 'BKK/D/1030']) {
    const html = populationBlock(people, at, {nameOf: nameOf('th'), lang: 'th'});
    assert.match(html, /data-measure="population"/, at);
    assert.match(textOf(html), new RegExp(`${names[at][0]} · คนในทะเบียน`), at);
    const en = textOf(populationBlock(people, at, {nameOf: nameOf('en'), lang: 'en'}));
    assert.match(en, new RegExp(`${names[at][1]} · Registered population`), at);
    assert.ok(!THAI.test(en), `${at}: ${en.match(/\S*[\u0E01-\u0E3A\u0E40-\u0E4E]\S*/)?.[0]}`);
  }
  assert.ok(['up', 'down', 'flat', 'mixed', 'none'].includes(direction(people, 'BKK').state));
  assert.equal(populationBlock(people, 'BKK/D/1050', {nameOf: nameOf('th')}), '', 'a district the pack cut does not hold');
});

test('the sources join the view’s one provenance line, each with the day it was read', () => {
  const th = trendSources({registrations, population: people}, 'th');
  assert.match(th, /อาคารชุดจดทะเบียนรายปี: กรมที่ดิน ผ่าน CityMETER Administrative Area อ่าน 18 ธ\.ค\. 2569/);
  assert.match(th, /คนรายเดือน: ทะเบียนราษฎร .* ผ่าน CityMETER Administrative Area อ่าน 13 ธ\.ค\. 2569/);
  const en = trendSources({registrations, population: people}, 'en');
  assert.match(en, /condominiums registered by year: Department of Lands, via CityMETER Administrative Area, read 18 Dec 2026/);
  assert.match(en, /people by month: civil register .* via CityMETER Administrative Area, read 13 Dec 2026/);
  assert.equal(trendSources({}, 'th'), '');
  assert.equal(trendSources({registrations}, 'en').includes('people'), false);
});

test('where the registrations file shows none in a province this list holds records in, the view says the sources disagree', () => {
  assert.equal(registrationsAllZero(registrations, 'AYA'), true);
  assert.equal(registrationsAllZero(registrations, 'BKK'), false);
  assert.equal(registrationsAllZero(registrations, 'TH'), false);
  assert.equal(registrationsAllZero(registrations, 'CMI'), false, 'a place the file does not hold is not a zero');
  assert.equal(registrationsAllZero(people, 'BKK'), false);
  const {data} = load();
  const here = data.areaTotals.get('AYA').records;
  assert.ok(here > 0, 'the appraisal list holds records in that province');
  const section = lang => trendSection({lang, trend: {registrations: registrationsBlock(registrations, 'AYA', {nameOf: nameOf(lang), lang}), people: '', disagree: {records: here, province: 'AYA'}, source: ''}});
  assert.match(textOf(section('th')), new RegExp(`สองแหล่งไม่ตรงกันในจังหวัดนี้: .*ไม่มีอาคารชุดจดทะเบียนในพระนครศรีอยุธยา แต่บัญชีราคาประเมินมี ${here} รายการ · ยังไม่ได้ตรวจสาเหตุ`));
  assert.match(textOf(section('en')), new RegExp(`The two sources disagree in this province: .* shows none registered in Phra Nakhon Si Ayutthaya, while the appraisal list holds ${here} records · the cause has not been checked`));
  assert.doesNotMatch(textOf(trendSection({lang: 'th', trend: {registrations: registrationsBlock(registrations, 'BKK', {nameOf: nameOf('th')}), people: ''}})), /ไม่ตรงกัน/);
});

test('the section: two headings that call it the area’s context, before the one provenance line; nothing when neither has data', () => {
  assert.equal(trendSection({lang: 'th', trend: null}), '');
  assert.equal(trendSection({lang: 'th'}), '');
  const {data, index, records, points} = load();
  for (const lang of ['th', 'en']) {
    const name = c => provinceName(c, lang);
    const units = filterUnits(data.units, {}, data.groups);
    const trend = {registrations: registrationsBlock(registrations, 'TH', {nameOf: nameOf(lang), lang}), people: populationBlock(people, 'TH', {nameOf: nameOf(lang), lang}),
      source: trendSources({registrations, population: people}, lang)};
    const scope = {data, records, status: '', type: '', province: ''};
    const paint = v => { const fill = data.scale.fillOf(v); return {fill, ink: inkFor(fill), plate: needsPlate(fill)}; };
    const html = renderOverview({insight: summarizeInsight(units, {...scope, provinces: provinces(), nameOf: name}),
      overview: buildOverview(units, {...scope, metric: 'median', allUnits: units, nameOf: name, points}),
      measure: buildMeasure(provinceRows(units, scope), {metric: 'median', scale: data.scale}),
      ctx: {meta: data.meta, scale: data.scale, paint, index, lang, trend, recordsLoaded: true}});
    assert.equal((html.match(/id="ctx-trend"/g) || []).length, 1, 'one anchor for the section');
    assert.equal((html.match(/class="panel-section trend-section"/g) || []).length, 2);
    assert.ok(html.indexOf('id="ctx-trend"') < html.indexOf('panel-foot provenance'), 'before the provenance line');
    assert.equal((html.match(/panel-foot provenance"/g) || []).length, 1);
    const t = textOf(html);
    if (lang === 'th') {
      assert.match(t, /บริบทพื้นที่: อาคารชุดจดทะเบียนรายปี/);
      assert.match(t, /บริบทพื้นที่: คนรายเดือน/);
      assert.match(t, /เป็นคนละทะเบียนและคนละหน่วยกับรายการในบัญชีราคาประเมินของหน้านี้/);
      assert.match(t, /อาคารชุดจดทะเบียนรายปี: กรมที่ดิน ผ่าน CityMETER Administrative Area/);
    } else {
      assert.match(t, /Area context: condominiums registered by year/);
      assert.match(t, /Area context: people by month/);
      assert.match(t, /another register and another unit than the appraisal records of this page/);
    }
    // the page's own measure is untouched by the context
    assert.match(t, lang === 'th' ? /8,559 รายการในบัญชีราคาประเมิน 8,060 ผ่านเกณฑ์นับของทะเบียนวิจัย/ : /8,559 records in the appraisal list 8,060 pass the research register’s count rule/);
  }
});

/* ---------- a year that is not over ---------- */

const monthPack = readJSON('tests/fixtures/condo-registrations-month-cut.json');
/** The yearly file once it carries the year in progress: 2567 and 2568 whole, 2569 up to the last month reported. */
const withOpenYear = (more = {}) => ({...registrations, time: {...registrations.time, end: '2026', ...more},
  areas: {...registrations.areas, TH: [...registrations.areas.TH.filter(r => r[0] < '2024'), ['2024', 148, 'measured'], ['2025', 129, 'measured'], ['2026', 84, 'measured']]}});

test('the monthly registrations: one file of counts, or a pack of counts and units; another measure is no monthly file', () => {
  assert.equal(REGISTRATIONS_MONTH_FILE, '../administrativearea/data/trend/condo-registrations-month.json');
  const months = monthlyDocs(monthPack);
  assert.deepEqual([months.count.measure.id, months.units.measure.id], ['condo-registrations-month', 'condo-registrations-month-units']);
  assert.deepEqual([months.count.areas.TH.length, months.count.time.start, months.count.time.end], [35, '2024-01', '2026-11']);
  assert.equal(months.count.areas.TH.reduce((n, r) => n + r[1], 0), 386, 'a registration reported in two months is counted once');
  const alone = monthlyDocs(months.count);
  assert.deepEqual([alone.count, alone.units], [months.count, null], 'one citymeter-trend/1 file of counts');
  assert.equal(monthlyDocs(registrations), null, 'the yearly file is not a monthly one');
  assert.equal(monthlyDocs(pack), null, 'the population pack holds no registrations');
  assert.equal(monthlyDocs(null), null);
});

test('the open year is known from the monthly file, else from the file’s own mark, else from the day it was read; a full file has none', () => {
  const months = monthlyDocs(monthPack), doc = withOpenYear();
  assert.deepEqual(openYear(doc, months), {year: '2026', through: '2026-11'});
  assert.deepEqual(openYear(withOpenYear({preliminaryFrom: '2026'})), {year: '2026', through: ''});
  assert.deepEqual(openYear(doc), {year: '2026', through: ''}, 'measured up to the year it was read in');
  assert.equal(openYear({...doc, source: {...doc.source, retrievedAt: '2027-01-15T10:00:00+07:00'}}), null, 'read after the year ended: the year is whole');
  assert.equal(openYear(registrations), null, 'the last measured year is over');
  // The bars and the direction never compare the open year: its points read “not yet”.
  const full = fullYears(doc, openYear(doc, months));
  assert.deepEqual(full.areas.TH.slice(-3), [['2024', 148, 'measured'], ['2025', 129, 'measured'], ['2026', null, 'not_yet']]);
  assert.deepEqual(doc.areas.TH.at(-1), ['2026', 84, 'measured'], 'the file itself is not changed');
  assert.equal(fullYears(doc, null), doc);
  const d = direction(full, 'TH', {});
  assert.deepEqual([d.latest.period ?? d.latest.end, d.latest.value], ['2025', 129], 'the direction stops at the last full year');
});

test('the open year in words: its count up to the month reported, then the last 12 report months against the 12 before', () => {
  const months = monthlyDocs(monthPack), doc = withOpenYear();
  const th = textOf(openYearLine(doc, months, 'TH', {nameOf: nameOf('th'), lang: 'th'}));
  assert.equal(th, '2569 (ถึง พ.ย.): 84 แห่ง 12 เดือนล่าสุด (ธ.ค. 2568 – พ.ย. 2569) 103 แห่ง เทียบ 138 แห่งใน 12 เดือนก่อนหน้า · 37,829 ห้องชุด เทียบ 58,086 · ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม');
  const en = textOf(openYearLine(doc, months, 'TH', {nameOf: nameOf('en'), lang: 'en'}));
  assert.equal(en, '2026 (to Nov): 84 condominiums Latest 12 report months (Dec 2025 – Nov 2026) 103 , against 138 in the 12 months before · 37,829 units, against 58,086 · a year that is not over is not compared with full years');
  assert.ok(!THAI.test(en));
  // Without the monthly file the open year stands alone and says so; a full file adds no line.
  assert.equal(textOf(openYearLine(doc, null, 'TH', {lang: 'th'})), '2569 (ยังไม่ครบปี): 84 แห่ง · ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม');
  assert.equal(openYearLine(registrations, null, 'TH', {lang: 'th'}), '');
  const block = registrationsBlock(doc, 'TH', {months, nameOf: nameOf('th'), lang: 'th'});
  assert.match(block, /<p class="trend-open" data-open-year="2026">/);
  // The open year is never read as a fall: the sentence, the bars and the table above its line stop at the last full year.
  const [above, line] = textOf(block).split('2569 (ถึง พ.ย.)');
  assert.match(above, /^ประเทศไทย · อาคารชุดจดทะเบียนใหม่: 129 แห่งในปี 2568 จาก 326 แห่งในปี 2558/);
  assert.doesNotMatch(above, /\b84\b/, 'the count of the open year stands in its own line only');
  assert.deepEqual(above.match(/2569[^\d]{0,22}/g), ['2569 ยังไม่ถึงรอบข้อมูล '], 'in the table the open year reads “not yet”');
  assert.match(line, /^: 84 แห่ง 12 เดือนล่าสุด/);
});
