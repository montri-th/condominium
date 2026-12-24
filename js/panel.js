/**
 * Reading panel views as HTML strings. Pure: no DOM access, no map.
 *
 * Every actionable element carries data-action (+ data-id / data-value); the app binds one delegated handler.
 * Actions: select-unit · select-record · select-province · filter-type · filter-status · back · explore-top ·
 * clear-focus · open-charts · open-table · clear-filter · leave-province.
 *
 * Copy (the family's rule: short, in the words of the reader, pictograms and small bar charts instead of sentences,
 * one provenance line per view): รายการ is one record of the appraisal list — never a project, a building counted on
 * the ground or “a condominium of Thailand”. At the owner's request every record is shown, so every view says both
 * numbers — the records it holds and how many pass the research register's count rule — and every record carries its
 * status in words (js/model.js#COHORTS; the words come with the data, meta.status). A price is the Treasury
 * Department's official appraisal in baht per square metre with its announcement and effective dates, never a market
 * price. A point is a reference the appraisal list holds for the record id: “ตำแหน่งยังไม่ยืนยัน / position not verified”.
 *
 * Language: the text is written in the page's language here (`ctx.lang`, js/words.js); names without an English source
 * stay Thai inside an element marked lang="th" (js/words.js#keep).
 */
import {esc, num, pct, pick, dateText, dateRange, keep, nw, recordsText, recordsWord, districtWord, subdistrictWord, districtText} from './words.js';
import {provinceByCode, provinceCodeFrom, productionLink, isDrawn, COHORTS} from './model.js';
import {cueMarkup, seriesOf} from './cues.js';
import {actionBar} from './ask.js';

