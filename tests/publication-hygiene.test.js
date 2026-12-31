/**
 * Publication hygiene: the research sheet and the appraisal export stay internal. No sheet, document, deck or Drive file
 * id may stand in the tree, in a link or bare, and no spreadsheet file either; a source is named by its title, tab, read
 * date and SHA-256 (data/condos.json `meta.master`, `meta.appraisal`). The repository's own files (the shared shell
 * apart, which is the family's) name no production API address, no input path and none of the words kept for internal
 * work. The data files carry the published columns only: no contact data, no address, no note, no internal analysis.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['.git', 'node_modules', 'evidence', 'dist', '.handoff-stage', '.cache']);
const LINK = /(?:docs\.google\.com\/(?:spreadsheets|document|presentation)\/d\/|drive\.google\.com\/(?:file\/d\/|drive\/folders\/|open\?id=))[A-Za-z0-9_-]{20,}/;
const bareId = text => [...text.matchAll(/['"`](1[A-Za-z0-9_-]{32,43})['"`]/g)].some(m => /[A-Z]/.test(m[1]) && /[a-z]/.test(m[1]));
// Built from pieces so this file does not hold the words it looks for.
const WORDS = ['lando' + 'meter\\.com/api', 'city' + 'meter-pages-deploy', 'sso-city' + 'meter', 'yo' + 'lk', 'v3_city' + 'meter', 'cache_' + 'data_', 'city' + 'meter_condo',
  '/ho' + 'me/', '/mn' + 't/'];
const INTERNAL = new RegExp([...WORDS, 'mon' + 'tri(?!-th)', 'มน' + 'ตรี'].join('|'), 'i');
// A source's own words (a condominium's name) may hold a name that is also a person's: the rows are checked for the other words only.
const INTERNAL_IN_ROWS = new RegExp(WORDS.join('|'), 'i');
const TEXT = /\.(js|mjs|json|geojson|md|html|css|py|txt|webmanifest)$/;
const read = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out); else out.push(p);
  }
  return out;
}

test('no sheet, document or Drive file id and no spreadsheet or export file in the tree', () => {
  for (const p of files(ROOT)) {
    const rel = relative(ROOT, p);
    assert.ok(!/\.(xlsx|xls|ods|csv|tsv)$/i.test(rel), `${rel}: no spreadsheet or export file`);
    assert.ok(!/Landometer-Design-System|Location-Intelligence-Profile/.test(rel), `${rel}: the LDS library is not distributed`);
    if (!TEXT.test(rel) || statSync(p).size > 20e6) continue;
    const text = readFileSync(p, 'utf8');
    assert.ok(!LINK.test(text), `${rel}: a link with a Google file id`);
    assert.ok(!bareId(text), `${rel}: a bare Google file id`);
    assert.ok(!/(gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(text), `${rel}: no credential-like string`);
  }
});

test('the patterns catch an id and pass a placeholder or a hash', () => {
  assert.ok(LINK.test(`https://docs.google.com/spreadsheets/d/1${'aB_'.repeat(14)}/edit`));
  assert.ok(!LINK.test('https://drive.google.com/file/d/private/view'));
  assert.ok(bareId(`'1${'aB_'.repeat(14)}x'`));
  assert.ok(!bareId(`'${'0f'.repeat(32)}'`));
  assert.ok(INTERNAL.test('see lando' + 'meter.com/api/v2'));
  assert.ok(INTERNAL.test('read from /ho' + 'me/someone/export'));
  assert.ok(!INTERNAL.test('https://github.com/montri-th/condominium'));
});

test('the repository’s own files name no production API address, no input path and no internal word', () => {
  for (const p of files(ROOT)) {
    const rel = relative(ROOT, p).split('\\').join('/');
    if (rel.startsWith('js/shell/') || rel === 'tests/shell.test.js' || rel.startsWith('assets/lds/') || rel.startsWith('js/vendor/')) continue;   // the family's shared bytes
    if (!TEXT.test(rel) || statSync(p).size > 20e6) continue;
    const hit = readFileSync(p, 'utf8').match(rel === 'data/records.json' ? INTERNAL_IN_ROWS : INTERNAL);
    assert.ok(!hit, `${rel}: ${hit?.[0]}`);
  }
});

test('the data names its sources without a link', () => {
  const {meta} = read('data/condos.json');
  assert.equal(meta.master.url, undefined);
  for (const k of ['title', 'tabs', 'exportSha256', 'exportedOn', 'rows']) assert.ok(meta.master[k], k);
  for (const k of ['what', 'whatTh', 'readOn', 'sha256', 'rows', 'ids']) assert.ok(meta.appraisal[k], k);
  assert.equal(meta.appraisal.url, undefined);
});

test('the data files carry the published columns only', () => {
  const records = read('data/records.json'), points = read('data/record-points.json'), condos = read('data/condos.json');
  // One row per appraisal record id: its name, status, area, use, building and floor counts, dates, prices, the other
  // area statement and the code of its point. Nothing else.
  // Since 0.2.0 also: the number of priced floors and the top floor (pf, tf), the units of the land register where the
  // join is sure (un, with the list of “at least”), and the link to a building of the base map (lk: numbers only). Since
  // 0.3.0 what backs that building (lv: 1 the evidence agrees, 2 it was taken back). Since 0.3.1 also the outlines of
  // buildings no map holds yet (plans) and the label the list gives each linked building (named).
  assert.deepEqual(Object.keys(records).sort(), ['cols', 'dates', 'districts', 'meta', 'named', 'otherAreas', 'plans', 'provinces', 'subdistricts', 'unitsAtLeast', 'uses']);
  assert.deepEqual(Object.keys(records.cols), ['id', 'name', 'c', 'p', 'd', 's', 'u', 'g', 'b', 'f', 'an', 'ef', 'res', 'com', 'park', 'old', 'oa', 'pt', 'pf', 'tf', 'un', 'lk', 'lv']);
  assert.deepEqual(Object.keys(points).sort(), ['meta', 'x', 'y']);
  assert.deepEqual(Object.keys(condos).sort(), ['areas', 'country', 'districts', 'meta', 'provinces']);
  // The reference point of a record stands in a file of its own, loaded when the map needs it; the records file holds
  // only the interior points of the buildings a record is linked to, as numbers.
  assert.doesNotMatch(JSON.stringify(Object.keys(records.cols)), /lat|lon|lng|coord/i);
  for (const lk of records.cols.lk) if (lk) assert.ok(lk.every((v, i) => Number.isFinite(v) || i === 1 && v === null));
  assert.ok(records.cols.lv.every(v => v === null || v === 1 || v === 2));
  // The floor files: the words of the appraisal list only (building names, floor names, the classes of this page).
  const floorWords = [];
  const walk = v => { if (typeof v === 'string') floorWords.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  const shards = readdirSync(join(ROOT, 'data/floors')).filter(f => f.endsWith('.json'));
  assert.equal(shards.length, 64);
  for (const f of shards) { const shard = read(`data/floors/${f}`); assert.deepEqual(Object.keys(shard), ['meta', 'classes', 'records']); walk(shard.records); walk(shard.classes); }
  assert.ok(floorWords.length > 30000, `${floorWords.length} words in the floor files`);
  // The words of the rows: no telephone number, no e-mail address, no web address, no line of an address.
  const words = [...records.cols.name, ...records.uses, ...records.subdistricts.name, ...records.otherAreas, ...floorWords];
  const phone = /(?:^|[^\d])0\d{1,2}[-\s]?\d{3}[-\s]?\d{3,4}(?!\d)/, mail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, web = /https?:|www\./i;
  // A condominium's name may carry its soi or its building number (“… ซอย 10”, “อาคารเลขที่ 3”): that is the name the
  // list writes. A line of an address is something else: a postcode, a house number with its road and subdistrict, a
  // telephone label.
  const address = /(\d{5}|บ้านเลขที่|หมู่ที่\s*\d|ถนน.+(แขวง|ตำบล)|โทร\.?\s*\d|โทรศัพท์|@line|line\s*id)/i;
  for (const w of words) {
    const s = String(w ?? '');
    assert.ok(!phone.test(s), `telephone-like: ${s.slice(0, 30)}`);
    assert.ok(!mail.test(s), `e-mail-like: ${s.slice(0, 30)}`);
    assert.ok(!web.test(s), `address of a page: ${s.slice(0, 30)}`);
    assert.ok(!address.test(s), `address-like: ${s.slice(0, 30)}`);
  }
  // What the builder leaves out is said in the data file.
  assert.ok(condos.meta.notPublished.length >= 8);
  assert.match(condos.meta.notPublished.join(' · '), /internal analysis/);
});

test('nothing withheld, nothing added: the tree holds exactly the ids of the appraisal export', () => {
  const records = read('data/records.json'), condos = read('data/condos.json');
  const ids = records.cols.id;
  assert.equal(ids.length, condos.meta.appraisal.ids);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  // The ids as the builder hashed them (in the file's order, one per line): the points file names the same list.
  assert.equal(createHash('sha256').update(ids.join('\n')).digest('hex'), records.meta.idsSha256);
  assert.equal(read('data/record-points.json').meta.idsSha256, records.meta.idsSha256);
});

test('source links in the pages are https and never a private workspace', () => {
  for (const f of ['index.html', 'README.md', 'DATA_METHOD.md', 'PRODUCT_STATEMENT.md', 'AGENTS.md', 'llms.txt', 'handoff/README.md', 'handoff/VERIFICATION.md']) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    for (const [url] of text.matchAll(/\bhttps?:\/\/[^\s"'<>)]+/g)) {
      assert.ok(url.startsWith('https://') || /^http:\/\/(127\.0\.0\.1|localhost|www\.w3\.org)/.test(url), `${f}: ${url}`);
      assert.ok(!/google\.com\/(spreadsheets|document|drive)|chatgpt\.com|chat\.openai\.com|claude\.ai/.test(url), `${f}: ${url}`);
    }
  }
});
