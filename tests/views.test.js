/**
 * The views under the rules of this release: the first finding of every view starts from the appraisal price and reads
 * beyond the average (the upper level beside the median, the spread over the country's price tiers, areas whose median
 * hides an upper group), with n beside every figure; every conclusion of the page is labelled as an inference and names
 * its proxy; every view still gives both numbers of the list, says how many wait and why, labels every record with its
 * status, and calls a mark what it is. Appraisal prices carry their unit and their round and are never called a market
 * price. Thai and English.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load, readJSON, textOf} from './helpers.js';
import {filterUnits, filterRecords, provinces, priceOrder, provinceRows, districtsOf} from '../js/model.js';
import {summarizeInsight, topWithoutTie} from '../js/area-insight.js';
import {buildOverview, buildDistrictProfile, buildRecordProfile, buildSearch} from '../js/profile-model.js';
import {renderOverview, renderDistrict, renderRecord, renderFilterChips, statusLabels, statusChip, bothNumbers, provinceName, recordList, provenance} from '../js/panel.js';
import {recordsAtPoint} from '../js/record-points.js';
import {buildMeasure} from '../js/measure.js';
import {inkFor, needsPlate} from '../js/scales.js';
import {sectionsOf, buildSection, otherRounds, hasPrice, shardOf} from '../js/section.js';
import {PROXY} from '../js/reading.js';

const THAI = /[\u0E01-\u0E3A\u0E40-\u0E4E]/;
/** The text of a view without the names the sources give in Thai only (marked lang="th") and without attributes. */
const englishOnly = html => textOf(html.replace(/<(span|p|option)\b[^>]*\blang="th"[^>]*>[^<]*<\/\1>/g, ' '));
const paint = v => { const fill = load().data.scale.fillOf(v); return {fill, ink: inkFor(fill), plate: needsPlate(fill)}; };
const ctxOf = lang => { const {data, index} = load(); return {meta: data.meta, scale: data.scale, paint, index, lang, recordsLoaded: true}; };
const nameOf = lang => c => provinceName(c, lang);

function overview(lang, {metric = 'median', ...f} = {}) {
  const {data, records, points} = load(), scope0 = {data, records, status: f.status || '', type: f.type || ''};
  const national = filterUnits(data.units, {status: f.status, type: f.type}, data.groups);
  const scope = f.province ? national.filter(u => u.province === f.province) : national;
  const insight = summarizeInsight(national, {...scope0, province: f.province || '', provinces: provinces(), nameOf: nameOf(lang)});
  const ov = buildOverview(scope, {...scope0, metric, province: f.province || '', allUnits: national, nameOf: nameOf(lang), points});
  const measure = buildMeasure(f.province ? districtsOf(scope, 'records') : provinceRows(national, scope0), {metric, scale: data.scale});
  return {insight, ov, html: renderOverview({insight, overview: ov, measure, ctx: ctxOf(lang)})};
}