export {esc, num, pct};
const safeURL = value => { try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
/** A decorative pictogram of the approved subset (js/navigation.js PICTOGRAM_CONTRACT); the text carries the meaning. */
const pic = (kind, cls = '') => `<i class="${cls ? `${cls} ` : ''}pictogram pic-${esc(kind)}" aria-hidden="true"></i>`;
/** The method and its limits (one link at the end of every provenance line). */
export const METHOD_URL = 'DATA_METHOD.md';

export function link(url, label, cls = 'source-link') {
  const u = safeURL(url);
  return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a>` : '';
}

/** Metric tile with a decorative pictogram; value may be a preformatted string. `detail` is the tile's title and part
 *  of its accessible text. */
export function metricTile(value, label, kind = '', detail = '', lang = 'th') {
  const shown = typeof value === 'string' ? value : num(value, lang);
  return `<div class="metric${kind ? ` metric-${kind}` : ''}"${detail ? ` title="${esc(detail)}"` : ''}>${pic(kind || 'plain', 'metric-symbol')}<strong class="data-number">${esc(shown)}</strong><span>${esc(label)}</span>${detail ? `<span class="sr-only">${esc(detail)}</span>` : ''}</div>`;
}
export const heading = (kind, text, id = '') => `<h3${id ? ` id="${esc(id)}"` : ''}>${pic(kind)}${esc(text)}</h3>`;

export const provinceName = (code, lang = 'th') => { const p = provinceByCode(code); return (lang === 'en' ? p?.en : p?.th) || code || ''; };
/** "เขตจตุจักร" / "อำเภอเมืองเชียงใหม่" · "Chatuchak" for a district of the area index, '' without one. */
export const districtName = (a, province, lang = 'th') => districtText(a, province, lang);
/** "อำเภอสันทราย · เชียงใหม่" for a district id. */
const placeOf = (id, province, index, lang) => [districtText(id ? index?.byId.get(id) : null, province, lang), provinceName(province, lang)].filter(Boolean).join(' · ');
/** The words of a status, a point code or a class of unit as the data file carries them, in the page's language. */
const wordOf = (w, lang, short = false) => (!w ? '' : lang === 'en' ? (short && w.shortEn) || w.en : (short && w.short) || w.th);
export const statusWords = (meta, cohort, lang, short = false) => wordOf(meta?.status?.[cohort], lang, short);
export const pointWords = (meta, code, lang) => wordOf(meta?.geometry?.words?.[code], lang);
const groupName = (g, lang, short = false) => (!g ? '' : lang === 'en' ? (short && g.shortEn) || g.en : (short && g.short) || g.th);
const unitOfPrice = (meta, lang) => (lang === 'en' ? meta?.price?.unit?.shortEn || 'baht/sq m' : meta?.price?.unit?.short || 'บาท/ตร.ม.');

/** The status of a record as a chip: the words, and an outline that tells waiting from counted without colour. */
export function statusChip(meta, cohort, lang, {short = true} = {}) {
  return `<span class="status-chip is-${cohort === 'counted' ? 'counted' : 'waiting'}" data-status="${esc(cohort)}" title="${esc(statusWords(meta, cohort, lang))}">${esc(statusWords(meta, cohort, lang, short))}</span>`;
}

/* ---------- provenance ---------- */

/**
 * The provenance line every view that shows numbers ends with: dataset · source · date · boundary (each part in
 * `data-prov`, its word for screen readers), then the method link. The trend files' sources join the source part when
 * the view shows them.
 */
export function provenance(ctx = {}, boundary = '', {points = false, trend = ''} = {}) {
  const meta = ctx.meta || {}, lang = ctx.lang || 'th', t = pick(lang);
  const sources = [
    t('บัญชีราคาประเมินห้องชุด กรมธนารักษ์ ตามที่ CityMETER เก็บ', 'the Treasury Department’s appraisal price list for condominium units, as CityMETER holds it'),
    t('สถานะตามทะเบียนวิจัย CityMETER Condominium', 'statuses of the CityMETER Condominium research register'),
    points ? t('จุดอ้างอิงจากบัญชีเดียวกัน ตำแหน่งยังไม่ยืนยัน', 'reference points from the same list, positions not verified') : '',
    trend].filter(Boolean);
  const latest = meta.appraisal?.announced?.[1] || '';
  const date = [t(`อ่าน ${dateText(meta.readOn, lang)}`, `read ${dateText(meta.readOn, lang)}`), latest ? t(`ประกาศล่าสุด ${dateText(latest, lang)}`, `latest announcement ${dateText(latest, lang)}`) : ''].filter(Boolean).join(' · ');
  return `<p class="hint panel-foot provenance"><span class="prov-part" data-prov="dataset">${pic('dataset')}<span class="sr-only">${t('ชุดข้อมูล ', 'Dataset ')}</span>CityMETER Condominium</span> <span class="prov-part" data-prov="source"><span class="sr-only">${t('แหล่ง', 'Source: ')}</span>${t('จาก ', 'from ')}${esc(sources.join(' · '))}</span><span class="prov-part" data-prov="date">${pic('date')}<span class="sr-only">${t('วันที่ ', 'Date ')}</span>${esc(date)}</span><span class="prov-part" data-prov="boundary">${pic('area')}<span class="sr-only">${t('ขอบเขต ', 'Boundary ')}</span>${boundary}</span><span class="prov-part prov-method"><a href="${METHOD_URL}" target="_blank" rel="noopener">${t('วิธีนับ', 'How it is counted')}</a></span></p>`;
}

/**
 * The area's context over time (js/trend-view.js): condominiums registered with the Department of Lands by year (the
 * province's line) and people in the civil register by month — each under its own heading that says it is the area's
 * context, never a figure about the records of this page. Nothing when neither has data.
 */
export function trendSection(ctx) {
  const t = pick(ctx?.lang || 'th');
  return (ctx?.trend?.registrations ? `<section class="panel-section trend-section" id="ctx-trend" data-trend="registrations"><div class="section-heading">${heading('date', t('บริบทพื้นที่: อาคารชุดจดทะเบียนรายปี', 'Area context: condominiums registered by year'))}<span class="hint">${t('แห่ง · กรมที่ดิน', 'condominiums · Department of Lands')}</span></div><p class="hint trend-note">${t('ทะเบียนอาคารชุดของกรมที่ดิน เป็นคนละทะเบียนและคนละหน่วยกับรายการในบัญชีราคาประเมินของหน้านี้', 'The Department of Lands’ condominium register: another register and another unit than the appraisal records of this page')}</p>${ctx.trend.disagree ? `<p class="hint trend-note trend-disagree">${t(`สองแหล่งไม่ตรงกันในจังหวัดนี้: ไฟล์ทะเบียนอาคารชุดของกรมที่ดินชุดนี้ไม่มีอาคารชุดจดทะเบียนใน${provinceName(ctx.trend.disagree.province, 'th')} แต่บัญชีราคาประเมินมี ${recordsText(ctx.trend.disagree.records, 'th')} · ยังไม่ได้ตรวจสาเหตุ`, `The two sources disagree in this province: this file of the Department of Lands’ condominium register shows none registered in ${provinceName(ctx.trend.disagree.province, 'en')}, while the appraisal list holds ${recordsText(ctx.trend.disagree.records, 'en')} · the cause has not been checked`)}</p>` : ''}${ctx.trend.registrations}</section>` : '')
    + (ctx?.trend?.people ? `<section class="panel-section trend-section"${ctx?.trend?.registrations ? '' : ' id="ctx-trend"'} data-trend="people"><div class="section-heading">${heading('area', t('บริบทพื้นที่: คนรายเดือน', 'Area context: people by month'))}<span class="hint">${t('คน · ทะเบียนราษฎร', 'people · civil register')}</span></div>${ctx.trend.people}</section>` : '');
}
const trendOf = ctx => ctx?.trend?.source || '';

/* ---------- shared fragments ---------- */

/** Records per status as bars; each narrows the page to that status. The words are the data file's (meta.status). */
function statusBars(statuses, ctx, {active = '', action = true} = {}) {
  const lang = ctx.lang, t = pick(lang);
  const max = Math.max(1, ...statuses.map(s => s.records));
  const row = s => {
    const title = `${statusWords(ctx.meta, s.id, lang)} · ${recordsText(s.records, lang)}`;
    const on = active === s.id || (active === 'waiting' && s.id !== 'counted');
    const inner = `<span class="mix-label">${statusChip(ctx.meta, s.id, lang)}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill size-fill" style="width:${s.records ? Math.max(3, Math.round((s.records / max) * 100)) : 0}%"></span></span>
      <span class="mix-value data-number">${num(s.records, lang)}</span>`;
    return action && s.records
      ? `<li><button type="button" class="mix-row${on ? ' is-selected' : ''}" data-action="filter-status" data-value="${esc(s.id)}" aria-pressed="${on}" title="${esc(title)} (${t('ดูเฉพาะสถานะนี้', 'show this status only')})">${inner}</button></li>`
      : `<li title="${esc(title)}">${inner}<span class="sr-only">${esc(title)}</span></li>`;
  };
  return `<ul class="mix-list status-list" aria-label="${t('สถานะของรายการ', 'Status of the records')}">${statuses.map(row).join('')}</ul>`;
}

/** Records per use group in the group's series colour + shape cue; each filters the measure to that group. */
function groupBars(groups, ctx, {active = '', action = true} = {}) {
  const lang = ctx.lang, t = pick(lang);
  const list = groups.filter(g => g.records > 0);
  if (!list.length) return `<p class="hint">${t('ไม่มีรายการ', 'No record')}</p>`;
  const max = Math.max(1, ...list.map(g => g.records));
  const row = g => {
    const series = seriesOf(g.id), title = `${groupName(g, lang)} · ${recordsText(g.records, lang)}`;
    const inner = `<span class="mix-label">${cueMarkup(series)}${esc(groupName(g, lang, true))}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill category-${series}" style="width:${Math.max(3, Math.round((g.records / max) * 100))}%"></span></span>
      <span class="mix-value data-number">${num(g.records, lang)}</span>`;
    return action
      ? `<li><button type="button" class="mix-row${active === g.id ? ' is-selected' : ''}" data-action="filter-type" data-value="${esc(g.id)}" aria-pressed="${active === g.id}" title="${esc(title)} (${t('ดูเฉพาะกลุ่มนี้', 'show this group only')})">${inner}</button></li>`
      : `<li title="${esc(title)}">${inner}<span class="sr-only">${esc(title)}</span></li>`;
  };
  return `<ul class="mix-list" aria-label="${t('การใช้ตามบัญชีราคาประเมิน (รายการ)', 'Use as the appraisal list states it (records)')}">${list.map(row).join('')}</ul>`;
}

/** Baht per square metre, grouped: "52,000". */
const baht = (v, lang) => num(v, lang);

/**
 * The appraisal price of an area: the median of its records' own medians for residential units (from the minimum
 * number of records up), with n and the range of the announcement dates. Never a market price.
 */
function priceSection(price, ctx) {
  const lang = ctx.lang, t = pick(lang), unit = unitOfPrice(ctx.meta, lang);
  if (!price || !price.n) return '';
  const min = ctx.meta?.price?.minRecords || 5;
  const dates = dateRange(price.from, price.to, lang);
  const body = price.median != null
    ? `<p class="price-line"><strong class="data-number">${baht(price.median, lang)}</strong> <span class="price-unit">${esc(unit)}</span></p>
       <p class="hint">${t(`ค่ากลางของ ${recordsText(price.n, lang)}ที่มีราคาห้องชุดพักอาศัย`, `Median of ${recordsText(price.n, lang)} with a price for residential units`)}${dates ? ` · ${t('ประกาศ', 'announced')} ${esc(dates)}` : ''}${price.undated ? ` · ${t(`ไม่ระบุวันประกาศ ${num(price.undated, lang)} รายการ`, `${num(price.undated, lang)} without an announcement date`)}` : ''}</p>`
    : `<p class="hint">${t(`มีราคาห้องชุดพักอาศัย ${recordsText(price.n, lang)} น้อยกว่า ${num(min, lang)} รายการ จึงไม่แสดงค่ากลาง`, `${recordsText(price.n, lang)} with a price for residential units: fewer than ${num(min, lang)}, so no median is shown`)}</p>`;
  return `<section class="panel-section price-section"><div class="section-heading">${heading('fee', t('ราคาประเมินห้องชุดพักอาศัย', 'Appraisal price of residential units'))}<span class="hint">${t('ราคาประเมินทางราชการ ไม่ใช่ราคาตลาด', 'official appraisal, not a market price')}</span></div>${body}</section>`;
}

/** Records: name, then floors · use group · status (a waiting record) · place. */
export function recordList(records, ctx, {showPlace = true} = {}) {
  const lang = ctx.lang, t = pick(lang), index = ctx.index;
  return `<ul class="outlet-list record-list">${records.map(r => {
    const floors = r.floors == null ? t('ไม่ระบุจำนวนชั้น', 'floors not stated') : t(`${num(r.floors, lang)} ชั้น`, `${num(r.floors, lang)} ${r.floors === 1 ? 'floor' : 'floors'}`);
    const meta = [floors, groupName(r.group, lang, true), showPlace ? placeOf(r.district, r.province, index, lang) : ''].filter(Boolean).map(esc).join(' · ');
    const sub = showPlace || !r.sub ? '' : ` · ${keep(r.sub.name, lang)}`;
    return `<li><button type="button" class="brand-row" data-action="select-record" data-id="${esc(r.id)}">${cueMarkup(seriesOf(r.group?.id), {className: 'row-cue'})}<span class="row-text"><strong>${keep(r.name, lang)}</strong><span class="row-meta">${meta}${sub}</span>${statusChip(ctx.meta, r.cohort, lang)}</span></button></li>`;
  }).join('')}</ul>`;
}

/** "ดูทั้งหมด 1,234 รายการ" under a shortened list (opens the table). */
export const moreButton = (count, lang = 'th') => `<p class="list-more"><button type="button" class="link-button" data-action="open-table">${pick(lang)(`ดูทั้งหมด ${recordsText(count, lang)}`, `See all ${recordsText(count, lang)}`)}</button></p>`;

/** Ranked rows with a bar (districts in the measure's colour). */
function rankRows(list, ctx, {action, label, sub = () => '', limit = 10}) {
  const lang = ctx.lang, t = pick(lang);
  const top = list.filter(x => x.value > 0).slice(0, limit);
  if (!top.length) return '';
  const max = Math.max(1, ...top.map(x => x.value));
  return `<ol class="rank-list">${top.map((x, i) => `<li><button type="button" class="rank-row" data-action="${esc(action)}" data-id="${esc(x.id)}" aria-label="${esc(t(`อันดับ ${i + 1} ${label(x)} ${recordsText(x.value, lang)} ${sub(x)}`, `Rank ${i + 1}, ${label(x)}, ${recordsText(x.value, lang)}, ${sub(x)}`))}">
      <span class="rank-index data-number" aria-hidden="true">${i + 1}</span>
      <span class="rank-name">${esc(label(x))}<small>${esc(sub(x))}</small></span>
      <span class="rank-track" aria-hidden="true"><span class="rank-fill size-fill" style="width:${Math.max(3, Math.round((x.value / max) * 100))}%"></span></span>
      <span class="rank-value data-number" aria-hidden="true">${num(x.value, lang)}</span></button></li>`).join('')}</ol>`;
}

/** How the records of a view stand on the map: the drawn reference points (none verified) and those without one. */
function pointLine(p, ctx) {
  if (!p) return '';
  const lang = ctx.lang, t = pick(lang);
  const hidden = p.records - p.drawn;
  return `<p class="fact-line point-line" title="${esc(t('จุดอ้างอิงที่บัญชีราคาประเมินเก็บไว้กับรหัสรายการ ทะเบียนวิจัยยังไม่ได้ยืนยันตำแหน่งใดเลย', 'The reference point the appraisal list holds for the record id; the research register has verified no position'))}">${pic('maps', 'fact-icon')}${t(`จุดอ้างอิงบนแผนที่ ${recordsText(p.drawn, lang)} · ตำแหน่งยังไม่ยืนยัน`, `Reference points on the map: ${recordsText(p.drawn, lang)} · positions not verified`)}${hidden ? ` · ${t(`ไม่แสดงจุด ${recordsText(hidden, lang)}`, `no point shown for ${recordsText(hidden, lang)}`)}` : ''}</p>`;
}

/* ---------- search ---------- */

/** What the search found, above the overview (the measure stays the filters'). */
export function searchBlock(r, ctx) {
  if (!r) return '';
  const lang = ctx.lang, t = pick(lang);
  const total = r.provinces.length + r.unitCount + (r.recordCount || 0);
  const chips = [
    ...r.provinces.map(p => `<button type="button" class="fact-chip" data-action="select-province" data-id="${esc(p.code)}">${pic('province')}${esc(lang === 'en' ? p.en : p.th)}</button>`),
    ...r.units.map(u => `<button type="button" class="fact-chip" data-action="select-unit" data-id="${esc(u.id)}">${pic('area')}${esc(districtText(u, u.province, lang))} · ${esc(provinceName(u.province, lang))}</button>`),
  ].join('');
  const records = r.records === null
    ? `<p class="hint">${t('กำลังโหลดรายการเพื่อค้นหา', 'Loading the records to search')}</p>`
    : r.records.length ? `<div class="section-heading">${heading('building', t('รายการ', 'Records'))}<span class="hint">${recordsText(r.recordCount, lang)}</span></div>${recordList(r.records, ctx)}${r.recordCount > r.records.length ? moreButton(r.recordCount, lang) : ''}` : '';
  return `<section class="panel-section search-results" aria-label="${t('ผลค้นหา', 'Search results')}"><div class="section-heading">${heading('ai', t(`ผลค้นหา “${r.query}”`, `Results for “${r.query}”`))}<span class="hint">${total ? t(`พบ ${num(total, lang)}`, `${num(total, lang)} found`) : t('ไม่พบ', 'Nothing found')}</span></div>
    ${chips ? `<div class="fact-chips">${chips}</div>` : ''}${records}
    ${total || r.records === null ? '' : `<div class="aha-actions"><button type="button" class="btn quiet" data-action="clear-filter" data-id="search">${t('ล้างคำค้นหา', 'Clear the search')}</button></div>`}</section>`;
}

/* ---------- Aha ---------- */

/** The two numbers of every view, side by side: the records of the appraisal list and those that pass the count rule.
 *  `short` (the phone dock) adds how many wait and uses the short words, so the first screen says all three. */
export function bothNumbers(summary, ctx, {where = '', short = false} = {}) {
  const lang = ctx.lang, t = pick(lang), n = v => `<strong class="data-number">${num(v, lang)}</strong>`;
  if (short) {
    return `<span class="both-numbers is-short"><span class="both-all"><strong class="aha-number data-number">${num(summary.records, lang)}</strong>&nbsp;${t('รายการในบัญชีราคาประเมิน', summary.records === 1 ? 'appraisal record' : 'appraisal records')}</span> <span class="both-pass">${n(summary.counted)}&nbsp;${t('ผ่านเกณฑ์นับ', summary.counted === 1 ? 'passes the count rule' : 'pass the count rule')}</span> <span class="both-wait">${n(summary.waiting)}&nbsp;${t('รอตรวจ', summary.waiting === 1 ? 'waits' : 'wait')}</span></span>`;
  }
  return `<span class="both-numbers">${where ? `<span class="both-where">${esc(where)}</span> ` : ''}<span class="both-all"><strong class="aha-number data-number">${num(summary.records, lang)}</strong> ${t('รายการในบัญชีราคาประเมิน', recordsWord(summary.records, lang) + ' in the appraisal list')}</span> <span class="both-pass">${n(summary.counted)} ${t('ผ่านเกณฑ์นับของทะเบียนวิจัย', summary.counted === 1 ? 'passes the research register’s count rule' : 'pass the research register’s count rule')}</span></span>`;
}

/** The waiting records of a view by reason, in words. */
function waitingLine(statuses, ctx) {
  const lang = ctx.lang, t = pick(lang);
  const waiting = statuses.filter(s => s.id !== 'counted' && s.records > 0);
  const total = waiting.reduce((n, s) => n + s.records, 0);
  if (!total) return `<p class="aha-secondary">${t('ไม่มีรายการรอตรวจในมุมมองนี้', 'No record waits for a check in this view')}</p>`;
  return `<p class="aha-secondary">${pic('tutor')}${t(`รอตรวจ ${recordsText(total, lang)}`, `${recordsText(total, lang)} ${total === 1 ? 'waits' : 'wait'} for a check`)}: ${waiting.map(s => `${esc(statusWords(ctx.meta, s.id, lang, true).replace(/^(รอตรวจ|Waits) · /, ''))} ${nw(`<span class="data-number">${num(s.records, lang)}</span>`)}`).join(' · ')}</p>`;
}

/** Provinces where the list holds no record under the filters (measured zero of this list). */
function zeroLine(insight, ctx) {
  if (!insight.zero?.length) return '';
  const lang = ctx.lang, t = pick(lang);
  return `<p class="aha-secondary" title="${esc(t('บัญชีราคาประเมินไม่มีรายการในจังหวัดเหล่านี้ตามตัวกรอง ไม่ได้แปลว่าไม่มีอาคารชุด', 'The appraisal list holds no record in these provinces under the filters; that does not mean there is no condominium'))}">${pic('province')}${nw(t(`ไม่มีรายการ ${num(insight.zero.length, lang)} จังหวัด`, `No record in ${num(insight.zero.length, lang)} provinces`))}</p>`;
}

/** The first block of the overview: both numbers as the headline, then where the records concentrate. */
export function ahaBlock({insight, overview, focusMode = 'auto', ctx}) {
  const lang = ctx.lang, t = pick(lang), summary = overview.summary, province = overview.province;
  const label = t('ข้อค้นพบ', 'Finding'), first = t('ข้อค้นพบแรก', 'First finding');
  if (!summary.records) {
    return `<section class="aha" aria-label="${label}"><p class="eyebrow">${first}</p><h2>${t('ไม่พบรายการตามตัวกรองนี้', 'No record under these filters')}</h2>
      <div class="aha-actions"><button type="button" data-action="clear-filter" data-id="all" class="btn">${t('ล้างตัวกรอง', 'Clear filters')}</button>${province ? `<button type="button" class="btn quiet" data-action="leave-province">${t('ดูทั้งประเทศ', 'See the whole country')}</button>` : ''}</div></section>`;
  }
  const head = `<p class="eyebrow">${first}</p><h2>${bothNumbers(summary, ctx, {where: province ? provinceName(province, lang) : ''})}</h2>`;
  const items = insight.items || [];
  let finding = '', actions = '';
  if (items.length && insight.mode === 'province') {
    const names = items.map(x => `<button type="button" class="link-button" data-action="select-unit" data-id="${esc(x.id)}">${esc(districtText(ctx.index?.byId.get(x.id) || x, province, lang))}</button>`).join(' · ');
    finding = `<p class="aha-copy">${nw(`<strong class="data-number">${pct(insight.value, insight.total)}</strong>`)} ${t(`ของรายการใน${provinceName(province, lang)} อยู่ใน ${num(items.length, lang)} ${districtWord(province, lang)}นี้`, `of the records in ${provinceName(province, lang)} are in ${items.length === 1 ? 'this district' : `these ${num(items.length, lang)} districts`}`)}: ${names}<br>${nw(`<strong class="data-number">${num(insight.value, lang)}</strong> ${t('จาก', 'of')} ${recordsText(insight.total, lang)}`)}</p>`;
    actions = `<button type="button" data-action="open-charts" class="btn quiet" data-value="districts">${t(`เปรียบเทียบ${districtWord(province, lang)}`, 'Compare districts')}</button>`;
  } else if (items.length) {
    const names = items.map(p => `<button type="button" class="link-button" data-action="select-province" data-id="${esc(p.code)}">${esc(provinceName(p.code, lang))}</button>`).join(' · ');
    finding = `<p class="aha-copy">${nw(`<strong class="data-number">${pct(insight.value, insight.total)}</strong>`)} ${t(`ของรายการ อยู่ใน ${num(items.length, lang)} จังหวัดนี้`, `of the records are in ${items.length === 1 ? 'this province' : `these ${num(items.length, lang)} provinces`}`)}: ${names}<br>${nw(`<strong class="data-number">${num(insight.value, lang)}</strong> ${t('จาก', 'of')} ${recordsText(insight.total, lang)}`)}</p>`;
    actions = (focusMode === 'auto'
      ? `<button type="button" data-action="clear-focus" class="btn">${t('ดูทุกจังหวัดเท่ากัน', 'Every province alike')}</button>`
      : `<button type="button" data-action="explore-top" class="btn primary">${t(`โฟกัส ${num(items.length, lang)} จังหวัดนี้`, `Focus on ${items.length === 1 ? 'this province' : `these ${num(items.length, lang)} provinces`}`)}</button>`)
      + `<button type="button" data-action="open-charts" class="btn quiet">${t('เปรียบเทียบจังหวัด', 'Compare provinces')}</button>`;
  } else {
    actions = `<button type="button" data-action="open-charts" class="btn quiet">${t('เปรียบเทียบ', 'Compare')}</button>`;
  }
  const unitNote = `<p class="aha-note">${t('รายการคือระเบียนในบัญชีราคาประเมินห้องชุดของกรมธนารักษ์ หนึ่งโครงการอาจมีหลายรายการ ไม่ใช่จำนวนอาคารชุดที่สำรวจในพื้นที่จริง แสดงทุกรายการ รวมรายการที่ทะเบียนวิจัยยังตรวจไม่เสร็จ',
    'A record is one entry of the Treasury Department’s appraisal price list for condominium units; one project may have several, and it is not a count of condominiums surveyed on the ground. Every record is shown, including those the research register has not finished checking.')}</p>`;
  return `<section class="aha${focusMode === 'auto' && insight.mode !== 'province' ? ' is-auto' : ''}" aria-label="${label}">${head}${finding}${waitingLine(overview.statuses, ctx)}${insight.mode === 'province' ? '' : zeroLine(insight, ctx)}${unitNote}
      <div class="aha-actions">${actions}</div></section>`;
}

/* ---------- Overview ---------- */

/** Provinces ranked by the measure (the national overview), in the map's ramp colour. */
function provinceBlock(provinces, ctx, fillOf) {
  if (provinces.length < 2) return '';
  const lang = ctx.lang, t = pick(lang);
  const row = p => `<li><button type="button" class="province-row" data-action="select-province" data-id="${esc(p.code)}" aria-label="${esc(t(`${provinceName(p.code, lang)} ${recordsText(p.value, lang)} ผ่านเกณฑ์นับ ${num(p.counted, lang)} กดเพื่อดูจังหวัด`, `${provinceName(p.code, lang)}, ${recordsText(p.value, lang)}, ${num(p.counted, lang)} pass the count rule, select to view the province`))}"><i class="province-swatch" style="background:${esc(fillOf(p.code))}" aria-hidden="true"></i><span class="province-name">${esc(provinceName(p.code, lang))}</span><span class="province-count data-number">${num(p.value, lang)}<small>${esc(recordsWord(p.value, lang))}</small></span></button></li>`;
  const shown = provinces.slice(0, 8), rest = provinces.slice(8);
  return `<section class="panel-section" aria-labelledby="province-title">
    <div class="section-heading">${heading('province', t('จังหวัดที่มีรายการมากที่สุด', 'Provinces with the most records'), 'province-title')}<span class="hint">${t(`${num(provinces.length, lang)} จังหวัด`, `${num(provinces.length, lang)} provinces`)}</span></div>
    <ul class="province-list">${shown.map(row).join('')}</ul>
    ${rest.length ? `<details class="more-provinces"><summary>${t(`อีก ${num(rest.length, lang)} จังหวัด`, `${num(rest.length, lang)} more provinces`)}</summary><ul class="province-list">${rest.map(row).join('')}</ul></details>` : ''}</section>`;
}

/**
 * The overview of Thailand or of the province of the จังหวัด filter. focusMode: 'auto' (the Aha's provinces carry the
 * focus stroke) · 'none' (every province alike).
 */
export function renderOverview({insight, overview, focusMode = 'auto', fillOf = () => '', ctx = {}, search = null}) {
  const lang = ctx.lang || 'th', t = pick(lang), s = overview.summary, province = overview.province;
  const aha = ahaBlock({insight, overview, focusMode, ctx});
  const word = province ? districtWord(province, lang) : t('เขต·อำเภอ', 'districts');
  const share = province && insight.nationalTotal ? metricTile(pct(insight.total, insight.nationalTotal), t('ของทั้งประเทศ', 'of the country'), 'compare', `${num(insight.total, lang)} ${t('จาก', 'of')} ${recordsText(insight.nationalTotal, lang)}`, lang) : '';
  const metrics = `<section class="metrics" aria-label="${t('ตัวเลขรวมของข้อมูลที่เลือก', 'Totals of the selection')}">
    ${metricTile(s.records, t('รายการ', recordsWord(s.records, 'en')), 'dataset', t('รายการในบัญชีราคาประเมินตามตัวกรอง', 'Records in the appraisal list under the filters'), lang)}
    ${metricTile(s.counted, t('ผ่านเกณฑ์นับ', 'pass the count rule'), 'programme', t('รายการที่ผ่านเกณฑ์นับของทะเบียนวิจัย', 'Records that pass the research register’s count rule'), lang)}
    ${metricTile(s.waiting, t('รอตรวจ', 'wait for a check'), 'tutor', t('รายการที่ทะเบียนวิจัยยังตรวจไม่เสร็จ', 'Records the research register has not finished checking'), lang)}
    ${province ? share || metricTile(s.districts, word, 'area', '', lang) : metricTile(s.provinces, t('จังหวัด', s.provinces === 1 ? 'province' : 'provinces'), 'province', t('จังหวัดที่บัญชีมีรายการ', 'Provinces where the list holds a record'), lang)}
  </section>`;
  const rank = province && overview.rank ? `<p class="rank-line">${pic('rank')}${t(`อันดับ ${num(overview.rank.rank, lang)} จาก ${num(overview.rank.of, lang)} จังหวัดที่มีรายการ`, `Rank ${num(overview.rank.rank, lang)} of ${num(overview.rank.of, lang)} provinces with a record`)}</p>` : '';
  const statuses = `<section class="panel-section"><div class="section-heading">${heading('programme', t('สถานะของรายการ', 'Status of the records'))}<span class="hint">${t('รายการ', 'records')}</span></div>${statusBars(overview.statuses, ctx, {active: overview.status})}</section>`;
  const groups = s.records ? `<section class="panel-section"><div class="section-heading">${heading('segment', t('การใช้ตามบัญชี', 'Use as the list states it'))}<span class="hint">${t('รายการ', 'records')}</span></div>${groupBars(overview.groups, ctx, {active: overview.type})}</section>` : '';
  let ranking = '';
  if (!province) ranking = provinceBlock(overview.provinces || [], ctx, fillOf);
  else if (overview.districts?.length) {
    ranking = `<section class="panel-section"><div class="section-heading">${heading('area', t(`${word}ที่มีรายการมากที่สุด`, 'Districts with the most records'))}<span class="hint" data-count="districts">${t(`${num(overview.districts.length, lang)} ${word}`, `${num(overview.districts.length, lang)} districts`)}</span></div>
      ${rankRows(overview.districts, ctx, {action: 'select-unit', label: x => districtText(ctx.index?.byId.get(x.id) || x, province, lang), sub: x => t(`ผ่านเกณฑ์นับ ${num(x.counted, lang)}`, `${num(x.counted, lang)} pass the count rule`), limit: 10})}</section>`;
  }
  const place = province ? provinceName(province, lang) : t('ประเทศไทย', 'Thailand');
  return `${searchBlock(search, ctx)}${aha}${metrics}${rank}${statuses}${groups}${priceSection(overview.price, ctx)}${ranking}
    ${pointLine(overview.points, ctx)}
    ${actionBar({kind: 'overview', province: province ? place : ''}, lang)}
    ${trendSection(ctx)}
    ${provenance(ctx, esc(`${place} · ${t('จังหวัดและอำเภอตามขอบเขตของ CityMETER', 'provinces and districts by CityMETER’s boundaries')}`), {points: Boolean(overview.points?.drawn), trend: trendOf(ctx)})}`;
}

/* ---------- District ---------- */

/** Records per subdistrict of a district (the records of the count rule; a waiting record has none). */
function subdistrictSection(list, province, ctx) {
  if (!list?.length) return '';
  const lang = ctx.lang, t = pick(lang), word = subdistrictWord(province, lang);
  const max = Math.max(1, ...list.map(s => s.records));
  const row = s => {
    const name = s.code ? keep(s.name, lang) : esc(t(`ไม่ระบุ${word} (รายการรอตรวจ)`, 'no subdistrict stated (waiting records)'));
    return `<li title="${esc(recordsText(s.records, lang))}"><span class="mix-label">${name}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill size-fill" style="width:${Math.max(3, Math.round((s.records / max) * 100))}%"></span></span>
      <span class="mix-value data-number">${num(s.records, lang)}</span></li>`;
  };
  const shown = list.slice(0, 10), rest = list.slice(10);
  return `<section class="panel-section"><div class="section-heading">${heading('area', lang === 'en' ? 'Subdistricts' : word)}<span class="hint">${t('รายการ', 'records')}</span></div>
    <ul class="mix-list subdistrict-list" aria-label="${esc(t(`รายการต่อ${word}`, 'Records per subdistrict'))}">${shown.map(row).join('')}</ul>
    ${rest.length ? `<details class="more-records"><summary>${t(`อีก ${num(rest.length, lang)} ${word}`, `${num(rest.length, lang)} more subdistricts`)}</summary><ul class="mix-list subdistrict-list">${rest.map(row).join('')}</ul></details>` : ''}</section>`;
}

export function renderDistrict(p, ctx = {}) {
  if (!p) return '';
  const lang = ctx.lang || 'th', t = pick(lang), u = p.unit;
  const area = ctx.index?.byId.get(u.id) || u;
  const name = districtText(area, u.province, lang);
  const records = p.records === null ? `<section class="panel-section"><p class="hint">${t('กำลังโหลดรายการ', 'Loading the records')}</p></section>`
    : p.records.length ? `<section class="panel-section"><div class="section-heading">${heading('building', t('รายการ', 'Records'))}<span class="hint">${t('ชั้นมากก่อน', 'most floors first')}</span></div>${recordList(p.records.slice(0, 15), ctx, {showPlace: false})}${p.records.length > 15 ? moreButton(p.records.length, lang) : ''}</section>` : '';
  const summary = {records: u.records, counted: u.counted};
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${t('กลับ', 'Back')}</button>
      <div class="identity">${pic('area', 'identity-pic')}<div>
        <p class="eyebrow">${esc(lang === 'en' ? 'District' : districtWord(u.province))} · <button type="button" class="link-button" data-action="select-province" data-id="${esc(u.province)}">${esc(provinceName(u.province, lang))}</button></p>
        <h2>${keep(name, lang)}</h2>${lang === 'en' ? `<p class="subtle" lang="th">${esc(districtText(area, u.province, 'th'))}</p>` : area.nameEn ? `<p class="subtle">${esc(area.nameEn)}</p>` : ''}</div></div>
      <p class="both-line">${bothNumbers(summary, ctx)}</p>
      <div class="metrics compact">${metricTile(u.records, t('รายการ', recordsWord(u.records, 'en')), 'dataset', '', lang)}${metricTile(u.counted, t('ผ่านเกณฑ์นับ', 'pass the count rule'), 'programme', '', lang)}${metricTile(pct(p.share.value, p.share.total), t(`ของ${provinceName(u.province, lang)}`, `of ${provinceName(u.province, lang)}`), 'compare', `${num(p.share.value, lang)} ${t('จาก', 'of')} ${recordsText(p.share.total, lang)}`, lang)}</div>
      ${p.rank ? `<p class="rank-line">${pic('rank')}${t(`อันดับ ${num(p.rank.rank, lang)} จาก ${num(p.rank.of, lang)} ${districtWord(u.province)}ที่มีรายการในจังหวัด`, `Rank ${num(p.rank.rank, lang)} of ${num(p.rank.of, lang)} districts with a record in the province`)}</p>` : ''}
      ${pointLine(p.points, ctx)}
      ${actionBar({kind: 'district', area: {place: districtText(area, u.province, 'th'), placeEn: area.nameEn || '', province: provinceName(u.province, 'th'), provinceEn: provinceName(u.province, 'en')}}, lang)}
      <div class="detail-actions">${link(productionLink({province: u.province, district: u.id}), t('ดูใน CityMETER', 'Open in CityMETER'), 'btn quiet source-link')}</div>
    </section>
    <section class="panel-section"><div class="section-heading">${heading('programme', t('สถานะของรายการ', 'Status of the records'))}<span class="hint">${t('รายการ', 'records')}</span></div>${statusBars(p.statuses, ctx, {active: p.status})}</section>
    <section class="panel-section"><div class="section-heading">${heading('segment', t('การใช้ตามบัญชี', 'Use as the list states it'))}<span class="hint">${t('รายการ', 'records')}</span></div>${groupBars(p.groups, ctx, {active: p.type})}</section>
    ${priceSection(p.price, ctx)}
    ${subdistrictSection(p.subdistricts, u.province, ctx)}
    ${records}
    ${trendSection(ctx)}
    ${provenance(ctx, `${keep(name, lang)} · ${esc(provinceName(u.province, lang))} · ${esc(t('ขอบเขตของ CityMETER', 'CityMETER’s boundaries'))}`, {points: Boolean(p.points?.drawn), trend: trendOf(ctx)})}`;
}

/* ---------- Appraisal record ---------- */

/** One range of appraisal prices: lowest – highest (one value when both are equal), the unit said once per table. */
const range = (s, lang) => (s.min === s.max ? baht(s.min, lang) : `${baht(s.min, lang)} – ${baht(s.max, lang)}`);

/** The appraisal prices of a record: the set of the latest effective date by class of unit, then the earlier sets. */
function recordPrices(r, ctx) {
  const lang = ctx.lang, t = pick(lang), meta = ctx.meta || {}, unit = unitOfPrice(meta, lang);
  const cls = k => wordOf(meta.floorClasses?.[k], lang);
  const rows = [['residential', r.res], ['nonresidential', r.com], ['parking', r.park]].filter(([, s]) => s);
  const dates = [r.announced ? t(`ประกาศ ${dateText(r.announced, lang)}`, `announced ${dateText(r.announced, lang)}`) : t('ไม่ระบุวันประกาศ', 'no announcement date'),
    r.effective ? t(`มีผล ${dateText(r.effective, lang)}`, `effective ${dateText(r.effective, lang)}`) : t('ไม่ระบุวันที่มีผล', 'no effective date')].join(' · ');
  const current = rows.length
    ? `<table class="price-table"><caption class="sr-only">${esc(t('ราคาประเมินตามประเภทห้องชุด ชุดที่มีผลล่าสุด', 'Appraisal prices by class of unit, the set of the latest effective date'))}</caption>
        <thead><tr><th scope="col">${t('ประเภทห้องชุด', 'Class of unit')}</th><th scope="col" class="num">${esc(unit)}</th><th scope="col" class="num">${t('ค่ากลาง', 'Median')}</th><th scope="col" class="num">${t('แถวราคา', 'Price rows')}</th></tr></thead>
        <tbody>${rows.map(([k, s]) => `<tr><th scope="row">${esc(cls(k))}</th><td class="num"><span class="data-number">${range(s, lang)}</span></td><td class="num"><span class="data-number">${s.median != null ? baht(s.median, lang) : '—'}</span></td><td class="num"><span class="data-number">${num(s.n, lang)}</span></td></tr>`).join('')}</tbody></table>`
    : `<p class="hint">${t('ชุดที่มีผลล่าสุดไม่มีแถวราคาของห้องชุดที่ใช้ได้', 'The set of the latest effective date has no usable price row')}</p>`;
  const old = r.old?.length
    ? `<details class="source-details price-old"><summary>${t(`ราคาห้องชุดพักอาศัยตามวันที่มีผลก่อนหน้า (${num(r.old.length, lang)} ชุด)`, `Residential prices under earlier effective dates (${num(r.old.length, lang)} ${r.old.length === 1 ? 'set' : 'sets'})`)}</summary>
        <table class="price-table"><thead><tr><th scope="col">${t('มีผล', 'Effective')}</th><th scope="col" class="num">${esc(unit)}</th><th scope="col" class="num">${t('ค่ากลาง', 'Median')}</th><th scope="col" class="num">${t('แถวราคา', 'Price rows')}</th></tr></thead>
        <tbody>${r.old.map(s => `<tr><th scope="row">${esc(s.effective ? dateText(s.effective, lang) : t('ไม่ระบุวันที่', 'no date'))}</th><td class="num"><span class="data-number">${range(s, lang)}</span></td><td class="num"><span class="data-number">${baht(s.median, lang)}</span></td><td class="num"><span class="data-number">${num(s.n, lang)}</span></td></tr>`).join('')}</tbody></table>
        <p class="hint">${t('แต่ละชุดคือแถวราคาที่บัญชีเก็บไว้ภายใต้วันที่มีผลนั้น แสดงตามที่บัญชีระบุ ไม่ได้อ่านเป็นแนวโน้มราคา', 'Each set is the price rows the list holds under that effective date, shown as the list states them and not read as a price trend')}</p></details>` : '';
  return `<section class="panel-section price-section"><div class="section-heading">${heading('fee', t('ราคาประเมินห้องชุด', 'Appraisal prices of the units'))}<span class="hint">${t('ราคาประเมินทางราชการ ไม่ใช่ราคาตลาด', 'official appraisal, not a market price')}</span></div>
    <p class="fact-line">${pic('date', 'fact-icon')}${esc(dates)}</p>${current}${old}</section>`;
}

/** Where the page shows a record, and the other area statement when the two differ. */
function areaFacts(r, ctx) {
  const lang = ctx.lang, t = pick(lang), index = ctx.index;
  const area = r.district ? index?.byId.get(r.district) : null;
  const shown = [r.sub ? `${lang === 'en' ? '' : subdistrictWord(r.province)}${r.sub.name}` : '', districtText(area, r.province, lang), provinceName(r.province, lang)].filter(Boolean);
  const basis = wordOf(ctx.meta?.area?.basis?.[r.basis], lang);
  const rows = [`<dt>${t('พื้นที่ที่หน้านี้แสดง', 'Shown in')}</dt><dd>${shown.map(x => keep(x, lang)).join(' · ')}<br><span class="hint">${esc(basis)}</span></dd>`];
  if (r.other) {
    // The other statement as its source labels it: the province and the district read in English where the area index
    // knows that exact official name; a subdistrict's name stays as written.
    const code = provinceCodeFrom(r.other.province);
    const d = code ? index?.areas.find(a => a.province === code && a.name === r.other.district) : null;
    const words = [r.other.sub ? `${lang === 'en' ? '' : subdistrictWord(code)}${r.other.sub}` : '', d ? districtText(d, code, lang) : r.other.district, code ? provinceName(code, lang) : r.other.province].filter(Boolean);
    const who = r.other.from === 'list' ? t('บัญชีราคาประเมินระบุ', 'The appraisal list states') : t('แผนที่ราคาประเมินของ CityMETER แสดงใน', 'CityMETER’s appraisal map shows it in');
    rows.push(`<dt>${esc(who)}</dt><dd>${words.map(x => keep(x, lang)).join(' · ')}</dd>`);
  } else if (r.cohort === 'no_area') {
    rows.push(`<dt>${t('แผนที่ราคาประเมินของ CityMETER', 'CityMETER’s appraisal map')}</dt><dd>${t('ไม่พบรายการนี้ในรายการรายพื้นที่ที่ทะเบียนวิจัยอ่าน', 'This record is not in the area listings the research register read')}</dd>`);
  }
  return `<dl class="facts compact-facts area-facts">${rows.join('')}</dl>`;
}
export function renderRecord(p, ctx = {}) {
  if (!p) return '';
  const lang = ctx.lang || 'th', t = pick(lang), r = p.record, meta = ctx.meta || {}, index = ctx.index;
  const area = r.district ? index?.byId.get(r.district) : null;
  const place = [districtText(area, r.province, lang), provinceName(r.province, lang)].filter(Boolean).join(' · ');
  const floors = r.floors == null ? metricTile('—', t('ชั้น', 'floors'), 'level', t('บัญชีไม่ระบุจำนวนชั้น', 'The list states no number of floors'), lang)
    : metricTile(r.floors, t('ชั้น', r.floors === 1 ? 'floor' : 'floors'), 'level', t('จำนวนชั้นตามที่บัญชีระบุ', 'Floors as the list states'), lang);
  const buildings = r.buildings == null ? metricTile('—', t('อาคาร', 'buildings'), 'building', t('บัญชีไม่ระบุจำนวนอาคาร', 'The list states no number of buildings'), lang)
    : metricTile(r.buildings, t('อาคาร', r.buildings === 1 ? 'building' : 'buildings'), 'building', t('จำนวนอาคารตามที่บัญชีระบุ', 'Buildings as the list states'), lang);
  // The other records at the same point: separate records, each opens on its own.
  const SHARED_ROWS = 12;
  const sharedRows = p.atPoint || [];
  const shared = sharedRows.length ? `<section class="panel-section"><div class="section-heading">${heading('maps', t('รายการที่ใช้จุดอ้างอิงเดียวกัน', 'Records at the same reference point'))}<span class="hint">${recordsText(sharedRows.length, lang)}</span></div>
    <p class="hint">${t('จุดนี้เป็นจุดอ้างอิงร่วม มักเป็นอาคารหรือเฟสของโครงการเดียวกันที่จดเป็นคนละรายการ ไม่ใช่ตำแหน่งของแต่ละอาคาร', 'This is a shared reference point — often the buildings or phases of one project registered as separate records — not the position of each building')}</p>
    ${recordList(sharedRows.slice(0, SHARED_ROWS), ctx)}${sharedRows.length > SHARED_ROWS ? `<details class="more-records"><summary>${t(`อีก ${recordsText(sharedRows.length - SHARED_ROWS, lang)}`, `${recordsText(sharedRows.length - SHARED_ROWS, lang)} more`)}</summary>${recordList(sharedRows.slice(SHARED_ROWS), ctx)}</details>` : ''}</section>` : '';
  const drawn = isDrawn(r.point);
  const pointText = pointWords(meta, r.point, lang);
  const pointLineHtml = `<p class="fact-line point-status is-${drawn ? r.point : 'none'}" data-point="${esc(r.point)}">${drawn ? '<i class="legend-record is-unverified" aria-hidden="true"></i>' : pic('maps', 'fact-icon')}<span>${drawn ? `${t('จุดอ้างอิงจากบัญชีราคาประเมิน', 'Reference point from the appraisal list')} · <strong>${esc(pointText)}</strong>${sharedRows.length ? ` · ${t(`ใช้ร่วมกับอีก ${recordsText(sharedRows.length, lang)}`, `shared with ${num(sharedRows.length, lang)} more ${recordsWord(sharedRows.length, lang)}`)}` : ''}` : esc(pointText)}</span></p>`;
  const useLabel = r.use && r.use !== r.group?.th ? `<span class="fact-chip" title="${esc(t('การใช้ตามที่บัญชีเขียน', 'The use as the list writes it'))}">${keep(r.use, lang)}</span>` : '';
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${t('กลับ', 'Back')}</button>
      <div class="identity"><span class="identity-cue">${cueMarkup(seriesOf(r.group?.id))}</span><div>
        <p class="eyebrow eyebrow-cue">${t('รายการในบัญชีราคาประเมิน', 'Record of the appraisal list')} · ${esc(groupName(r.group, lang))}</p>
        <h2>${keep(r.name, lang)}</h2></div></div>
      <p class="status-line">${statusChip(meta, r.cohort, lang, {short: false})}</p>
      <div class="metrics compact">${floors}${buildings}</div>
      <div class="fact-chips">${p.unit ? `<button type="button" class="fact-chip" data-action="select-unit" data-id="${esc(r.district)}">${pic('area')}${keep(place, lang)}</button>` : `<span class="fact-chip">${pic('area')}${keep(place, lang)}</span>`}${useLabel}</div>
      ${areaFacts(r, ctx)}
      ${pointLineHtml}
      ${actionBar({kind: 'record', record: {name: r.name}, area: {place: districtText(area, r.province, 'th'), placeEn: area?.nameEn || '', province: provinceName(r.province, 'th'), provinceEn: provinceName(r.province, 'en')}}, lang)}
      <div class="detail-actions">${link(productionLink({province: r.province, district: r.district}), t('ดูใน CityMETER', 'Open in CityMETER'), 'btn quiet source-link')}</div>
      <details class="source-details"><summary>${t('ที่มา', 'Source')}</summary>
        <dl class="facts"><dt>${t('รหัสรายการ', 'Record id')}</dt><dd><span class="hint data-number">${esc(r.id)}</span></dd><dt>${t('อ่านเมื่อ', 'Read on')}</dt><dd>${esc(dateText(meta.readOn || '', lang))}</dd></dl>
      </details>
    </section>
    ${recordPrices(r, ctx)}${shared}
    ${provenance(ctx, `${keep(r.name, lang)} · ${keep(place, lang)}`, {points: drawn})}`;
}

/* ---------- Active filter chips ---------- */

export function renderFilterChips(values, labels, lang = 'th') {
  const t = pick(lang);
  const chips = [];
  const push = (key, text) => chips.push(`<li><button type="button" class="filter-chip" data-action="clear-filter" data-id="${esc(key)}" aria-label="${esc(t(`ล้างตัวกรอง ${text}`, `Clear the filter ${text}`))}"><span>${esc(text)}</span><i aria-hidden="true">×</i></button></li>`);
  if (values.search) push('search', t(`ค้นหา “${values.search}”`, `Search “${values.search}”`));
  if (values.status) push('status', labels.status[values.status] || values.status);
  if (values.type) push('type', labels.type[values.type] || values.type);
  if (values.province) push('province', labels.province[values.province] || values.province);
  return chips.length ? `<ul class="filter-chips" aria-label="${t('ตัวกรองที่ใช้อยู่', 'Active filters')}">${chips.join('')}<li><button type="button" class="filter-chip clear-all" data-action="clear-filter" data-id="all">${t('ล้างทั้งหมด', 'Clear all')}</button></li></ul>` : '';
}

/** The words of the status filter's options (the data file's words for each status, and the two wider choices). */
export function statusLabels(meta, lang = 'th') {
  const t = pick(lang);
  return {counted: statusWords(meta, 'counted', lang, true), waiting: t('รอตรวจ (ทุกเหตุผล)', 'Waits for a check (any reason)'),
    ...Object.fromEntries(COHORTS.slice(1).map(c => [c, statusWords(meta, c, lang, true)]))};
}
