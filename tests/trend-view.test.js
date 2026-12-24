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
  trendBlock, registrationsBlock, populationBlock, trendSources, registrationsAllZero} from '../js/trend-view.js';
import {TREND_SCHEMA, direction} from '../js/shell/trend.js';
import {trendSection, renderOverview, provinceName} from '../js/panel.js';
import {buildOverview} from '../js/profile-model.js';
import {summarizeInsight} from '../js/area-insight.js';
import {filterUnits, provinces} from '../js/model.js';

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
    const html = renderOverview({insight: summarizeInsight(units, {provinces: provinces(), nameOf: name}), overview: buildOverview(units, {data, nameOf: name, records, points}),
      ctx: {meta: data.meta, index, lang, trend}});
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