test('the first finding of the country: 92% of the top price tier stands in three provinces (776 of 846), then the median and the 22 hidden areas', () => {
  const {insight, ov, html} = overview('th');
  assert.deepEqual([insight.mode, insight.by], ['national', 'price']);
  assert.deepEqual(insight.ids, ['BKK', 'PKT', 'NMA']);
  assert.deepEqual([insight.value, insight.total], [776, 846]);
  assert.equal(insight.zero.length, 26, 'the list holds no record in 26 provinces');
  assert.deepEqual([ov.summary.records, ov.summary.counted, ov.summary.waiting, ov.summary.provinces], [8559, 8060, 499, 51]);
  const t = textOf(html);
  assert.match(t, /^ข้อค้นพบแรก 92% ของคอนโดระดับบนสุดของประเทศ อยู่ใน 3 จังหวัด กรุงเทพมหานคร · ภูเก็ต · นครราชสีมา 776 จาก 846 แห่ง/);
  assert.match(t, /ระดับบนสุด = ค่ากลางของคอนโดตั้งแต่ 80,500 บาท\/ตร\.ม\. \(10% บนสุดของประเทศ\) · ค่ากลางทั้งประเทศ 34,150 จาก 8,423 แห่ง/);
  assert.match(t, /22 เขต·อำเภอค่ากลางต่ำกว่าประเทศ แต่มีห้องระดับบนสุด/);
  assert.match(t, /1 แห่ง = 1 รายการในบัญชีราคาประเมินห้องชุด โครงการใหญ่อาจมีหลายรายการ/);
  // the five tiers with their counts, and the units that are known
  assert.match(t, /2,072 ล่าง 25% < 15,000 2,134 กลางล่าง 15,000\+ 2,111 กลางบน 34,150\+ 1,260 บน 25% 56,500\+ 846 บนสุด 10% 80,500\+/);
  assert.match(t, /ห้องชุดในคอนโดระดับบนสุดอย่างน้อย 152,753 ห้อง จาก 395 แห่งที่รู้จำนวนห้อง \(มีทั้งหมด 846 แห่ง\)/);
  // both numbers of the list, below the reading
  assert.ok(t.indexOf('8,559 รายการในบัญชีราคาประเมิน') > t.indexOf('พื้นที่ที่ค่ากลางซ่อนกลุ่มบน'));
  assert.match(t, /8,559 รายการในบัญชีราคาประเมิน 8,060 นับเข้าเขตหรืออำเภอแล้ว/);
  assert.match(t, /ไม่มีรายการใน 26 จังหวัด ซึ่งไม่ได้แปลว่าไม่มีอาคารชุด/);
  const e = textOf(overview('en').html);
  assert.match(e, /^First finding 92% of the country’s top-tier condominiums stand in 3 provinces Bangkok · Phuket · Nakhon Ratchasima 776 of 846 condominiums/);
  assert.match(e, /8,559 records in the appraisal list 8,060 are counted in their district/);
});

test('areas whose median hides an upper group: listed by the number of top-tier condominiums, median and upper level side by side', () => {
  const t = textOf(overview('th').html), at = t.indexOf('พื้นที่ที่ค่ากลางซ่อนกลุ่มบน');
  assert.match(t.slice(at), /เขตบางนา กรุงเทพมหานคร ระดับบนสุด 12 แห่ง · อีก 1 แห่งมีบางห้อง 28,750 76,100 จาก 152 แห่ง เขตบางกะปิ .*เขตบางกอกน้อย กรุงเทพมหานคร ระดับบนสุด 8 แห่ง 27,800 100,600 จาก 44 แห่ง/);
  assert.match(t, /อำเภอบางพลี สมุทรปราการ ระดับบนสุด 3 แห่ง · อีก 1 แห่งมีบางห้อง 15,000 39,500 จาก 157 แห่ง/);
  assert.match(textOf(overview('en', {province: 'SPK'}).html), /Areas whose median hides an upper group 3 districts/);
});

test('every conclusion is labelled as an inference and names its proxy; an area and a building end with what it means for a decision', () => {
  for (const lang of ['th', 'en']) for (const f of [{}, {province: 'BKK'}, {province: 'SPK'}, {province: 'CBI'}]) {
    const {html} = overview(lang, f), t = textOf(html), label = lang === 'en' ? 'Inference' : 'อนุมาน';
    assert.ok(t.includes(PROXY[lang]), `${lang} ${f.province}: the proxy is named`);
    const last = html.lastIndexOf('<section class="panel-section'), decision = html.indexOf('decision-section');
    assert.ok(decision > 0 && html.indexOf('decision-section', last) > 0, `${lang} ${f.province}: the last section before the provenance`);
    assert.match(textOf(html.slice(html.lastIndexOf('<section', decision))), new RegExp(`${lang === 'en' ? 'What it means for a decision' : 'ความหมายต่อการตัดสินใจ'} ${label} `));
    assert.equal((html.match(/class="inference-chip"/g) || []).length, 2, `${lang} ${f.province}`);
  }
});

