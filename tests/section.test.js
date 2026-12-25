/**
 * The section drawing (js/section.js): a building's appraisal prices floor by floor, the top floor first, as the list
 * writes them. One slab per level; the price on every priced slab; a floor the list names without a price keeps its word
 * and a floor it does not name reads “ไม่มีในบัญชี”, never 0; three or more alike fold into one slab; a unit of two floors
 * spans both; 12A stands where a 13 would; basements stand under the ground line. The model in the browser gives the same
 * figures as the builder writes into data/records.json, for every record.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load, readJSON, textOf} from './helpers.js';
import {shardOf, readClass, sectionsOf, buildSection, otherRounds, otherText, hasPrice, floorCode, floorText, floorsText, fitLine, FIT, FOLD_FROM,
  classText, readingOf, sectionHTML, keysOf, sectionTable, unreadHTML, sectionFacts, buildingText, setText} from '../js/section.js';

const CHECK = 'e10b0ef7-2e88-4f75-be5b-6d750a688c3e';
const paint = v => ({fill: load().data.scale.fillOf(v), ink: '#182327', plate: false});
/** A building as the floor files write it: prices on 6–15 (no 13, a 12A), a shop on 1, a common floor 2, parking in B1, a unit on floors 14–15. */
const SHARD = {classes: ['room', 'room+balcony', 'shop', 'parking', 'common', 'room*2', 'room@sea'], records: {x: [
  ['2024-01-01', [['A', [[15, 0, 52000], [14, 0, 51000, 6, 56000], [12.5, 0, 50000], [12, 0, 49500], [11, 0, 49000], [10, 0, 48500], [9, 0, 48000], [8, 0, 47500], [7, 0, 47000], [6, 0, 46500], [1, 2, 90000], [-1, 3, 20000]],
    [[4, 2, 2]], [[5, 60000, 14, 15]], [['ชั้นพิเศษ', 0, 45000]], {0.5: 'G'}], ['B', [], [[4, 1, 4]]]]],
  ['2020-01-01', [['A', [[1, 2, 80000]]]]]]}};

test('the file: a record’s shard, its sets with the latest first, its classes in words', () => {
  assert.equal(shardOf('e10b0ef7-2e88'), '21');
  assert.equal(shardOf('00aa'), '00');
  assert.equal(shardOf('ffaa'), '3f');
  assert.deepEqual(readClass('room+balcony*2@sea'), {word: 'room+balcony*2@sea', kinds: ['room', 'balcony'], main: 'room', storeys: 2, view: 'sea', room: true});
  assert.equal(readClass('shop').room, false);
  assert.equal(readClass('penthouse').room, true);
  const sets = sectionsOf(SHARD, 'x');
  assert.deepEqual(sets.map(s => [s.effective, s.buildings.length]), [['2024-01-01', 2], ['2020-01-01', 1]]);
  assert.equal(sectionsOf(SHARD, 'y'), null, 'a record the file does not hold');
  assert.equal(sectionsOf(null, 'x'), null);
  const [a, b] = sets[0].buildings;
  assert.deepEqual(a.levels[1], {level: 14, cells: [{cls: readClass('room'), price: 51000}, {cls: readClass('room@sea'), price: 56000}]});
  assert.deepEqual(a.units, [{cls: readClass('room*2'), price: 60000, low: 14, high: 15}]);
  assert.deepEqual(a.unread, [{label: 'ชั้นพิเศษ', cls: readClass('room'), price: 45000}]);
  assert.deepEqual([hasPrice(a), hasPrice(b)], [true, false], 'a building the list names without any price draws no price');
});

