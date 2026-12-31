/**
 * English of the page. Two channels (js/lang.js): the static words of index.html and the titles of the controls go
 * through the shell's translator with this demo's dictionary (js/lang-en.js); the text the page builds from data is
 * written in the page's language where it is built (tests/views.test.js checks those views). Here: every static Thai
 * string has its English, the containers of built text are left alone by the translator, and the names the sources give
 * in Thai only stay Thai without being reported as missing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {registerDictionary, registerNames, keepThai, translate, SHELL_EN} from '../js/shell/i18n.js';
import CONDOMINIUM_EN from '../js/lang-en.js';
import {buildAreaIndex} from '../js/areas.js';
import {readJSON, ROOT} from './helpers.js';

const THAI = /[\u0E01-\u0E3A\u0E40-\u0E4E]/;
const norm = s => s.replace(/\s+/g, ' ').trim();
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const index = buildAreaIndex(readJSON('data/area-index.json'));
registerDictionary(SHELL_EN);
registerDictionary(CONDOMINIUM_EN);
// The names as js/lang.js#registerDataNames registers them from the area index.
const pairs = [], thai = [];
for (const p of index.provinces) if (p.nameEn) pairs.push([p.name, p.nameEn], [`จังหวัด${p.name}`, p.nameEn]);
for (const a of index.areas) {
  const word = `${a.province === 'BKK' ? 'เขต' : 'อำเภอ'}${a.name}`;
  if (a.nameEn) pairs.push([a.name, a.nameEn], [word, a.nameEn]); else thai.push(a.name, word);
}
registerNames(pairs);
keepThai(thai);

/** The Thai strings of index.html as the translator meets them: text nodes and the attributes it reads. */
function staticStrings() {
  const out = new Set();
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  for (const m of body.matchAll(/>([^<]+)</g)) { const s = norm(m[1]); if (THAI.test(s)) out.add(s); }
  for (const m of body.matchAll(/\b(aria-label|title|placeholder|alt|content|aria-description|data-tooltip)="([^"]*)"/g)) { const s = norm(m[2]); if (THAI.test(s)) out.add(s); }
  return [...out];
}
function navigationTitles() {
  const nav = readFileSync(join(ROOT, 'js/navigation.js'), 'utf8');
  const start = nav.indexOf('const TITLES = {');
  return [...nav.slice(start, nav.indexOf('};', start)).matchAll(/: '([^']+)'/g)].map(m => norm(m[1])).filter(s => THAI.test(s));
}

test('every static Thai string of index.html has its English, with no Thai left in it', () => {
  const strings = staticStrings();
  assert.ok(strings.length >= 60, `${strings.length} static Thai strings`);
  const missing = [], half = [];
  for (const s of strings) {
    const en = translate(s);
    if (en == null) missing.push(s); else if (THAI.test(en)) half.push(`${s} → ${en}`);
  }
  assert.deepEqual(missing.slice(0, 8), [], `${missing.length} strings without English`);
  assert.deepEqual(half.slice(0, 8), [], `${half.length} strings half translated`);
});

test('every title of a control (js/navigation.js) has its English', () => {
  const titles = navigationTitles();
  assert.ok(titles.length >= 8, `${titles.length} titles`);
  const missing = titles.filter(s => { const en = translate(s); return en == null || THAI.test(en); });
  assert.deepEqual(missing, []);
});

test('the dictionary holds the page’s own promises in English: what the page answers, what a mark is, what a price is and is not', () => {
  const e = CONDOMINIUM_EN.exact;
  assert.equal(e['Condominium'], undefined, 'the product name is not translated');
  const description = translate(html.match(/<meta name="description" content="([^"]*)"/)[1]);
  assert.match(description, /^Where are condominium appraisal prices high or low, and where does a low median hide an expensive group\?/);
  assert.match(description, /Treasury Department’s appraisal price list .* prices floor by floor on one price scale for the country/);
  const values = Object.values(e).join(' · ');
  assert.match(values, /an open ring = the list’s address only, the building not known yet/);
  assert.match(values, /A solid mark = the building is known; the panel says whether at least two kinds of evidence agree on it or it is the probable one/);
  assert.match(values, /stands for the price level of the homes, not for what the residents earn, and it is not a market price/, 'the proxy is named');
  assert.match(values, /a sentence marked “Inference” is a conclusion this page computes itself/);
  assert.match(values, /an appraisal price is an official price, not a market price/);
  assert.doesNotMatch(values, /Thailand has|verified position|field-verified|market price of|willingness|spending readiness|income level|purchasing power of residents/i);
  assert.deepEqual(CONDOMINIUM_EN.patterns, [], 'no pattern: built text is written in the page’s language where it is built');
  for (const [th, en] of Object.entries(e)) { assert.ok(THAI.test(th), `key “${th.slice(0, 30)}” is Thai`); assert.ok(!THAI.test(en), `“${th.slice(0, 30)}” → English without Thai`); }
});

test('the containers of built text are left to the page; record names stay Thai without being reported missing', () => {
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  const list = JSON.parse(app.match(/const BUILT_TEXT = (\[[^\]]*\]);/)[1].replace(/'/g, '"'));
  assert.deepEqual(list, ['panel-view', 'map-aha', 'filter-chips', 'legend-areas', 'legend-marks', 'measure-switch', 'chart', 'chart-scope', 'result-rows', 'page-label', 'results-title', 'map-status', 'announcement']);
  for (const id of list) assert.match(html, new RegExp(`id="${id}"`), `index.html has #${id}`);
  assert.match(app, /setAttribute\('data-i18n-skip', ''\)/);
  assert.match(app, /if \(mode === 'record' && record\) keepRecordName\(record\.name\);/, 'the tab title of a record keeps its Thai name');
  // a name kept Thai translates to itself (alone or as the page part of a title), never to null
  const name = readJSON('data/records.json').cols.name[0];
  assert.ok(THAI.test(name));
  keepThai([name]);
  assert.equal(translate(name), name.replace(/\s+/g, ' ').trim());
});

test('provinces and districts read in English from the area index; the one district without an English name stays Thai', () => {
  assert.deepEqual(index.areas.filter(a => !a.nameEn).map(a => a.id), ['4029']);
  assert.equal(translate('กรุงเทพมหานคร'), 'Bangkok');
  assert.equal(translate('เขตจตุจักร'), 'Chatuchak');
  assert.equal(translate('อำเภอบางละมุง'), 'Bang Lamung');
  assert.equal(translate('ประเทศไทย'), 'Thailand');
});

test('the page declares both languages and says in the help that the English is a draft', () => {
  assert.match(html, /<meta name="citymeter:languages" content="th en">/);
  assert.match(html, /<html lang="th"/);
  const lang = readFileSync(join(ROOT, 'js/lang.js'), 'utf8');
  assert.match(lang, /English is a draft translation from the Thai/);
});
