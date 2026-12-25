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
  trendBlock, registrationsBlock, populationBlock, trendSources, registrationsAllZero, REGISTRATIONS_MONTH_FILE, REGISTRATIONS_MONTH_UNITS_FILE,
  REGISTRATIONS_MONTH_ID, REGISTRATIONS_MONTH_UNITS_ID, monthlyDocs, openYear, fullYears, recentYearsLine, monthlyLine} from '../js/trend-view.js';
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

const monthCount = readJSON('tests/fixtures/condo-registrations-month-cut.json'), monthUnits = readJSON('tests/fixtures/condo-registrations-month-units-cut.json');
const REPORTS = {id: 'dol-monthly-registration-reports', from: '2024', to: '2026',
  definition: 'อาคารชุดในรายงานการจดทะเบียนอาคารชุดรายเดือนของกรมที่ดิน นับในปีของวันจดทะเบียน รายการที่รายงานซ้ำนับครั้งเดียว',
  definitionEn: 'Condominiums in the Department of Lands’ monthly registration reports, counted in the year of their registration date; a registration reported twice counts once'};
/**
 * The yearly file as Administrative Area builds it once the monthly reports are read: the pages to 2566, then a second
 * segment from the reports by registration date — 2567 and 2568 whole, 2569 not yet. `last` replaces the 2569 point.
 */
const twoSegments = (last = ['2026', null, 'not_yet'], more = {}) => ({...registrations, time: {...registrations.time, end: '2026', ...more},
  segments: [{...registrations.segments[0], to: '2023'}, REPORTS],
  areas: {...registrations.areas, TH: [...registrations.areas.TH.filter(r => r[0] < '2024'), ['2024', 148, 'measured'], ['2025', 128, 'measured'], last]}});

test('the monthly reports: two files of the same months, each naming its measure; anything else is no monthly file', () => {
  assert.equal(REGISTRATIONS_MONTH_FILE, '../administrativearea/data/trend/condo-registrations-month.json');
  assert.equal(REGISTRATIONS_MONTH_UNITS_FILE, '../administrativearea/data/trend/condo-registrations-month-units.json');
  assert.deepEqual([REGISTRATIONS_MONTH_ID, REGISTRATIONS_MONTH_UNITS_ID], ['condo-registrations-month', 'condo-registrations-month-units']);
  for (const doc of [monthCount, monthUnits]) {
    assert.equal(doc.schema, TREND_SCHEMA);
    assert.deepEqual([doc.time.grain, doc.time.start, doc.time.end, doc.areas.TH.length, doc.direction.rule], ['month', '2024-01', '2026-11', 35, 'monthly-12v12']);
  }
  assert.deepEqual([monthCount.measure.id, monthCount.measure.unit, monthUnits.measure.id, monthUnits.measure.unit, monthUnits.measure.unitEn], ['condo-registrations-month', 'แห่ง', 'condo-registrations-month-units', 'ห้อง', 'homes']);
  assert.equal(monthCount.areas.TH.reduce((n, r) => n + r[1], 0), 385, 'a registration reported in two reports counts once');
  const months = monthlyDocs(monthCount, monthUnits);
  assert.deepEqual([months.count, months.units], [monthCount, monthUnits]);
  assert.deepEqual(monthlyDocs(monthCount), {count: monthCount, units: null}, 'a site that carries the counts alone');
  assert.equal(monthlyDocs(monthCount, registrations).units, null, 'the yearly file is not the units');
  assert.equal(monthlyDocs(monthCount, {...monthUnits, time: {...monthUnits.time, end: '2026-10'}}).units, null, 'units of other months are not read beside the counts');
  assert.equal(monthlyDocs(monthUnits, monthCount), null, 'the units are not the counts');
  assert.equal(monthlyDocs(registrations), null, 'the yearly file is not a monthly one');
  assert.equal(monthlyDocs(people), null);
  assert.equal(monthlyDocs(null, monthUnits), null);
});

test('the open year is known from the monthly file, else the file’s own mark, else the day it was read; a full file has none', () => {
  const months = monthlyDocs(monthCount, monthUnits);
  assert.deepEqual(openYear(twoSegments(), months), {year: '2026', through: '2026-11'}, 'the reports run to November 2569');
  assert.equal(openYear(twoSegments()), null, 'the file itself marks 2569 “not yet”: nothing measured is open');
  // A file that carries a measured figure for the year in progress: the page takes it out of every comparison.
  const measured = twoSegments(['2026', 84, 'measured']);
  assert.deepEqual(openYear(measured, months), {year: '2026', through: '2026-11'});
  assert.deepEqual(openYear(twoSegments(['2026', 84, 'measured'], {preliminaryFrom: '2026'})), {year: '2026', through: ''});
  assert.deepEqual(openYear(measured), {year: '2026', through: ''}, 'measured up to the year it was read in');
  assert.equal(openYear({...measured, source: {...measured.source, retrievedAt: '2027-01-15T10:00:00+07:00'}}), null, 'read after the year ended: the year is whole');
  assert.equal(openYear(registrations), null, 'the published file: its last measured year is over');
  const full = fullYears(measured, openYear(measured, months));
  assert.deepEqual(full.areas.TH.slice(-3), [['2024', 148, 'measured'], ['2025', 128, 'measured'], ['2026', null, 'not_yet']]);
  assert.deepEqual(measured.areas.TH.at(-1), ['2026', 84, 'measured'], 'the file itself is not changed');
  assert.equal(fullYears(measured, null), measured);
  const d = direction(full, 'TH', {});
  assert.deepEqual([d.latest.end, d.latest.value, d.base.value], ['2025', 128, 148], 'the direction stops at the last full year, inside the reports’ own segment');
});

