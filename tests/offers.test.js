/**
 * The listings of a condominium on its page (js/offers.js): one line and one way out for each offer, from the small files of CityMETER ·
 * Condo for Sale and CityMETER · Condo for Rent; nothing where the site holds no file or the condominium no listing. What a listing
 * asks is said as that, never as the appraisal this page is about.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load, textOf} from './helpers.js';
import {OFFERS, decodeOffer, loadOffers, offersOf} from '../js/offers.js';
import {renderRecord} from '../js/panel.js';
import {buildRecordProfile} from '../js/profile-model.js';

const ID = '80e53779-3dc6-406e-8fb2-fd847dbe555f';
const file = (offer, rows) => ({meta: {dataset: `CityMETER Condo for ${offer === 'sale' ? 'Sale' : 'Rent'}`, part: 'pair', offer, readOn: '2026-12-30'}, id: rows.map(r => r[0]), n: rows.map(r => r[1]), ask: rows.map(r => r[2]), sqm: rows.map(r => r[3])});
const SALE = file('sale', [[ID, 9, 4690000, 142334], ['x', 1, 900000, 30000]]), RENT = file('rent', [[ID, 18, 15500, 529]]);

test('a file is read by its offer; another shape is no file', () => {
  const sale = decodeOffer(SALE), rent = decodeOffer(RENT);
  assert.deepEqual([sale.path, sale.byId.get(ID)], ['../condosale/', {n: 9, ask: 4690000, sqm: 142334}]);
  assert.deepEqual(offersOf([sale, rent], ID).map(o => [o.offer, o.n, o.ask]), [['sale', 9, 4690000], ['rent', 18, 15500]]);
  assert.deepEqual(offersOf([sale, rent], 'x').map(o => o.offer), ['sale']);
  assert.deepEqual([offersOf([sale], 'nowhere'), offersOf(undefined, ID)], [[], []]);
  for (const bad of [null, {}, {...SALE, n: [1]}, {...SALE, meta: {offer: 'lease'}}]) assert.equal(decodeOffer(bad), null);
  assert.deepEqual(OFFERS.map(o => o.path), ['../condosale/', '../condorent/'], 'beside this page on both sites, by a relative address');
});

test('both files are asked for once, beside this page; a site without one of them shows the other', async () => {
  const asked = [], fetcher = async url => { asked.push(url); return url.includes('/condosale/') ? {ok: true, json: async () => SALE} : {ok: false, status: 404}; };
  const files = await loadOffers({fetcher, base: 'https://example.org/condominium/?e=record:x'});
  assert.deepEqual(files.map(f => f.offer), ['sale']);
  assert.deepEqual(asked, ['https://example.org/condosale/data/pair.json', 'https://example.org/condorent/data/pair.json']);
  await loadOffers({fetcher, base: 'https://example.org/condominium/'});
  assert.equal(asked.length, 2, 'once for the page');
});

test('the record says what the listings ask, how many, when they were read and that it is no appraisal, and leads to them', () => {
  const {data, records, points, index} = load(), r = records.byId?.get(ID) || records.records.find(x => x.id === ID), files = [decodeOffer(SALE), decodeOffer(RENT)];
  const view = (lang, offers) => renderRecord(buildRecordProfile(r, {data, records, atPoint: [], pointsLoaded: Boolean(points)}), {meta: data.meta, scale: data.scale, paint: v => ({fill: data.scale.fillOf(v), ink: '#111', plate: false}), index, lang, recordsLoaded: true, floors: null, building: null, offers});
  const th = view('th', offersOf(files, ID)), en = view('en', offersOf(files, ID)), t = textOf(th);
  for (const x of ['คอนโดนี้มีประกาศ ขาย 9 · เช่า 18', 'ขอขายค่ากลาง 142,334 บาท/ตร.ม. · ทั้งห้อง 4.69 ล้านบาท', 'ขอค่าเช่าค่ากลาง 15,500 บาท/เดือน', 'ราคาที่ขอในประกาศ ไม่ใช่ราคาประเมินและไม่ใช่ราคาที่ตกลงกันจริง · CityMETER Condo for Sale · CityMETER Condo for Rent · อ่าน 30 ธ.ค. 2569']) assert.ok(t.includes(x), `${x}: ${t.slice(0, 900)}`);
  for (const x of ['9 for sale · 18 for rent', 'Sale listings ask a median of 142,334 baht/sq m · 4.69 million baht for the whole room', 'See 18 rent listings', 'What listings ask: no appraisal, and no price agreed']) assert.ok(textOf(en).includes(x), x);
  assert.deepEqual([...th.matchAll(/href="(\.\.\/condo(?:sale|rent)\/[^"]+)"/g)].map(m => m[1]), [`../condosale/?e=record:${ID}`, `../condorent/?e=record:${ID}`]);
  assert.match(en, new RegExp(`\\.\\./condorent/\\?e=record:${ID}&amp;lang=en"`));
  assert.doesNotMatch(view('th', []), /offers-section/, 'no listing, no section');
  const one = offersOf([decodeOffer(file('sale', [[ID, 1, 900000, 30000]]))], ID);
  assert.ok(textOf(view('th', one)).includes('ขอขาย 30,000 บาท/ตร.ม. · ทั้งห้อง 900,000 บาท'), 'one listing is no median');
});

test('the module is on the page with the release’s tag', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), tag = /js\/app\.js\?v=([^"]+)"/.exec(html)[1];
  assert.ok(html.includes(`"./js/offers.js": "./js/offers.js?v=${tag}"`));
});