test('a floor in words: 12A, the ground floor, basements, the roof; the list’s own name when it has one', () => {
  assert.deepEqual([12, 12.5, 0.5, 1.5, -1, -2, 3.5].map(v => floorCode(v)), ['12', '12A', 'G', 'M', 'B1', 'B2', '3½']);
  assert.equal(floorCode(900), '');
  assert.equal(floorCode(5, {5: 'P5'}), 'P5');
  assert.deepEqual([floorText(12.5), floorText(0.5), floorText(-1), floorText(900), floorText(1.5), floorText(3.5)], ['ชั้น 12A', 'ชั้นล่าง', 'ชั้นใต้ดิน 1', 'ดาดฟ้า', 'ชั้นลอย', 'ชั้นลอยเหนือชั้น 3']);
  assert.deepEqual([floorText(12.5, {}, 'en'), floorText(0.5, {}, 'en'), floorText(-1, {}, 'en'), floorText(900, {}, 'en')], ['floor 12A', 'the ground floor', 'basement 1', 'the roof']);
  assert.equal(floorText(5, {5: 'P5'}), 'ชั้น P5');
  assert.deepEqual([floorsText(2, 6, {}, 'th'), floorsText(2, 6, {}, 'en'), floorsText(7, 7, {}, 'th'), floorsText(-2, -1, {}, 'th')], ['ชั้น 2–6', 'floors 2–6', 'ชั้น 7', 'ชั้นใต้ดิน 2 – ชั้นใต้ดิน 1']);
  assert.deepEqual([buildingText('A'), buildingText('A', 'en'), buildingText('อาคาร 1'), buildingText('Tower B', 'en'), buildingText('')], ['อาคาร A', 'Building A', 'อาคาร 1', 'Tower B', '']);
  assert.deepEqual([setText('2020-01-01'), setText('2020-01-01', 'en'), setText('')], ['มีผล ปี 2563', 'Effective 2020', 'ไม่ระบุวันที่มีผล']);
});

test('the model: one row per level from the top down, folds, the unit of two floors, no 13 after 12A, basements under the ground', () => {
  const s = buildSection(sectionsOf(SHARD, 'x')[0].buildings[0]);
  const rows = s.rows.map(r => (r.type === 'fold' ? `fold ${r.from}–${r.to} ${r.missing ? 'missing' : r.plain.word}` : `${r.level}#${r.slot} ${r.cells.map(c => c.price).join('+') || (r.missing ? 'missing' : r.plain.word)}`));
  assert.deepEqual(rows, ['15#15 52000', '14#14 51000+56000', '12.5#13 50000', '12#12 49500', '11#11 49000', '10#10 48500', '9#9 48000', '8#8 47500', '7#7 47000', '6#6 46500',
    'fold 3–5 missing', '2#2 common', '1#1 90000', '-1#0 20000']);
  assert.ok(!s.rows.some(r => r.level === 13), 'after 12A no floor 13 is called missing');
  assert.equal(FOLD_FROM, 3);
  assert.deepEqual([s.slots, s.top, s.basements, s.ground, s.lanes], [15, 15, 1, 13, 1], 'the ground line stands above the first basement row');
  // The unit of floors 14–15 spans the rows of both, in a lane of its own to the right.
  assert.deepEqual(s.units.map(u => [u.key, u.low, u.high, u.lane, u.first, u.last, u.wide]), [['u:0', 14, 15, 0, 0, 1, true]]);
  // The figures: residential prices only (the shop at 90,000 is another class), the unit of two floors among them.
  assert.deepEqual([s.facts.high, s.facts.low, s.facts.priced], [{level: 14, high: 15, price: 60000}, {level: 6, high: 6, price: 46500}, 10]);
  assert.deepEqual(s.floorSlots().map(f => f.slot), [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], 'the floors above the ground, for the building on the map');
  assert.deepEqual(s.floorSlots()[1].units.map(u => u.key), ['u:0']);
  assert.deepEqual(keysOf(s), ['15:0', 'u:0', '14:0', '14:1', '12.5:0', '12:0', '11:0', '10:0', '9:0', '8:0', '7:0', '6:0', '5:-', '2:-', '1:0', '-1:0'], 'reading order: top down, left to right');
  // A building the list names with common floors only still draws its floors, without a price and without facts.
  const b = buildSection(sectionsOf(SHARD, 'x')[0].buildings[1]);
  assert.deepEqual([b.rows.length, b.rows[0].type, b.rows[0].plain.word, b.facts.high, b.facts.priced], [1, 'fold', 'common', null, 0]);
});