test('the last years in plain counts come from the file: the full years of its last segment, the year not over without a figure', () => {
  const months = monthlyDocs(monthCount, monthUnits), doc = twoSegments();
  assert.equal(textOf(recentYearsLine(doc, months, 'TH', {lang: 'th'})),
    `ปี 2567 148 แห่ง · ปี 2568 128 แห่ง · ปี 2569 ยังไม่ครบปี จึงยังไม่มีตัวเลขรายปี · ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม · ${REPORTS.definition}`);
  const en = textOf(recentYearsLine(doc, months, 'TH', {lang: 'en'}));
  assert.equal(en, `2024: 148 condominiums · 2025: 128 condominiums · 2026 is not over: no yearly figure yet · a year that is not over is not compared with full years · ${REPORTS.definitionEn}`);
  assert.ok(!THAI.test(en));
  assert.match(recentYearsLine(doc, months, 'TH', {}), /^<p class="trend-open" data-open-year="2026">/);
  // Nothing is typed: another figure in the file is another figure on the page; a district reads its province.
  const other = {...doc, areas: {...doc.areas, TH: doc.areas.TH.map(r => (r[0] === '2025' ? ['2025', 777, 'measured'] : r)), BKK: [['2024', 63, 'measured'], ['2025', 1, 'measured'], ['2026', null, 'not_yet']]}};
  assert.match(textOf(recentYearsLine(other, months, 'TH', {lang: 'th'})), /^ปี 2567 148 แห่ง · ปี 2568 777 แห่ง · ปี 2569 ยังไม่ครบปี/);
  assert.match(textOf(recentYearsLine(other, months, 'BKK/D/1030', {lang: 'en'})), /^2024: 63 condominiums · 2025: 1 condominium · 2026 is not over/);
  // The file as it is published today (one segment, 2568 not yet): the same rule, its own definition.
  assert.equal(textOf(recentYearsLine(registrations, null, 'TH', {lang: 'th'})),
    `ปี 2566 186 แห่ง · ปี 2567 143 แห่ง · ปี 2568 ยังไม่ครบปี จึงยังไม่มีตัวเลขรายปี · ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม · ${registrations.segments[0].definition}`);
  // A file that gives the year in progress a figure: said with the month the reports run to, and that the year is not over.
  assert.match(textOf(recentYearsLine(twoSegments(['2026', 84, 'measured']), months, 'TH', {lang: 'th'})), /^ปี 2567 148 แห่ง · ปี 2568 128 แห่ง · ปี 2569 ถึง พ\.ย\. 84 แห่ง \(ยังไม่ครบปี\) · ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม/);
  assert.match(textOf(recentYearsLine(twoSegments(['2026', 84, 'measured']), months, 'TH', {lang: 'en'})), /2026 to Nov: 84 condominiums \(year not over\)/);
  // Every year full: no line.
  const whole = {...registrations, areas: {...registrations.areas, TH: registrations.areas.TH.filter(r => r[2] !== 'not_yet')}, source: {...registrations.source, retrievedAt: '2027-02-01T09:00:00+07:00'}};
  assert.equal(recentYearsLine(whole, null, 'TH', {}), '');
  assert.equal(recentYearsLine(people, months, 'TH', {}), '', 'another measure is not read');
});

