/**
 * The views under the rule of this release (shown at the owner's request): every view gives both numbers — the records
 * of the appraisal list and those that pass the research register's count rule — says how many wait and why, labels
 * every record with its status, and calls a drawn point what it is: a reference point whose position is not verified.
 * Appraisal prices carry their unit and their dates and are never called a market price. Thai and English.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load, textOf} from './helpers.js';
import {filterUnits, filterRecords, provinces, recordOrder} from '../js/model.js';
import {summarizeInsight, topWithoutTie} from '../js/area-insight.js';
import {buildOverview, buildDistrictProfile, buildRecordProfile, buildSearch} from '../js/profile-model.js';
import {renderOverview, renderDistrict, renderRecord, renderFilterChips, statusLabels, statusChip, bothNumbers, provinceName, recordList, provenance} from '../js/panel.js';
import {recordsAtPoint} from '../js/record-points.js';

const THAI = /[\u0E01-\u0E3A\u0E40-\u0E4E]/;
/** The text of a view without the names the sources give in Thai only (marked lang="th") and without attributes. */
const englishOnly = html => textOf(html.replace(/<(span|p)\b[^>]*\blang="th"[^>]*>[^<]*<\/\1>/g, ' '));
const ctxOf = lang => { const {data, index} = load(); return {meta: data.meta, index, lang}; };
const nameOf = lang => c => provinceName(c, lang);

function overview(lang, f = {}) {
  const {data, records, points} = load();
  const national = filterUnits(data.units, {status: f.status, type: f.type}, data.groups);
  const scope = f.province ? national.filter(u => u.province === f.province) : national;
  const insight = summarizeInsight(national, {province: f.province || '', provinces: provinces(), nameOf: nameOf(lang)});
  const ov = buildOverview(scope, {data, province: f.province || '', status: f.status || '', type: f.type || '', allUnits: national, nameOf: nameOf(lang), records, points});
  return {insight, ov, html: renderOverview({insight, overview: ov, ctx: ctxOf(lang)})};
}

test('the first finding: 65% of the records are in three provinces (5,559 of 8,559), with both numbers as the headline', () => {
  const {insight, ov, html} = overview('th');
  assert.equal(insight.mode, 'national');
  assert.deepEqual(insight.ids, ['BKK', 'CBI', 'SPK']);
  assert.deepEqual([insight.value, insight.total], [5559, 8559]);
  assert.equal(insight.zero.length, 26, 'the list holds no record in 26 provinces');
  assert.deepEqual([ov.summary.records, ov.summary.counted, ov.summary.waiting, ov.summary.provinces], [8559, 8060, 499, 51]);
  const t = textOf(html);
  assert.match(t, /ข้อค้นพบแรก 8,559 รายการในบัญชีราคาประเมิน 8,060 ผ่านเกณฑ์นับของทะเบียนวิจัย/);
  assert.match(t, /65% ของรายการ อยู่ใน 3 จังหวัดนี้: กรุงเทพมหานคร · ชลบุรี · สมุทรปราการ 5,559 จาก 8,559 รายการ/);
  assert.match(t, /รอตรวจ 499 รายการ: พื้นที่ขัดแย้ง 286 · ไม่อยู่ในรายการรายพื้นที่ 213/);
  assert.match(t, /ไม่มีรายการ 26 จังหวัด/);
  assert.match(t, /แสดงทุกรายการ รวมรายการที่ทะเบียนวิจัยยังตรวจไม่เสร็จ/);
  assert.match(t, /ไม่ใช่จำนวนอาคารชุดที่สำรวจในพื้นที่จริง/);
  // English: the same numbers
  const e = textOf(overview('en').html);
  assert.match(e, /First finding 8,559 records in the appraisal list 8,060 pass the research register’s count rule/);
  assert.match(e, /65% of the records are in these 3 provinces: Bangkok · Chon Buri · Samut Prakan 5,559 of 8,559 records/);
  assert.match(e, /499 records wait for a check: area conflict 286 · not in the area listings 213/);
  assert.match(e, /Every record is shown, including those the research register has not finished checking/);
});