test('no headline says the country has that many condominiums, and no record is called open, verified or current', () => {
  for (const lang of ['th', 'en']) {
    for (const f of [{}, {province: 'BKK'}, {status: 'counted'}, {status: 'waiting'}]) {
      const t = textOf(overview(lang, f).html);
      assert.doesNotMatch(t, /ประเทศไทยมี|ทั่วประเทศมี|Thailand has|There are [\d,]+ condominiums/i, `${lang} ${JSON.stringify(f)}`);
      assert.doesNotMatch(t, /เปิดให้บริการ|เปิดขาย|ยืนยันแล้ว|เป็นทางการ(?!)|ล่าสุดในตลาด/, `${lang} ${JSON.stringify(f)}`);
      assert.doesNotMatch(t, /\b(open now|field-verified|verified position|on sale|sold out)\b/i, `${lang} ${JSON.stringify(f)}`);
      const said = t.replaceAll(PROXY.th, '').replaceAll(PROXY.en, '');
      assert.doesNotMatch(said, /ยอดขาย|รายได้|อุปสงค์|ราคาตลาดของ|ราคาซื้อขายคือ|ความเต็มใจจ่าย|พร้อมจ่าย/, `${lang}: no reading beyond the list`);
      assert.doesNotMatch(said, /willingness to pay|spending readiness|income level|\bincomes?\b|\bsales\b/i, `${lang}: no reading beyond the list`);
    }
  }
});

test('the status of the records: three bars that filter, and the status filter one tap away from the 8,060', () => {
  const {ov, html} = overview('th');
  assert.deepEqual(ov.statuses, [{id: 'counted', records: 8060}, {id: 'area_conflict', records: 286}, {id: 'no_area', records: 213}]);
  for (const s of ['counted', 'area_conflict', 'no_area']) assert.match(html, new RegExp(`data-action="filter-status" data-value="${s}"`));
  const counted = overview('th', {status: 'counted'});
  assert.deepEqual([counted.ov.summary.records, counted.ov.summary.counted, counted.ov.summary.waiting], [8060, 8060, 0]);
  const waiting = overview('en', {status: 'waiting'});
  assert.deepEqual([waiting.ov.summary.records, waiting.ov.summary.counted, waiting.ov.summary.waiting], [499, 0, 499]);
  assert.match(textOf(waiting.html), /499 records in the appraisal list 0 are counted in their district/);
  assert.equal(waiting.ov.price.n, 487, 'a waiting status reads its prices from the records');
  // the status bars keep the whole picture under a status filter
  assert.deepEqual(waiting.ov.statuses.map(s => s.records), [8060, 286, 213]);
  const labels = statusLabels(load().data.meta, 'th');
  assert.deepEqual(Object.keys(labels), ['counted', 'waiting', 'area_conflict', 'no_area']);
  assert.match(textOf(renderFilterChips({search: '', status: 'waiting', type: '', province: ''}, {status: labels, type: {}, province: {}}, 'th')), /รอตรวจ/);
});

test('a province: its median with n, its highest and lowest districts, its top tier, its place by median beside its place by upper level', () => {
  const {insight, ov, html} = overview('th', {province: 'BKK'});
  assert.deepEqual([insight.mode, insight.by, insight.ids], ['province', 'price', ['1039', '1033', '1030']]);
  assert.deepEqual([insight.value, insight.total, insight.hidden.length], [263, 689, 12]);
  assert.deepEqual([insight.high.name, insight.high.price.median, insight.low.name, insight.low.price.median], ['ปทุมวัน', 106750, 'มีนบุรี', 10700]);
  assert.deepEqual([ov.summary.records, ov.summary.counted, ov.summary.waiting], [4010, 3949, 61]);
  assert.deepEqual([ov.standing.of, ov.standing.median, ov.standing.upper], [35, 14, 2], 'by the middle 14th, by the upper level 2nd');
  const t = textOf(html);
  assert.match(t, /^ข้อค้นพบแรก ค่ากลางราคาประเมินห้องพักอาศัย กรุงเทพมหานคร 38,300 บาท\/ตร\.ม\. จาก 3,933 แห่ง สูงสุด เขตปทุมวัน 106,750 · ต่ำสุด เขตมีนบุรี 10,700 คอนโดระดับบนสุด 689 แห่ง · 38% อยู่ใน เขตวัฒนา · เขตคลองเตย · เขตจตุจักร/);
  assert.match(t, /เทียบ 35 จังหวัดที่มีราคาตั้งแต่ 5 แห่ง: ค่ากลางอันดับ 14 · ระดับบนอันดับ 2/);
  assert.match(t, /4,010 รายการในบัญชีราคาประเมิน 3,949 นับเข้าเขตหรืออำเภอแล้ว/);
  assert.match(textOf(overview('en', {province: 'BKK'}).html), /^First finding Median residential appraisal price, Bangkok 38,300 baht\/sq m from 3,933 condominiums Highest Pathum Wan 106,750 · lowest Min Buri 10,700 689 top-tier condominiums · 38% in Watthana · Khlong Toei · Chatuchak/);
});