test('the difference per floor is stated only when a line over eight priced floors or more fits', () => {
  assert.deepEqual(FIT, {floors: 8, r2: 0.9});
  const s = buildSection(sectionsOf(SHARD, 'x')[0].buildings[0]);
  assert.ok(s.facts.line && s.facts.line.floors === 10 && s.facts.line.r2 > 0.9);
  const facts = sectionFacts(s, {unit: 'บาท/ตร.ม.', lang: 'th'});
  assert.deepEqual([facts.high, facts.low, facts.same], [{price: 60000, at: 'ชั้น 14–15'}, {price: 46500, at: 'ชั้น 6'}, false]);
  assert.equal(facts.perFloor.text, `ชั้นสูงขึ้น 1 ชั้น แพงขึ้นราว ${(Math.round(s.facts.line.perFloor / 10) * 10).toLocaleString('th-TH')} บาท/ตร.ม.`);
  assert.equal(facts.perFloor.basis, 'คำนวณจากบัญชี 10 ชั้น', 'said to be computed from the list');
  assert.equal(sectionFacts(s, {unit: 'baht/sq m', lang: 'en'}).perFloor.basis, 'computed from 10 floors of the list');
  const few = buildSection({name: '', levels: [5, 4, 3, 2].map(v => ({level: v, cells: [{cls: readClass('room'), price: 30000 + v * 500}]})), plain: [], units: [], unread: [], names: {}});
  assert.equal(few.facts.line, null, 'four floors: no line');
  assert.equal(sectionFacts(few, {}).perFloor, null);
  const flat = buildSection({name: '', levels: [9, 8, 7, 6, 5, 4, 3, 2, 1].map(v => ({level: v, cells: [{cls: readClass('room'), price: 30000}]})), plain: [], units: [], unread: [], names: {}});
  assert.equal(flat.facts.line, null, 'one price on every floor: nothing rises');
  assert.equal(sectionFacts(flat, {}).same, true);
  const noisy = buildSection({name: '', levels: [9, 8, 7, 6, 5, 4, 3, 2, 1].map((v, i) => ({level: v, cells: [{cls: readClass('room'), price: 30000 + (i % 2 ? 9000 : 0) + v * 100}]})), plain: [], units: [], unread: [], names: {}});
  assert.equal(noisy.facts.line, null, 'a line that does not fit is not stated');
  assert.equal(fitLine([[1, 5]]), null);
  assert.deepEqual(fitLine([[1, 10], [2, 20], [3, 30]]), {perFloor: 10, r2: 1, floors: 3});
  assert.equal(sectionFacts(buildSection(sectionsOf(SHARD, 'x')[0].buildings[1]), {}), null, 'no residential price: no sentence');
});