test('no headline says the country has that many condominiums, and no record is called open, verified or current', () => {
  for (const lang of ['th', 'en']) {
    for (const f of [{}, {province: 'BKK'}, {status: 'counted'}, {status: 'waiting'}]) {
      const t = textOf(overview(lang, f).html);
      assert.doesNotMatch(t, /ประเทศไทยมี|ทั่วประเทศมี|Thailand has|There are [\d,]+ condominiums/i, `${lang} ${JSON.stringify(f)}`);
      assert.doesNotMatch(t, /เปิดให้บริการ|เปิดขาย|ยืนยันแล้ว|เป็นทางการ(?!)|ล่าสุดในตลาด/, `${lang} ${JSON.stringify(f)}`);
      assert.doesNotMatch(t, /\b(open now|field-verified|verified position|on sale|sold out)\b/i, `${lang} ${JSON.stringify(f)}`);
      assert.doesNotMatch(t, /ยอดขาย|รายได้|กำลังซื้อ|อุปสงค์|ราคาตลาดของ|ราคาซื้อขายคือ/, `${lang}: no reading beyond the list`);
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
  assert.match(textOf(waiting.html), /499 records in the appraisal list 0 pass the research register’s count rule/);
  // the status bars keep the whole picture under a status filter
  assert.deepEqual(waiting.ov.statuses.map(s => s.records), [8060, 286, 213]);
  const labels = statusLabels(load().data.meta, 'th');
  assert.deepEqual(Object.keys(labels), ['counted', 'waiting', 'area_conflict', 'no_area']);
  assert.match(textOf(renderFilterChips({search: '', status: 'waiting', type: '', province: ''}, {status: labels, type: {}, province: {}}, 'th')), /รอตรวจ/);
});

test('a province: its own two numbers, the three districts with the most records, its rank', () => {
  const {insight, ov, html} = overview('th', {province: 'BKK'});
  assert.equal(insight.mode, 'province');
  assert.deepEqual(insight.ids, ['1030', '1039', '1006']);
  assert.deepEqual([insight.value, insight.total], [870, 4010]);
  assert.deepEqual([ov.summary.records, ov.summary.counted, ov.summary.waiting], [4010, 3949, 61]);
  assert.deepEqual(ov.rank, {rank: 1, of: 51});
  const t = textOf(html);
  assert.match(t, /กรุงเทพมหานคร 4,010 รายการในบัญชีราคาประเมิน 3,949 ผ่านเกณฑ์นับของทะเบียนวิจัย/);
  assert.match(t, /22% ของรายการในกรุงเทพมหานคร อยู่ใน 3 เขตนี้: เขตจตุจักร · เขตวัฒนา · เขตบางกะปิ 870 จาก 4,010 รายการ/);
  assert.match(t, /รอตรวจ 61 รายการ: พื้นที่ขัดแย้ง 51 · ไม่อยู่ในรายการรายพื้นที่ 10/);
  assert.match(textOf(overview('en', {province: 'BKK'}).html), /22% of the records in Bangkok are in these 3 districts: Chatuchak · Watthana · Bang Kapi 870 of 4,010 records/);
});

test('the finding never cuts a tie and never focuses every area that holds the measure', () => {
  const v = n => ({value: n});
  assert.equal(topWithoutTie([v(9), v(5), v(5), v(5)]).length, 1, 'a tie at the cut leaves the cut above it');
  assert.equal(topWithoutTie([v(9), v(5), v(3)]).length, 2, 'three of three is every area: two');
  assert.equal(topWithoutTie([v(4), v(4), v(4)]).length, 0, 'all equal: no top');
  assert.equal(topWithoutTie([v(7)]).length, 1, 'one area alone is its own finding');
});

test('a district: both numbers, status and use bars, the price with its unit and dates, subdistricts, records with their status', () => {
  const {data, records} = load();
  const u = data.units.find(x => x.id === '1030');
  const p = buildDistrictProfile(u, {data, records, units: data.units});
  assert.deepEqual([u.records, u.counted, u.waiting], [306, 298, 8]);
  assert.deepEqual(p.statuses.map(s => s.records), [298, 7, 1]);
  assert.deepEqual(p.rank, {rank: 1, of: 50});
  assert.deepEqual(p.share, {value: 306, total: 4010});
  assert.equal(p.records.length, 306);
  assert.deepEqual([p.points.drawn, p.points.records - p.points.drawn], [296, 10]);
  const t = textOf(renderDistrict(p, ctxOf('th')));
  assert.match(t, /เขตจตุจักร/);
  assert.match(t, /306 รายการในบัญชีราคาประเมิน 298 ผ่านเกณฑ์นับของทะเบียนวิจัย/);
  assert.match(t, /8% ของกรุงเทพมหานคร 306 จาก 4,010 รายการ/);
  assert.match(t, /จุดอ้างอิงบนแผนที่ 296 รายการ · ตำแหน่งยังไม่ยืนยัน · ไม่แสดงจุด 10 รายการ/);
  assert.match(t, /ราคาประเมินทางราชการ ไม่ใช่ราคาตลาด/);
  assert.match(t, /บาท\/ตร\.ม\./);
  assert.match(t, /ประกาศ 1 ม\.ค\. 2562 – 25 เม\.ย\. 2567/, 'the range of the announcement dates, Buddhist era in Thai');
  const e = textOf(renderDistrict(p, ctxOf('en')));
  assert.match(e, /306 records in the appraisal list 298 pass the research register’s count rule/);
  assert.match(e, /Reference points on the map: 296 records · positions not verified · no point shown for 10 records/);
  assert.match(e, /official appraisal, not a market price 47,100 baht\/sq m Median of 305 records with a price for residential units · announced 1 Jan 2019 – 25 Apr 2024/);
  // every record of the list is labelled with its status
  const list = recordList(p.records.slice(0, 40), ctxOf('th'));
  assert.equal((list.match(/class="status-chip/g) || []).length, 40);
});

const recordView = (r, lang) => { const {data, points} = load(); return renderRecord(buildRecordProfile(r, {data, atPoint: recordsAtPoint(points, r), pointsLoaded: true}), ctxOf(lang)); };

test('a record that passes the count rule: its status, its area and where that comes from, its point called what it is', () => {
  const {records, points} = load();
  const r = records.records.filter(x => x.counted && x.at && recordsAtPoint(points, x).length === 3 && x.old.length && x.com).sort(recordOrder)[0];
  assert.ok(r, 'a counted record with a shared point, an earlier price set and a commercial row');
  const html = recordView(r, 'th'), t = textOf(html);
  assert.match(t, /รายการในบัญชีราคาประเมิน/);
  assert.match(t, /ผ่านเกณฑ์นับของทะเบียนวิจัย/);
  assert.match(html, /class="status-chip is-counted"/);
  assert.match(t, /พื้นที่ที่แผนที่ราคาประเมินของ CityMETER แสดงรายการนี้/);
  assert.match(t, /จุดอ้างอิงจากบัญชีราคาประเมิน · ตำแหน่งยังไม่ยืนยัน · ใช้ร่วมกับอีก 3 รายการ/);
  assert.match(html, /class="fact-line point-status is-unverified" data-point="unverified"/);
  assert.match(html, /<i class="legend-record is-unverified" aria-hidden="true"><\/i>/, 'the ring without a centre dot, as in the legend');
  assert.match(t, /จุดนี้เป็นจุดอ้างอิงร่วม .* ไม่ใช่ตำแหน่งของแต่ละอาคาร/);
  assert.match(t, /ราคาประเมินทางราชการ ไม่ใช่ราคาตลาด/);
  assert.match(t, /ประกาศ .* · มีผล /);
  assert.match(t, /ไม่ได้อ่านเป็นแนวโน้มราคา/);
  assert.match(t, new RegExp(`รหัสรายการ ${r.id}`));
  const e = textOf(recordView(r, 'en'));
  assert.match(e, /Passes the research register’s count rule/);
  assert.match(e, /Reference point from the appraisal list · Position not verified · shared with 3 more records/);
  assert.match(e, /official appraisal, not a market price/);
  assert.match(e, /not the position of each building/);
});

test('a record that waits: the reason, both area statements side by side, and why no point is shown', () => {
  const {records} = load();
  const c = records.records.find(x => x.cohort === 'area_conflict' && x.other && x.other.province && x.other.province !== provinceName(x.province, 'th'));
  assert.ok(c, 'an area conflict whose two statements name different provinces');
  let html = recordView(c, 'th'), t = textOf(html);
  assert.match(t, /รอตรวจ · ทะเบียนวิจัยพบข้อขัดแย้งด้านพื้นที่/);
  assert.match(html, /class="status-chip is-waiting"/);
  assert.match(t, /เขตหรืออำเภอและจังหวัดที่บัญชีราคาประเมินระบุ/);
  assert.match(t, /แผนที่ราคาประเมินของ CityMETER แสดงใน/);
  assert.match(t, /ไม่แสดงจุด · ทะเบียนวิจัยพักจุดหรือพื้นที่ของรายการนี้/);
  assert.match(html, /data-point="held"/);
  assert.doesNotMatch(html, /legend-record is-unverified/, 'no ring for a record without a drawn point');
  assert.match(textOf(recordView(c, 'en')), /Waits for a check · the research register found an area conflict .* The district and province the appraisal list states CityMETER’s appraisal map shows it in .* No point shown · the research register holds this record’s point or area/);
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
  assert.match(statusChip(meta, 'counted', 'th'), /class="status-chip is-counted"[^>]*>ผ่านเกณฑ์นับ</);
  assert.match(statusChip(meta, 'area_conflict', 'th'), /class="status-chip is-waiting"[^>]*>รอตรวจ · พื้นที่ขัดแย้ง</);
  assert.match(statusChip(meta, 'no_area', 'en'), /class="status-chip is-waiting"[^>]*>Waits · not in the area listings</);
  assert.match(statusChip(meta, 'area_conflict', 'th', {short: false}), /รอตรวจ · ทะเบียนวิจัยพบข้อขัดแย้งด้านพื้นที่/);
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
  const {data, records, points} = load();
  const u = data.units.find(x => x.id === '1030');
  const views = {
    overview: overview('en').html,
    province: overview('en', {province: 'CBI'}).html,
    waiting: overview('en', {status: 'waiting'}).html,
    district: renderDistrict(buildDistrictProfile(u, {data, records, units: data.units}), ctxOf('en')),
  };
  const pick = f => records.records.filter(f).sort(recordOrder)[0];
  for (const [name, r] of Object.entries({counted: pick(x => x.counted && x.at && x.old.length), conflict: pick(x => x.cohort === 'area_conflict' && x.other),
    noArea: pick(x => x.cohort === 'no_area'), outside: pick(x => x.point === 'outside'), queue: pick(x => x.point === 'conflict')})) {
    views[`record ${name}`] = renderRecord(buildRecordProfile(r, {data, atPoint: recordsAtPoint(points, r), pointsLoaded: true}), ctxOf('en'));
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
  assert.equal(textOf(bothNumbers({records: 8559, counted: 8060, waiting: 499}, ctxOf('en'), {short: true})), '8,559 appraisal records 8,060 pass the count rule 499 wait');
  assert.equal(textOf(bothNumbers({records: 8559, counted: 8060, waiting: 499}, ctxOf('th'), {short: true})), '8,559 รายการในบัญชีราคาประเมิน 8,060 ผ่านเกณฑ์นับ 499 รอตรวจ');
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
  assert.match(textOf(html), /8,559 รายการในบัญชีราคาประเมิน 8,060 ผ่านเกณฑ์นับของทะเบียนวิจัย/, 'the totals stay those of the filters');
});