test('the ranking follows the measure of the map; a price from fewer than five condominiums is listed without a place', () => {
  const median = textOf(overview('th').html);
  assert.match(median, /จังหวัดเรียงตามค่ากลางราคาประเมิน 51 จังหวัด 1 ประจวบคีรีขันธ์ 55,500 จาก 153 แห่ง/);
  assert.match(median, /16 พื้นที่ที่มีราคาน้อยกว่า 5 แห่ง ไม่จัดอันดับ ชุมพร 93,000 จาก 1 แห่ง/);
  assert.match(textOf(overview('th', {metric: 'upper'}).html), /จังหวัดเรียงตามระดับบนของราคาประเมิน/);
  assert.match(textOf(overview('th', {metric: 'top'}).html), /จังหวัดเรียงตามจำนวนคอนโดที่มีห้องระดับบนสุด \d+ จังหวัด 1 กรุงเทพมหานคร 812 จาก 3,933 แห่ง 2 ภูเก็ต 54 จาก 371 แห่ง/);
  assert.match(textOf(overview('en', {metric: 'records'}).html), /Provinces by number of records 51 provinces 1 Bangkok 4,010 records 2 Chon Buri/);
});

test('the finding never cuts a tie and never focuses every area that holds the measure', () => {
  const v = n => ({value: n});
  assert.equal(topWithoutTie([v(9), v(5), v(5), v(5)]).length, 1, 'a tie at the cut leaves the cut above it');
  assert.equal(topWithoutTie([v(9), v(5), v(3)]).length, 2, 'three of three is every area: two');
  assert.equal(topWithoutTie([v(4), v(4), v(4)]).length, 0, 'all equal: no top');
  assert.equal(topWithoutTie([v(7)]).length, 1, 'one area alone is its own finding');
});

const district = (id, lang = 'th') => { const {data, records} = load(); const p = buildDistrictProfile(data.units.find(x => x.id === id), {data, records, units: data.units}); return {p, t: textOf(renderDistrict(p, ctxOf(lang))), html: renderDistrict(p, ctxOf(lang))}; };