test('the drawing: the price on every priced slab in the colour of the national scale, words on the others, never 0', () => {
  const {data} = load(), words = data.meta.section;
  const s = buildSection(sectionsOf(SHARD, 'x')[0].buildings[0]);
  const html = sectionHTML(s, {words, paint, unit: 'บาท/ตร.ม.', effective: '2024-01-01', lang: 'th', selected: '12.5:0'});
  assert.equal((html.match(/role="option"/g) || []).length, keysOf(s).length, 'one slab per key');
  assert.match(html, /role="listbox" tabindex="0"/, 'one tab stop; the arrow keys move inside');
  for (const price of [52000, 51000, 56000, 50000, 46500, 90000, 20000, 60000]) {
    assert.match(html, new RegExp(`background:${data.scale.fillOf(price)};[^>]*>(?:<span class="slab-word">[^<]*</span>)?<b class="data-number">${price.toLocaleString('th-TH')}</b>`), `${price} is written on its slab in its colour`);
  }
  assert.match(html, /id="slab-12\.5-0" data-slab="12\.5:0" aria-selected="true" aria-label="ชั้น 12A · ห้องชุดพักอาศัย · 50,000 บาท\/ตร\.ม\."/);
  assert.match(html, /class="slab is-plain is-missing is-fold"[^>]*aria-label="ชั้น 3–5 · ไม่มีในบัญชี · ไม่มีราคา"[^>]*><span class="slab-word">ไม่มีในบัญชี · 3 ชั้น<\/span>/);
  assert.match(html, /aria-label="ชั้น 14–15 · ห้องชุดพักอาศัย แบบ 2 ชั้น · 60,000 บาท\/ตร\.ม\."[^>]*style="grid-row:1 \/ 3;/, 'the unit of two floors spans both rows');
  assert.match(html, /class="section-ground"[^>]*style="grid-row:14"><i>ระดับพื้นดิน<\/i>/);
  assert.doesNotMatch(textOf(html), /(^| )0( |$)/, 'no floor reads 0');
  assert.doesNotMatch(html, /opacity/, 'a data colour is never thinned');
  const marks = [...html.matchAll(/class="slab-mark data-number[^"]*"[^>]*>([^<]*)</g)].map(m => m[1]);
  assert.deepEqual(marks, ['15', '14', '12A', '12', '11', '10', '9', '8', '7', '6', '3–5', '2', '1', 'B1']);
  // What a slab says when it is read; in English too.
  assert.deepEqual(readingOf(s, '14:1', {words, unit: 'บาท/ตร.ม.', effective: '2024-01-01', lang: 'th'}), {floor: 'ชั้น 14', what: 'ห้องชุดพักอาศัย วิวทะเล', price: '56,000 บาท/ตร.ม.', date: 'มีผล 1 ม.ค. 2567', levels: [14]});
  assert.deepEqual(readingOf(s, 'u:0', {words, unit: 'baht/sq m', effective: '2024-01-01', lang: 'en'}), {floor: 'floors 14–15', what: 'Residential unit on 2 floors', price: '60,000 baht/sq m', date: 'effective 1 Jan 2024', levels: [14, 15]});
  assert.deepEqual(readingOf(s, '5:-', {words, lang: 'en'}), {floor: 'floors 3–5', what: 'not in the list', price: 'no price', date: '', levels: [5, 4, 3]});
  assert.equal(readingOf(s, '77:0', {words}), null);
  assert.equal(classText(readClass('room+balcony'), words, 'th'), 'ห้องชุดพักอาศัย รวมระเบียง');
  assert.equal(classText(readClass('room'), words, 'th', true), '', 'a plain residential unit needs no word on its slab');
  // The table holds every floor the list names, in the drawing's order; the unread names stand under it as written.
  const table = textOf(sectionTable(s, {words, unit: 'บาท/ตร.ม.', lang: 'th'}));
  assert.match(table, /^ชั้น ประเภท บาท\/ตร\.ม\. ชั้น 15 ห้องชุดพักอาศัย 52,000 ชั้น 14–15 ห้องชุดพักอาศัย แบบ 2 ชั้น 60,000 ชั้น 14 ห้องชุดพักอาศัย 51,000 ชั้น 14 ห้องชุดพักอาศัย วิวทะเล 56,000 ชั้น 12A/);
  assert.match(table, /ชั้น 3–5 ไม่มีในบัญชี — ชั้น 2 .* — ชั้น 1 .* 90,000 ชั้นใต้ดิน 1 .* 20,000$/);
  const unread = textOf(unreadHTML(s, {words, unit: 'บาท/ตร.ม.', lang: 'th'}));
  assert.match(unread, /^ชั้นที่ระบุไม่ได้: ชื่อชั้นในบัญชีอ่านเป็นลำดับชั้นไม่ได้ จึงไม่อยู่ในภาพ/);
  assert.match(unread, /ชั้นพิเศษ .*45,000/);
  assert.equal(unreadHTML(buildSection(sectionsOf(SHARD, 'x')[1].buildings[0]), {words}), '');
});

test('the check record: 185 ราชดำริ, floors 7–33 at 257,900–319,100, an office on floor 1, parking in the basement', () => {
  const {data, records} = load(), r = records.byId.get(CHECK);
  const sets = sectionsOf(readJSON(`data/floors/${shardOf(CHECK)}.json`), CHECK);
  assert.deepEqual(sets.map(s => s.effective), ['2020-01-01', '2019-01-01'], 'the latest round first');
  const s = buildSection(sets[0].buildings[0]);
  assert.deepEqual([s.slots, s.top, s.basements, s.rows.length], [33, 33, 1, 30]);
  assert.deepEqual([s.facts.high, s.facts.low, s.facts.priced], [{level: 33, high: 33, price: 319100}, {level: 7, high: 7, price: 257900}, 27]);
  assert.deepEqual([r.res.max, r.res.min, r.pricedFloors, r.topFloor], [319100, 257900, 27, 33], 'the same figures as the record’s row');
  assert.deepEqual(s.rows.slice(-3).map(x => (x.type === 'fold' ? ['fold', x.from, x.to, x.missing] : [x.level, x.cells[0].cls.main, x.cells[0].price])), [['fold', 2, 6, true], [1, 'office', 309000], [-1, 'parking', 88380]]);
  assert.deepEqual(sectionFacts(s, {unit: 'บาท/ตร.ม.', lang: 'th'}).perFloor, {step: 2300, text: 'ชั้นสูงขึ้น 1 ชั้น แพงขึ้นราว 2,300 บาท/ตร.ม.', basis: 'คำนวณจากบัญชี 27 ชั้น'});
  assert.deepEqual(readingOf(s, '1:0', {words: data.meta.section, unit: 'baht/sq m', effective: sets[0].effective, lang: 'en'}), {floor: 'floor 1', what: 'Office unit', price: '309,000 baht/sq m', date: 'effective 1 Jan 2020', levels: [1]});
  const html = sectionHTML(s, {words: data.meta.section, paint, unit: 'บาท/ตร.ม.', effective: sets[0].effective, lang: 'th'});
  assert.equal((html.match(/class="slab is-priced/g) || []).length, 27 + 9 + 2, '27 floors, 9 units of two floors, the office and the parking: each with its price');
});

test('a floor another price round names and the open one does not is drawn without a price: “ไม่มีในบัญชีรอบนี้” and what that round calls it', () => {
  const {data} = load(), words = data.meta.section;
  // The open round prices floors 1–5; the round of 2019 also names common floors 6–7 and a common basement; a round
  // without a date names a floor 9. No round names floor 8.
  const shard = {classes: ['room', 'common', 'commonpark', 'shop'], records: {z: [
    ['2024-01-01', [['', [[5, 0, 50000], [4, 0, 49000], [3, 0, 48000], [2, 0, 47000], [1, 3, 90000]]]]],
    ['2019-01-01', [['', [[5, 0, 45000], [4, 0, 44000], [3, 0, 43000], [2, 0, 42000], [1, 3, 80000]], [[1, 6, 7], [2, -1, -1]]]]],
    ['', [['', [[9, 0, 40000]]]]]]}};
  const sets = sectionsOf(shard, 'z'), open = sets[0].buildings[0];
  const others = otherRounds(sets, 0, open.name);
  assert.deepEqual([...others].map(([level, o]) => [level, o.effective, o.cls.word]).sort((a, b) => b[0] - a[0]),
    [[9, '', 'room'], [7, '2019-01-01', 'common'], [6, '2019-01-01', 'common'], [5, '2019-01-01', 'room'], [4, '2019-01-01', 'room'], [3, '2019-01-01', 'room'], [2, '2019-01-01', 'room'], [1, '2019-01-01', 'shop'], [-1, '2019-01-01', 'commonpark']],
    'the latest other round speaks for a floor; the open round is left out');
  assert.equal(otherRounds(sets, 0, 'another building').size, 0);
  const plain = buildSection(open), s = buildSection(open, others);
  assert.deepEqual([plain.top, plain.reach, plain.slots, plain.rows.length], [5, 5, 5, 5], 'without the other rounds: the open round alone');
  assert.deepEqual([s.top, s.reach, s.slots, s.basements], [5, 9, 9, 1], 'the open round’s own top floor stays 5; the drawing reaches the highest floor any round names');
  assert.deepEqual(s.rows.map(r => [r.level, r.cells.map(c => c.price).join('+') || (r.missing ? 'missing' : r.plain.word), r.other ? `${r.other.effective.slice(0, 4)}:${r.other.cls.word}` : '', r.slot]), [
    [9, 'missing', ':room', 9], [8, 'missing', '', 8], [7, 'missing', '2019:common', 7], [6, 'missing', '2019:common', 6],
    [5, '50000', '', 5], [4, '49000', '', 4], [3, '48000', '', 3], [2, '47000', '', 2], [1, '90000', '', 1], [-1, 'missing', '2019:commonpark', 0]]);
  assert.deepEqual([s.facts.high.price, s.facts.low.price, s.facts.priced], [50000, 47000, 4], 'the figures are the open round’s own');
  // The words: this round against no round at all; the other round's year and its class in small text.
  const say = key => readingOf(s, key, {words, lang: 'th'});
  assert.deepEqual(say('7:-'), {floor: 'ชั้น 7', what: 'ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง', price: 'ไม่มีราคา', date: '', levels: [7]});
  assert.equal(say('8:-').what, 'ไม่มีในบัญชี', 'a floor no round names');
  assert.equal(say('9:-').what, 'ไม่มีในบัญชีรอบนี้ · รอบที่ไม่ระบุวันที่มีผล: ห้องชุดพักอาศัย');
  assert.equal(say('-1:-').what, 'ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง · ที่จอดรถ');
  assert.equal(readingOf(s, '7:-', {words, lang: 'en'}).what, 'not in this round of the list · 2019 round: Common area');
  assert.equal(otherText(s.rows[4], words), '', 'a floor of the open round carries no note');
  const html = sectionHTML(s, {words, paint, unit: 'บาท/ตร.ม.', effective: '2024-01-01', lang: 'th'});
  assert.match(html, /<div class="slab is-plain is-missing is-elsewhere" role="option" id="slab-7--" data-slab="7:-"[^>]*style=""><span class="slab-word">ไม่มีในบัญชีรอบนี้<\/span><small class="slab-note">รอบปี 2562: ส่วนกลาง<\/small><\/div>/);
  assert.match(html, /<div class="slab is-plain is-missing" role="option" id="slab-8--"[^>]*style=""><span class="slab-word">ไม่มีในบัญชี<\/span><\/div>/);
  for (const m of html.matchAll(/<div class="slab is-plain[^>]*style="([^"]*)">(.*?)<\/div>/g)) {
    assert.equal(m[1], '', 'never a colour of the price scale');
    assert.doesNotMatch(m[2], /data-number|\d{2},\d{3}/, 'never a price, never a zero');
  }
  assert.doesNotMatch(textOf(html), /(^| )0( |$)/);
  assert.deepEqual(keysOf(s), ['9:-', '8:-', '7:-', '6:-', '5:0', '4:0', '3:0', '2:0', '1:0', '-1:-']);
  assert.match(textOf(sectionTable(s, {words, unit: 'บาท/ตร.ม.', lang: 'th'})), /^ชั้น ประเภท บาท\/ตร\.ม\. ชั้น 9 ไม่มีในบัญชีรอบนี้ · รอบที่ไม่ระบุวันที่มีผล: ห้องชุดพักอาศัย — ชั้น 8 ไม่มีในบัญชี — ชั้น 7 ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง — /);
  // Three or more floors alike in what the other round calls them fold into one slab; a different class does not join them.
  const tall = {classes: ['room', 'common', 'commonpark'], records: {t: [['2024-01-01', [['', [[1, 0, 30000]]]]], ['2020-01-01', [['', [[1, 0, 29000]], [[1, 2, 5], [2, 6, 6]]]]]]}};
  const ts = sectionsOf(tall, 't'), folded = buildSection(ts[0].buildings[0], otherRounds(ts, 0, ''));
  assert.deepEqual(folded.rows.map(r => (r.type === 'fold' ? ['fold', r.from, r.to, r.other.cls.word] : [r.level, r.other?.cls.word || ''])), [[6, 'commonpark'], ['fold', 2, 5, 'common'], [1, '']]);
  assert.match(sectionHTML(folded, {words, paint, lang: 'th'}), /<span class="slab-word">ไม่มีในบัญชีรอบนี้ · 4 ชั้น<\/span><small class="slab-note">รอบปี 2563: ส่วนกลาง<\/small>/);
  // Opened on the earlier round, the same building reads the other way: its own floors, nothing missing.
  const earlier = buildSection(sets[1].buildings[0], otherRounds(sets, 1, ''));
  assert.deepEqual(earlier.rows.filter(r => r.other).map(r => r.level), [9], 'only the floor the undated round adds');
  assert.equal(earlier.rows.find(r => r.level === 7).plain.word, 'common');
});

test('the check record with its other round: floors 34–35 and 2–6 of the 2019 list are drawn in the 2020 round as not in this round', () => {
  const {data} = load(), words = data.meta.section;
  const sets = sectionsOf(readJSON(`data/floors/${shardOf(CHECK)}.json`), CHECK), b = sets[0].buildings[0];
  const s = buildSection(b, otherRounds(sets, 0, b.name));
  assert.deepEqual([s.top, s.reach, s.slots, s.rows.length], [33, 35, 35, 32], 'the top floor of the 2020 round stays 33; the drawing has the 35 floors of the building on the map');
  assert.deepEqual(s.rows.slice(0, 3).map(r => [r.level, r.missing, r.other && `${r.other.effective}:${r.other.cls.word}`]), [[35, true, '2019-01-01:common'], [34, true, '2019-01-01:common'], [33, false, null]]);
  const fold = s.rows.find(r => r.type === 'fold');
  assert.deepEqual([fold.from, fold.to, fold.missing, fold.other.cls.word], [2, 6, true, 'commonpark']);
  assert.deepEqual([readingOf(s, '35:-', {words}).what, readingOf(s, '6:-', {words}).what], ['ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง', 'ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง · ที่จอดรถ']);
  assert.deepEqual([s.facts.high, s.facts.low, s.facts.priced], [{level: 33, high: 33, price: 319100}, {level: 7, high: 7, price: 257900}, 27], 'the figures do not move');
  assert.equal(s.floorSlots().length, 35);
  assert.deepEqual(s.floorSlots().slice(0, 2).map(f => [f.slot, f.level, f.cells.length]), [[35, 35, 0], [34, 34, 0]]);
  // Opened on the 2019 round, those floors are its own common floors.
  const before = buildSection(sets[1].buildings[0], otherRounds(sets, 1, ''));
  assert.deepEqual([before.top, before.reach, before.rows[0].plain.word, before.rows.some(r => r.other)], [35, 35, 'common', false]);
});

test('every record: its floors are in its shard, and the browser’s model gives the builder’s figures', () => {
  const {raw, records} = load();
  let buildings = 0, sets = 0, priced = 0, top = 0, withPrice = 0, unreadRecords = 0;
  const unreadNames = new Set();
  for (const r of records.records) {
    const all = sectionsOf(readJSON(`data/floors/${shardOf(r.id)}.json`), r.id);
    assert.ok(all && all.length >= 1, `${r.id} is in data/floors/${shardOf(r.id)}.json`);
    for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].effective > all[i].effective || !all[i].effective, `${r.id}: the latest set first`);
    sets += all.length; buildings += all[0].buildings.length;
    let p = 0, t = 0, unread = 0;
    for (const b of all[0].buildings) {
      const s = buildSection(b);
      p += s.facts.priced; t = Math.max(t, s.top); unread += b.unread.length;
      for (const u of b.unread) unreadNames.add(u.label);
      for (const row of s.rows) for (const c of row.cells) assert.ok(c.price > 0, `${r.id}: a priced slab has a price`);
    }
    assert.equal(p, r.pricedFloors || 0, `${r.id}: floors with a residential price`);
    assert.equal(t || null, r.topFloor ?? null, `${r.id}: the top floor`);
    priced += p; top = Math.max(top, t);
    if (all[0].buildings.some(hasPrice)) withPrice++;
    if (unread) unreadRecords++;
  }
  const c = raw.meta.counts.floors;
  assert.deepEqual([withPrice, priced, buildings, sets, top, unreadNames.size, unreadRecords], [c.recordsWithPrice, c.pricedFloors, c.buildings, c.sets, c.highestFloor, c.unread.names, c.unread.records]);
  assert.deepEqual([withPrice, priced, buildings, sets, top, unreadNames.size, unreadRecords], [8552, 115079, 15395, 14699, 86, 27, 95]);
});