test('the monthly reports in words: the reports of the year so far, then the latest 12 against the 12 before, by the month of the report', () => {
  const months = monthlyDocs(monthCount, monthUnits), definition = monthCount.segments[0].definition;
  assert.equal(textOf(monthlyLine(months, 'TH', {lang: 'th'})),
    `รายงานรายเดือน ม.ค. 2569 – พ.ย. 2569: 89 แห่ง · 31,426 ห้อง (ยังไม่ครบปี) รายงาน 12 เดือนล่าสุด (ธ.ค. 2568 – พ.ย. 2569) 103 แห่ง เทียบ 137 แห่งในรายงาน 12 เดือนก่อนหน้า · 37,829 ห้อง เทียบ 57,832 · ${definition}`);
  assert.match(definition, /นับตามเดือนของรายงาน/, 'the file says it counts by the month of the report; the page prints its words');
  const en = textOf(monthlyLine(months, 'TH', {lang: 'en'}));
  assert.equal(en, `Monthly reports, Jan 2026 – Nov 2026: 89 condominiums · 31,426 homes (year not over) The reports of the latest 12 months (Dec 2025 – Nov 2026): 103 condominiums, against 137 in the 12 months before · 37,829 homes, against 57,832 · ${monthCount.segments[0].definitionEn}`);
  assert.ok(!THAI.test(en));
  assert.match(textOf(monthlyLine(months, 'BKK/D/1030', {lang: 'th'})), /^รายงานรายเดือน ม\.ค\. 2569 – พ\.ย\. 2569: 42 แห่ง · 19,208 ห้อง \(ยังไม่ครบปี\) รายงาน 12 เดือนล่าสุด \(ธ\.ค\. 2568 – พ\.ย\. 2569\) 49 แห่ง เทียบ 48 แห่ง/, 'a district reads its province');
  // The figures are the files' own: the sums of the months, the same 12 months of the year on both sides.
  const th = monthCount.areas.TH.map(r => r[1]);
  assert.deepEqual([th.slice(24).reduce((a, b) => a + b, 0), th.slice(-12).reduce((a, b) => a + b, 0), th.slice(-24, -12).reduce((a, b) => a + b, 0)], [89, 103, 137]);
  const moved = {count: {...monthCount, areas: {...monthCount.areas, TH: monthCount.areas.TH.map(r => (r[0] === '2026-11' ? ['2026-11', r[1] + 10, 'measured'] : r))}}, units: null};
  assert.match(textOf(monthlyLine(moved, 'TH', {lang: 'th'})), /^รายงานรายเดือน ม\.ค\. 2569 – พ\.ย\. 2569: 99 แห่ง \(ยังไม่ครบปี\) รายงาน 12 เดือนล่าสุด \(ธ\.ค\. 2568 – พ\.ย\. 2569\) 113 แห่ง เทียบ 137 แห่ง/, 'counts alone: no units are said');
  // A year whose December report is in: no “year so far”, the 12 against 12 stays.
  const toDecember = {count: {...monthCount, time: {...monthCount.time, end: '2025-12'}, areas: {TH: monthCount.areas.TH.filter(r => r[0] <= '2025-12')}}, units: null};
  assert.match(textOf(monthlyLine(toDecember, 'TH', {lang: 'th'})), /^รายงาน 12 เดือนล่าสุด \(ม\.ค\. 2568 – ธ\.ค\. 2568\) /);
  // No report at the place, no file: nothing is said.
  const none = {count: {...monthCount, areas: {...monthCount.areas, MSN: monthCount.areas.TH.map(r => [r[0], 0, 'measured_zero'])}}, units: null};
  assert.equal(monthlyLine(none, 'MSN', {}), '');
  assert.equal(monthlyLine(null, 'TH', {}), '');
  assert.equal(monthlyLine(months, 'KKN', {}), '', 'a place the file does not hold');
});

test('the block: the yearly chart stops at the last full year; the plain counts and the monthly reports stand under it, each under its own definition', () => {
  const months = monthlyDocs(monthCount, monthUnits), doc = twoSegments();
  const block = registrationsBlock(doc, 'TH', {months, nameOf: nameOf('th'), lang: 'th'});
  assert.equal((block.match(/<p class="trend-open/g) || []).length, 2);
  assert.ok(block.indexOf('class="trend-open"') < block.indexOf('class="trend-open trend-months"'), 'the yearly file first, then the monthly reports');
  const [above] = textOf(block).split('ปี 2567 148 แห่ง · ปี 2568 128 แห่ง · ปี 2569 ยังไม่ครบปี');
  assert.match(above, /^ประเทศไทย · อาคารชุดจดทะเบียนใหม่: 128 แห่งในปี 2568 จาก 148 แห่งในปี 2567/, 'read inside the reports’ own segment: the pages before 2567 are another source');
  assert.deepEqual(above.match(/2569[^\d]{0,22}/g), ['2569 ยังไม่ถึงรอบข้อมูล '], 'in the table the year that is not over reads “not yet”');
  // A file with a measured open year never has that year read as a fall: its figure stands in the line only.
  const measured = registrationsBlock(twoSegments(['2026', 84, 'measured']), 'TH', {months, nameOf: nameOf('th'), lang: 'th'});
  assert.doesNotMatch(textOf(measured).split('ปี 2567 148 แห่ง')[0], /\b84\b/);
  // Without the monthly files the yearly reading and its plain counts stay; the monthly line is not there.
  const alone = registrationsBlock(doc, 'TH', {nameOf: nameOf('th'), lang: 'th'});
  assert.equal((alone.match(/<p class="trend-open/g) || []).length, 1);
  assert.match(trendSources({registrations: doc, months, population: people}, 'th'), /รายเดือน: รายงานการจดทะเบียนอาคารชุดรายเดือนของกรมที่ดิน ผ่าน CityMETER Administrative Area อ่าน 25 ธ\.ค\. 2569/);
  assert.match(trendSources({registrations: doc, months, population: people}, 'en'), /by month: the department’s monthly registration reports, via CityMETER Administrative Area, read 25 Dec 2026/);
  assert.doesNotMatch(trendSources({registrations: doc, months: null, population: people}, 'th'), /รายเดือน: รายงาน/);
});