test('a district: its median against the country, the upper group a low median hides, its condominiums by price, its subdistricts, both numbers', () => {
  const {p, t} = district('1020');
  assert.equal(p.hidden, true);
  assert.match(t, /เขตบางกอกน้อย .*27,800 บาท\/ตร\.ม\. ค่ากลาง จาก 44 แห่ง ต่ำกว่าค่ากลางประเทศ 19% · แต่มีคอนโดระดับบนสุดของประเทศ 8 แห่ง/);
  assert.match(t, /เทียบ 49 เขตในกรุงเทพมหานครที่มีราคาตั้งแต่ 5 แห่ง: ค่ากลางอันดับ 24 · ระดับบนอันดับ 16/);
  assert.match(t, /ธุรกิจราคาสูงอย่าเพิ่งตัดเขตบางกอกน้อยออกเพราะค่ากลางต่ำ ให้เลือกจุดใกล้คอนโด 8 แห่งที่มีห้องระดับบนสุด/);
  assert.deepEqual(p.records.slice(0, 3).map(r => r.res.median), [294500, 117000, 98700], 'the highest price first');
  const e = district('1007', 'en').t;
  assert.match(e, /106,750 baht\/sq m median from 70 condominiums 3\.1 times the country’s median · It holds 46 condominiums of the country’s top tier and 4 more with some top-tier units/);
  const c = district('1030');
  assert.deepEqual([c.p.unit.records, c.p.unit.counted, c.p.unit.waiting], [305, 297, 8]);
  assert.deepEqual(c.p.statuses.map(s => s.records), [297, 7, 1]);
  assert.deepEqual(c.p.share, {value: 305, total: 4010});
  assert.match(c.t, /305 รายการในบัญชีราคาประเมิน 297 นับเข้าเขตหรืออำเภอแล้ว/);
  assert.match(c.t, /ประกาศ 1 ม\.ค\. 2562 – 25 เม\.ย\. 2567/, 'the range of the announcement dates, Buddhist era in Thai');
  assert.match(c.t, /หลักฐานตรงกันว่าอยู่อาคารไหน \d+ แห่ง · อาคารที่น่าจะใช่ \d+ แห่ง · รู้แค่ที่อยู่ตามบัญชี \d+ แห่ง · ไม่มีจุดบนแผนที่ 10 แห่ง/);
  // a waiting record carries its status in every list
  const waiting = c.p.records.filter(r => !r.counted);
  assert.equal((recordList(waiting, ctxOf('th')).match(/class="status-chip is-waiting/g) || []).length, 8);
});

/** The panel of a record as the page builds it once its floor file is in. */
function recordView(r, lang, extra = {}) {
  const {data, records, points} = load();
  const sets = sectionsOf(readJSON(`data/floors/${shardOf(r.id)}.json`), r.id), priced = sets[0].buildings.filter(hasPrice);
  // As js/app.js#floorsView draws it: with the floors another round names.
  const buildings = priced.map(b => { const s = buildSection(b, otherRounds(sets, 0, b.name)); return {name: b.name, section: s, high: s.facts.high?.price ?? null, low: s.facts.low?.price ?? null}; });
  const floors = {status: 'ready', sets, set: 0, buildings, building: 0, unpriced: sets[0].buildings.filter(b => !hasPrice(b)).map(b => b.name), section: buildings[0]?.section || null, read: ''};
  return renderRecord(buildRecordProfile(r, {data, records, atPoint: recordsAtPoint(points, r), pointsLoaded: true}), {...ctxOf(lang), floors, building: null, ...extra});
}

test('a record: its price and tier, its place in the country, every floor with its price, what stands round it, and what it means', () => {
  const r = load().records.byId.get('e10b0ef7-2e88-4f75-be5b-6d750a688c3e'), html = recordView(r, 'th'), t = textOf(html);
  assert.match(t, /185 ราชดำริ 297,800 บาท\/ตร\.ม\. ค่ากลางห้องพักอาศัย ต่ำสุด 257,900 – สูงสุด 319,100 · บัญชีที่มีผลปี 2563 · ไม่ใช่ราคาตลาด กลุ่มบนสุด 10% ของประเทศ · อันดับ 6 จาก 8,423 แห่ง · 2\.8 เท่าของค่ากลางเขต/);
  assert.match(t, /33 ชั้นบนสุด .*266 ห้องชุด/);
  assert.match(t, /อาคารบนแผนที่: หลักฐานตรงกันอย่างน้อยสองอย่าง เช่น ชื่อ จำนวนชั้น และหมุดของเว็บโครงการ/);
  assert.match(t, /ราคาทีละชั้น .*สูงสุด 319,100 ชั้น 33 ต่ำสุด 257,900 ชั้น 7 ชั้นสูงขึ้น 1 ชั้น แพงขึ้นราว 2,300 บาท\/ตร\.ม\. คำนวณจากบัญชี 27 ชั้น/);
  assert.equal((html.match(/class="slab is-priced/g) || []).length, 38, '27 residential floors, 9 units of two floors, an office, a parking floor');
  assert.match(t, /35 ไม่มีในบัญชีรอบนี้ รอบปี 2562: ส่วนกลาง 34 ไม่มีในบัญชีรอบนี้ รอบปี 2562: ส่วนกลาง 33 /, 'the floors the 2019 round names above the top floor of this one');
  assert.match(t, /2–6 ไม่มีในบัญชีรอบนี้ · 5 ชั้น รอบปี 2562: ส่วนกลาง · ที่จอดรถ 1 สำนักงาน 309,000 B1 ที่จอดรถ 88,380/);
  assert.match(t, /33 ชั้นบนสุด ชั้นสูงสุดที่บัญชีรอบล่าสุดระบุ/);
  assert.match(t, /กำลังซื้อรอบ 1 กม\. อ่านจากราคาห้อง อนุมาน/);
  assert.match(t, /ความหมายต่อการตัดสินใจ อนุมาน รอบ 1 กม\. มีคอนโดระดับบนสุดอีก 21 แห่ง/);
  assert.match(t, new RegExp(`รหัสรายการ ${r.id}`));
  assert.doesNotMatch(html, /slab[^>]*>\s*0\s*</, 'a floor without a price never reads 0');
  const e = textOf(recordView(r, 'en'));
  assert.match(e, /Top 10% of the country · rank 6 of 8,423 · 2\.8 times the district’s median/);
  assert.match(e, /One floor higher costs about 2,300 baht\/sq m more computed from 27 floors of the list/);
  assert.match(e, /2–6 not in this round of the list · 5 floors 2019 round: Common · parking/);
});

test('a record checked one by one says so, and buildings whose lists are the same are named together: the map does not say which is which', () => {
  const r = load().records.byId.get('1acf8936-f185-4ecd-874a-1f27aeffaeb6'), low = ['B1', 'B2', 'B3', 'B4', 'C'];
  const plan = {mode: 'floors', why: '', buildings: [{name: 'A', names: ['A'], estimated: false}, ...low.map(name => ({name, names: low, estimated: true}))]};
  const building = {plan, state: {how: 'listed'}};
  assert.match(textOf(recordView(r, 'th', {building})), /อาคารบนแผนที่: หลักฐานตรงกันอย่างน้อยสองอย่าง เช่น ชื่อ จำนวนชั้น และหมุดของเว็บโครงการ · 6 อาคาร ความสูงโดยประมาณจากจำนวนชั้น · อาคาร B1, B2, B3, B4 และ C ราคาเท่ากันทุกชั้นในบัญชี แผนที่ไม่บอกว่าหลังใดคืออาคารใด/);
  assert.match(textOf(recordView(r, 'en', {building})), /Building on the map: At least two kinds of evidence agree, such as its name, its floors and the pins of project pages · 6 buildings Height estimated from the number of floors · B1, B2, B3, B4 and C have the same price on every floor of the list; the map does not say which is which/);
  // One list for every building needs no such line, and a long row of names is cut.
  assert.doesNotMatch(textOf(recordView(r, 'th', {building: {...building, plan: {...plan, same: true}}})), /แผนที่ไม่บอกว่า/);
  const many = Array.from({length: 12}, (_, i) => `${i + 1}`);
  assert.match(textOf(recordView(r, 'th', {building: {...building, plan: {...plan, buildings: many.map(name => ({name, names: many}))}}})), /อาคาร 1, 2, 3, 4, 5 และอีก 7 อาคาร ราคาเท่ากันทุกชั้น/);
});

test('a record at a shared reference point, or whose building several records match: said in words, never drawn as its own', () => {
  const {records, points} = load();
  const r = records.records.filter(x => x.link && !x.link.own && recordsAtPoint(points, x).length >= 3).sort(priceOrder)[0];
  const t = textOf(recordView(r, 'th'));
  assert.match(t, new RegExp(`รู้แค่ที่อยู่ · อาคารที่ตรงที่สุดตรงกับ ${r.link.shared} รายการ ยังแยกไม่ได้ว่าเป็นของรายการใด · หมุดอยู่ที่จุดอ้างอิงของบัญชี ตำแหน่งยังไม่ยืนยัน`));
  assert.match(t, /รายการที่ใช้จุดอ้างอิงเดียวกัน/);
  const likely = records.records.find(x => x.link?.own && !x.link.agreed && x.link.how === 'size' && x.res);
  assert.match(textOf(recordView(likely, 'th')), /อาคารบนแผนที่: น่าจะใช่ · เดาจากตำแหน่ง ขนาด และจำนวนชั้น วิธีนี้ถูก 252 จาก 350 แห่งที่ตรวจได้/);
  assert.match(textOf(recordView(likely, 'en')), /Building on the map: Probably this one · judged by position, size and floors, a method that was right in 252 of 350 buildings/);
  const taken = records.records.find(x => x.at && x.held && x.res);
  assert.match(textOf(recordView(taken, 'th')), /อาคารบนแผนที่: รู้แค่ที่อยู่ · อาคารที่เคยแสดงขัดกับหลักฐาน จึงเอาออกจนกว่าจะรู้อาคารที่ถูก · หมุดอยู่ที่จุดอ้างอิงของบัญชี/);
  const part = records.records.find(x => x.link?.agreed && x.link.own && x.link.points.length === 1 && x.buildings === 2 && x.res);
  assert.match(textOf(recordView(part, 'th')), / · รู้ 1 จาก 2 อาคารในบัญชี/);
  assert.match(textOf(recordView(part, 'en')), / · 1 of the list’s 2 buildings known/);
  const none = records.records.find(x => x.at && !x.link && !x.held && x.res);
  assert.match(textOf(recordView(none, 'th')), /อาคารบนแผนที่: รู้แค่ที่อยู่ · ยังไม่พบอาคารที่ตรงพอ · หมุดอยู่ที่จุดอ้างอิงของบัญชี ตำแหน่งยังไม่ยืนยัน/);
  assert.match(textOf(recordView(none, 'en')), /Building on the map: Address only · no building matches well enough yet · the mark stands at the list’s reference point, position not verified/);
});

test('a counted record whose list names another district: both statements side by side, and no point for that reason, not as a hold of the register', () => {
  const r = load().records.records.find(x => x.name === 'ควินทารา อาเท่ สุขุมวิท 52');
  const th = textOf(recordView(r, 'th'));
  assert.match(th, /เขตพระโขนง · กรุงเทพมหานคร/);
  assert.match(th, /เขตหรืออำเภอและจังหวัดที่บัญชีราคาประเมินระบุ แผนที่ราคาประเมินของ CityMETER แสดงใน แขวงปทุมวัน · เขตปทุมวัน · กรุงเทพมหานคร/);
  assert.match(th, /ไม่แสดงจุด · จุดอยู่คนละเขตกับที่บัญชีราคาประเมินระบุ/);
  assert.doesNotMatch(th, /ทะเบียนวิจัยพักจุด|รอตรวจ ·/);
  assert.match(textOf(recordView(r, 'en')), /No point shown · the point stands in another district than the one the appraisal list states/);
});

test('a record that waits: the reason, both area statements side by side, and why no point is shown', () => {
  const {records} = load();
  const c = records.records.find(x => x.cohort === 'area_conflict' && x.other && x.other.province && x.other.province !== provinceName(x.province, 'th'));
  assert.ok(c, 'an area conflict whose two statements name different provinces');
  let html = recordView(c, 'th'), t = textOf(html);
  assert.match(t, /รอตรวจพื้นที่ · แหล่งข้อมูลบอกเขตหรืออำเภอไม่ตรงกัน/);
  assert.match(html, /class="status-chip is-waiting"/);
  assert.match(t, /เขตหรืออำเภอและจังหวัดที่บัญชีราคาประเมินระบุ/);
  assert.match(t, /แผนที่ราคาประเมินของ CityMETER แสดงใน/);
  assert.match(t, /ไม่แสดงจุด · ทะเบียนวิจัยพักจุดหรือพื้นที่ของรายการนี้/);
  assert.match(html, /data-link="none"/);
  assert.match(textOf(recordView(c, 'en')), /No point shown · the research register holds this record’s point or area .*Waits for an area check · its sources name different districts .* The district and province the appraisal list states CityMETER’s appraisal map shows it in/);
  const n = records.records.find(x => x.cohort === 'no_area' && x.point === 'none');
  t = textOf(recordView(n, 'th'));
  assert.match(t, /รอตรวจ · ยังไม่อยู่ในรายการรายพื้นที่ที่ทะเบียนวิจัยอ่าน/);
  assert.match(t, /ไม่พบรายการนี้ในรายการรายพื้นที่ที่ทะเบียนวิจัยอ่าน/);
  assert.match(t, /ไม่มีจุดในบัญชี/);
  const o = records.records.find(x => x.point === 'outside');
  assert.match(textOf(recordView(o, 'en')), /No point shown · the point lies outside the record’s province/);
  const q = records.records.find(x => x.point === 'conflict');
  assert.match(textOf(recordView(q, 'th')), /ไม่แสดงจุด · ผลตรวจจุดกับแนวเขตจังหวัดขัดกัน/);
});

test('a status chip tells waiting from counted without colour: the words and a dashed outline', () => {
  const meta = load().data.meta;
  assert.match(statusChip(meta, 'counted', 'th'), /class="status-chip is-counted"[^>]*>นับเข้าพื้นที่แล้ว</);
  assert.match(statusChip(meta, 'area_conflict', 'th'), /class="status-chip is-waiting"[^>]*>รอตรวจ · พื้นที่ไม่ตรงกัน</);
  assert.match(statusChip(meta, 'no_area', 'en'), /class="status-chip is-waiting"[^>]*>Waits · not in the area listings</);
  assert.match(statusChip(meta, 'area_conflict', 'th', {short: false}), /รอตรวจพื้นที่ · แหล่งข้อมูลบอกเขตหรืออำเภอไม่ตรงกัน/);
});

test('one provenance line per view: dataset · source · date · boundary, with the method', () => {
  for (const lang of ['th', 'en']) {
    const {html} = overview(lang);
    assert.equal((html.match(/panel-foot provenance"/g) || []).length, 1, `${lang}: one provenance line`);
    const foot = textOf(html.slice(html.indexOf('<p class="hint panel-foot provenance"')));
    if (lang === 'th') {
      assert.match(foot, /ชุดข้อมูล .*แหล่ง .*วันที่ .*ขอบเขต /);
      assert.match(foot, /อ่าน 24 ธ\.ค\. 2569/);
      assert.match(foot, /กรมธนารักษ์/);
    } else {
      assert.match(foot, /Dataset .*Source:? .*Date .*Boundary /);
      assert.match(foot, /read 24 Dec 2026/);
      assert.match(foot, /Treasury Department/);
    }
    assert.match(html, /href="DATA_METHOD\.md"/);
  }
  assert.equal(typeof provenance, 'function');
});

test('English views leave no Thai but the names the sources give in Thai only', () => {
  const {data, records} = load();
  const u = data.units.find(x => x.id === '1030');
  const views = {
    overview: overview('en').html,
    province: overview('en', {province: 'CBI'}).html,
    waiting: overview('en', {status: 'waiting'}).html,
    district: renderDistrict(buildDistrictProfile(u, {data, records, units: data.units}), ctxOf('en')),
  };
  const pick = f => records.records.filter(f).sort(priceOrder)[0];
  for (const [name, r] of Object.entries({counted: pick(x => x.counted && x.at && x.old.length), conflict: pick(x => x.cohort === 'area_conflict' && x.other),
    noArea: pick(x => x.cohort === 'no_area'), outside: pick(x => x.point === 'outside'), queue: pick(x => x.point === 'conflict')})) {
    views[`record ${name}`] = recordView(r, 'en');
  }
  views.search = renderOverview({...(() => { const o = overview('en'); return {insight: o.insight, overview: o.ov}; })(), ctx: ctxOf('en'),
    search: buildSearch('ลุมพินี', {data, records, index: load().index, provinces: provinces()})});
  for (const [name, html] of Object.entries(views)) {
    const visible = englishOnly(html.replace(/“[^”]*”/g, ' '));   // a search echoes the reader's own words
    const left = [...visible.matchAll(/\S*[\u0E01-\u0E3A\u0E40-\u0E4E]\S*/g)].map(m => m[0]);
    assert.deepEqual(left.slice(0, 6), [], `${name}: ${left.length} Thai words outside the marked names`);
    for (const [, value] of html.matchAll(/\s(?:title|aria-label)="([^"]*)"/g)) assert.ok(!THAI.test(value.replace(/&[a-z#0-9]+;/g, ' ')) || /[A-Za-z]/.test(value), `${name}: attribute ${value.slice(0, 60)}`);
  }
  // and the two numbers read the same in the short form of the phone dock
  assert.equal(textOf(bothNumbers({records: 8559, counted: 8060, waiting: 499}, ctxOf('en'), {short: true})), '8,559 appraisal records 8,060 counted in a district 499 wait for an area check');
  assert.equal(textOf(bothNumbers({records: 8559, counted: 8060, waiting: 499}, ctxOf('th'), {short: true})), '8,559 รายการในบัญชีราคาประเมิน 8,060 นับเข้าพื้นที่แล้ว 499 รอตรวจพื้นที่');
});

test('the search finds records by name without narrowing the totals', () => {
  const {data, records, index} = load();
  const s = buildSearch('ลุมพินี', {data, records, index, provinces: provinces()});
  assert.ok(s.recordCount > 50, `${s.recordCount} records`);
  assert.equal(s.records.length, 8);
  assert.equal(filterRecords(records.records, {search: 'ลุมพินี'}).length, s.recordCount);
  const o = overview('th');
  const html = renderOverview({insight: o.insight, overview: o.ov, ctx: ctxOf('th'), search: s});
  assert.match(textOf(html), /ผลค้นหา “ลุมพินี”/);
  assert.match(textOf(html), /8,559 รายการในบัญชีราคาประเมิน 8,060 นับเข้าเขตหรืออำเภอแล้ว/, 'the totals stay those of the filters');
});
