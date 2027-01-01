/**
 * Reading panel views as HTML strings. Pure: no DOM access, no map.
 *
 * Every actionable element carries data-action (+ data-id / data-value); the app binds one delegated handler.
 * Actions: select-unit · select-record · select-province · filter-type · filter-status · back · explore-top ·
 * clear-focus · open-charts · open-table · clear-filter · leave-province · see-hidden · section-set · section-building ·
 * frame-building.
 *
 * Order of every view (js/area-insight.js): the finding from the price, how the condominiums spread over the country's
 * price tiers — the middle beside the upper level — with n beside every figure, then the lists, then how many records the
 * list holds and their status; an area and a building end with one sentence of what it means for a decision, labelled as
 * an inference (js/reading.js).
 *
 * Copy (the family's rule: short, in the words of the reader, pictograms and small charts instead of sentences, one
 * provenance line per view): one “แห่ง” is one record of the appraisal list — never a project, a building counted on the
 * ground or “a condominium of Thailand”. At the owner's request every record is shown, so every view says both numbers —
 * the records it holds and how many are counted in their district (the research register's count rule) — and every record carries its status in
 * words (js/model.js#COHORTS; the words come with the data, meta.status). A price is the Treasury Department's official
 * appraisal in baht per square metre with the round it is effective from, never a market price and never what the
 * residents earn. A mark stands on the record's own building, or at a reference point nobody has verified: words say which.
 *
 * Language: the text is written in the page's language here (`ctx.lang`, js/words.js); names without an English source
 * stay Thai inside an element marked lang="th" (js/words.js#keep).
 */
import {esc, num, pct, pick, dateText, dateRange, yearText, keep, nw, recordsText, recordsWord, placesText, fromText, districtWord, subdistrictWord, districtText} from './words.js';
import {provinceByCode, provinceCodeFrom, productionLink, isDrawn, isPrice, metricOf, COHORTS} from './model.js';
import {inkFor} from './scales.js';
import {cueMarkup, seriesOf} from './cues.js';
import {actionBar} from './ask.js';
import {figureText, areaTitle} from './measure.js';
import {PROXY, areaDecision, countryDecision, recordDecision} from './reading.js';
import {sectionHTML, sectionTable, sectionFacts, unreadHTML, buildingText, setText} from './section.js';
import {areaName, boundaryText} from './shell/subareas.js';

export {esc, num, pct};
const safeURL = value => { try { const u = new URL(value); return u.protocol === 'https:' && !/(^|\.)github(usercontent)?\.com$/.test(u.hostname) ? u.href : ''; } catch { return ''; } };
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
export function provenance(ctx = {}, boundary = '', {points = false, buildings = false, units = false, trend = ''} = {}) {
  const meta = ctx.meta || {}, lang = ctx.lang || 'th', t = pick(lang);
  const sources = [
    t('บัญชีราคาประเมินห้องชุด กรมธนารักษ์ ตามที่ CityMETER เก็บ', 'the Treasury Department’s appraisal price list for condominium units, as CityMETER holds it'),
    t('สถานะตามทะเบียนวิจัย CityMETER Condominium', 'statuses of the CityMETER Condominium research register'),
    points ? t('จุดอ้างอิงจากบัญชีเดียวกัน ตำแหน่งยังไม่ยืนยัน', 'reference points from the same list, positions not verified') : '',
    buildings ? t(`อาคารจาก ${meta.building?.sources?.th || 'OpenStreetMap'} อ่าน ${dateText(meta.building?.readOn, lang)}`, `buildings from ${meta.building?.sources?.en || 'OpenStreetMap'}, read ${dateText(meta.building?.readOn, lang)}`) : '',
    units ? t(`จำนวน${meta.units?.th || 'ห้องชุด'} อ่าน ${dateText(meta.units?.readOn, lang)}`, `${(meta.units?.en || 'units').replace(/^U/, 'u')}, read ${dateText(meta.units?.readOn, lang)}`) : '',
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
/** A price as a swatch of its colour and its figure. */
const priceMark = (v, ctx, cls = '') => `<span class="price-mark${cls ? ` ${cls}` : ''}"><i class="price-swatch" style="background:${esc(ctx.scale?.fillOf(v) || 'transparent')}" aria-hidden="true"></i><span class="data-number">${baht(v, ctx.lang)}</span></span>`;
/** “อนุมาน / inference”: the label of every sentence the page concludes itself. */
const inferenceChip = lang => `<span class="inference-chip">${pick(lang)('อนุมาน', 'Inference')}</span>`;
const tierName = (tier, lang) => (lang === 'en' ? tier.en : tier.th);

/**
 * The middle and the upper level of an area on the country's price scale: the 41 samples, the two prices over their
 * colours, the country's own middle and the start of its top tier under them.
 */
export function priceLadder(price, ctx, {name = ''} = {}) {
  const scale = ctx.scale, lang = ctx.lang, t = pick(lang), unit = unitOfPrice(ctx.meta, lang);
  if (!price?.n || !scale) return '';
  const x = v => ((scale.indexOf(v) + 0.5) / scale.steps) * 100, side = v => (x(v) < 34 ? ' is-start' : x(v) > 66 ? ' is-end' : '');
  const over = (v, word, cls) => `<span class="ladder-mark ${cls}${side(v)}" style="left:${x(v).toFixed(2)}%"><span>${word} <b class="data-number">${baht(v, lang)}</b></span></span>`;
  const under = (v, word) => `<span class="ladder-base${side(v)}" style="left:${x(v).toFixed(2)}%">${word}</span>`;
  const label = t(`${name} ค่ากลาง ${baht(price.median, lang)} ระดับบน ${baht(price.upper, lang)} ${unit} เทียบค่ากลางประเทศ ${baht(scale.median, lang)} และระดับบนสุดของประเทศที่เริ่ม ${baht(scale.topFrom, lang)}`,
    `${name}: median ${baht(price.median, lang)}, upper level ${baht(price.upper, lang)} ${unit}, beside the country’s median ${baht(scale.median, lang)} and its top tier from ${baht(scale.topFrom, lang)}`);
  return `<div class="price-ladder" role="img" aria-label="${esc(label)}"><div class="ladder-over" aria-hidden="true">${over(price.upper, t('ระดับบน', 'Upper'), 'is-upper')}${over(price.median, t('ค่ากลาง', 'Median'), 'is-median')}</div>
    <div class="ramp-bar" aria-hidden="true">${scale.lut.map(c => `<i style="background:${c}"></i>`).join('')}</div>
    <div class="ladder-under" aria-hidden="true">${under(scale.median, t(`กลางประเทศ ${baht(scale.median, lang)}`, `Country ${baht(scale.median, lang)}`))}${under(scale.topFrom, t(`บนสุด ${baht(scale.topFrom, lang)}+`, `Top ${baht(scale.topFrom, lang)}+`))}</div></div>`;
}

/** The condominiums of an area by the country's five price tiers: a bar in proportion, then each tier with its count and where it starts. */
export function tierStrip(price, ctx) {
  const scale = ctx.scale, lang = ctx.lang, t = pick(lang);
  if (!price?.n || !scale) return '';
  const cells = scale.tiers.map((tier, k) => ({tier, k, n: price.tiers[k], fill: scale.tierFill(k), from: k ? `${baht(tier.value, lang)}+` : `< ${baht(scale.tiers[1].value, lang)}`}));
  return `<div class="tier-block"><div class="tier-bar" aria-hidden="true">${cells.filter(c => c.n).map(c => `<i style="flex-grow:${c.n};background:${c.fill};color:${inkFor(c.fill)}"></i>`).join('')}</div>
    <ul class="tier-list" aria-label="${esc(t('คอนโดตามระดับราคาของประเทศ (แห่ง)', 'Condominiums by the country’s price tiers'))}">${cells.map(c => `<li class="${c.n ? '' : 'is-none'}"><i class="tier-swatch" style="background:${c.fill}" aria-hidden="true"></i><b class="data-number">${num(c.n, lang)}</b><span>${esc(tierName(c.tier, lang))}</span><small class="data-number">${esc(c.from)}</small></li>`).join('')}</ul></div>`;
}

/** “ห้องชุดในคอนโดระดับบนสุดอย่างน้อย 1,916 ห้อง จาก 3 แห่งที่รู้จำนวนห้อง (ทั้งหมด 3 แห่ง)”. */
function unitsLine(price, ctx) {
  const lang = ctx.lang, t = pick(lang), top = price?.tiers?.[4] || 0;
  if (!top) return '';
  return price.topKnown
    ? `<p class="fact-line units-line">${pic('building', 'fact-icon')}<span>${t(`ห้องชุดในคอนโดระดับบนสุดอย่างน้อย ${nw(`<strong class="data-number">${num(price.topUnits, lang)}</strong> ห้อง`)} จาก ${placesText(price.topKnown, lang)}ที่รู้จำนวนห้อง (มีทั้งหมด ${placesText(top, lang)})`, `At least ${nw(`<strong class="data-number">${num(price.topUnits, lang)}</strong> units`)} in top-tier condominiums, from the ${num(price.topKnown, lang)} of ${num(top, lang)} whose number of units is known`)}</span></p>`
    : `<p class="fact-line units-line">${pic('building', 'fact-icon')}<span>${t(`ยังไม่รู้จำนวนห้องของคอนโดระดับบนสุดทั้ง ${placesText(top, lang)}`, `The number of units is not known for the ${placesText(top, lang)} of the top tier`)}</span></p>`;
}

/** Where an area stands among the areas of its level: its median's place beside its upper level's, and the nearest medians. */
function standingLine(standing, ctx, {of, name}) {
  if (!standing) return '';
  const lang = ctx.lang, t = pick(lang), n = v => `<strong class="data-number">${num(v, lang)}</strong>`;
  const near = standing.near.map(x => `${esc(name(x))} ${nw(`<span class="data-number">${baht(x.price.median, lang)}</span>`)}`);
  return `<p class="fact-line standing-line">${pic('rank', 'fact-icon')}<span>${t(`เทียบ ${num(standing.of, lang)} ${of}: ค่ากลางอันดับ ${n(standing.median)} · ระดับบนอันดับ ${n(standing.upper)}`, `Among ${num(standing.of, lang)} ${of}: median ${n(standing.median)} · upper level ${n(standing.upper)}`)}${near.length ? `<br>${t('ค่ากลางใกล้เคียง', 'Nearest medians')}: ${near.join(' · ')}` : ''}</span></p>`;
}

/**
 * Reading purchasing power beyond the average (an inference, with its proxy named): the middle beside the upper level on
 * the country's scale, the spread over the price tiers, the units known in the top tier, and the place among its peers.
 */
function powerSection(price, ctx, {name, title = '', standing = null, of = '', peer = () => ''} = {}) {
  if (!price?.n) return '';
  const lang = ctx.lang, t = pick(lang);
  return `<section class="panel-section power-section"><div class="section-heading">${heading('fee', title || t('อ่านกำลังซื้อจากราคาห้อง', 'Purchasing power read from home prices'))}${inferenceChip(lang)}</div>
    ${priceLadder(price, ctx, {name})}${tierStrip(price, ctx)}${unitsLine(price, ctx)}${standingLine(standing, ctx, {of, name: peer})}
    <p class="hint">${esc(lang === 'en' ? PROXY.en : PROXY.th)}</p></section>`;
}

/** The areas whose median hides an upper group, most top-tier condominiums first (js/model.js#hiddenTop). */
function hiddenSection(list, ctx, {province = '', limit = 8} = {}) {
  if (!list?.length) return '';
  const lang = ctx.lang, t = pick(lang);
  const row = x => {
    const own = x.price.tiers[4], some = x.price.holding - own, area = ctx.index?.byId.get(x.id) || x, name = districtText(area, x.province, lang);
    const what = own ? t(`ระดับบนสุด ${placesText(own, lang)}${some ? ` · อีก ${placesText(some, lang)}มีบางห้อง` : ''}`, `${num(own, lang)} top-tier${some ? ` · ${num(some, lang)} more with some top-tier units` : ''}`) : t(`${placesText(some, lang)}มีบางห้องระดับบนสุด`, `${num(some, lang)} with some top-tier units`);
    return `<li><button type="button" class="hidden-row" data-action="select-unit" data-id="${esc(x.id)}" aria-label="${esc(`${name}${province ? '' : ` ${provinceName(x.province, lang)}`} · ${what} · ${t('ค่ากลาง', 'median')} ${baht(x.price.median, lang)} · ${fromText(x.price.n, lang)}`)}">
      <span class="hidden-name">${esc(name)}${province ? '' : ` <small>${esc(provinceName(x.province, lang))}</small>`}</span><span class="hidden-top">${esc(what)}</span>
      <span class="hidden-prices">${priceMark(x.price.median, ctx)}<i class="hidden-arrow" aria-hidden="true"></i>${priceMark(x.price.upper, ctx)}<small>${esc(fromText(x.price.n, lang))}</small></span></button></li>`;
  };
  return `<section class="panel-section hidden-section" id="hidden-top" tabindex="-1"><div class="section-heading">${heading('compare', t('พื้นที่ที่ค่ากลางซ่อนกลุ่มบน', 'Areas whose median hides an upper group'))}<span class="hint">${t(`${num(list.length, lang)} ${province ? districtWord(province) : 'เขต·อำเภอ'}`, `${num(list.length, lang)} ${list.length === 1 ? 'district' : 'districts'}`)}</span></div>
    <p class="hint">${t(`ค่ากลางต่ำกว่าประเทศ (${baht(ctx.scale.median, lang)}) แต่มีห้องราคาในกลุ่ม 10% บนสุดของประเทศ · เรียงตามจำนวนคอนโดระดับบนสุด · ตัวเลขคู่คือ ค่ากลาง และ ระดับบน`, `Median below the country’s (${baht(ctx.scale.median, lang)}), yet with units in the country’s top 10% · by number of top-tier condominiums · the two figures are the median and the upper level`)}</p>
    <ol class="hidden-list">${list.slice(0, limit).map(row).join('')}</ol>${list.length > limit ? `<details class="more-records"><summary>${t(`อีก ${num(list.length - limit, lang)} พื้นที่`, `${num(list.length - limit, lang)} more`)}</summary><ol class="hidden-list">${list.slice(limit).map(row).join('')}</ol></details>` : ''}</section>`;
}

/** The last word of an area or a building: what it means for a decision, computed from the figures above and labelled as an inference. */
function decisionSection(decision, ctx) {
  if (!decision) return '';
  const lang = ctx.lang, t = pick(lang);
  return `<section class="panel-section decision-section" data-rule="${esc(decision.rule)}"><div class="section-heading">${heading('ai', t('ความหมายต่อการตัดสินใจ', 'What it means for a decision'))}${inferenceChip(lang)}</div>
    <p class="decision-text">${esc(decision.text)}</p>
    <p class="hint">${t('คำนวณจากราคาประเมินในหน้านี้เท่านั้น ยังไม่ได้ดูคู่แข่ง คนสัญจร และค่าเช่า', 'Computed from the appraisal prices on this page only; competition, passers-by and rent are not looked at yet')}</p></section>`;
}

/** The round of an area's prices: the range of announcement dates behind its median. */
function roundLine(price, ctx) {
  const lang = ctx.lang, t = pick(lang), dates = price?.n ? dateRange(price.from, price.to, lang) : '';
  return !price?.n ? '' : `<p class="hint round-line">${t('ราคาประเมินห้องพักอาศัย งวดล่าสุดของแต่ละแห่ง', 'Residential appraisal prices, the latest round of each condominium')}${dates ? ` · ${t('ประกาศ', 'announced')} ${esc(dates)}` : ''}${price.undated ? ` · ${t(`ไม่ระบุวันประกาศ ${placesText(price.undated, lang)}`, `${num(price.undated, lang)} without an announcement date`)}` : ''} · ${t('ไม่ใช่ราคาตลาด', 'not a market price')}</p>`;
}

/** Records: the name and its median price in its colour, then top floor · units · place (or a `note` of the caller's), and the status of a waiting record; `showSub` false inside a subdistrict. */
export function recordList(records, ctx, {showPlace = true, note = null, showSub = true} = {}) {
  const lang = ctx.lang, t = pick(lang), index = ctx.index;
  return `<ul class="outlet-list record-list">${records.map(r => {
    const top = r.topFloor ?? r.floors;
    const meta = [top == null ? '' : t(`ชั้นบนสุด ${num(top, lang)}`, `top floor ${num(top, lang)}`), r.units ? t(`${r.unitsAtLeast ? 'อย่างน้อย ' : ''}${num(r.units, lang)} ห้อง`, `${r.unitsAtLeast ? 'at least ' : ''}${num(r.units, lang)} units`) : '',
      note ? note(r) : showPlace ? placeOf(r.district, r.province, index, lang) : ''].filter(Boolean).map(esc).join(' · ');
    const sub = showPlace || !showSub || !r.sub ? '' : `${meta ? ' · ' : ''}${keep(r.sub.name, lang)}`;
    const price = r.res ? `<span class="row-price">${priceMark(r.res.median, ctx)}${r.res.max > r.res.median ? `<small>${t('สูงสุด', 'up to')} <span class="data-number">${baht(r.res.max, lang)}</span></small>` : ''}</span>` : `<span class="row-price is-none"><small>${t('ไม่มีราคา', 'no price')}</small></span>`;
    return `<li><button type="button" class="brand-row" data-action="select-record" data-id="${esc(r.id)}"><span class="row-text"><strong>${keep(r.name, lang)}</strong><span class="row-meta">${meta}${sub}</span>${r.counted ? '' : statusChip(ctx.meta, r.cohort, lang)}</span>${price}</button></li>`;
  }).join('')}</ul>`;
}

/** "ดูทั้งหมด 1,234 รายการ" under a shortened list (opens the table). */
export const moreButton = (count, lang = 'th') => `<p class="list-more"><button type="button" class="link-button" data-action="open-table">${pick(lang)(`ดูทั้งหมด ${recordsText(count, lang)}`, `See all ${recordsText(count, lang)}`)}</button></p>`;

/**
 * Areas ranked by the measure in use: the colour of the map, the name, the figure and the n behind it. A price that stands on
 * fewer than five condominiums is listed after the others without a place, under a dashed swatch.
 */
function areaRows(all, ctx, {action, metric, measure, label, limit = 12}) {
  const lang = ctx.lang, t = pick(lang), unit = unitOfPrice(ctx.meta, lang), isFew = x => Boolean(measure?.byId.get(x.id)?.few), list = all.filter(x => !isFew(x)), few = all.filter(isFew);
  const row = (x, i) => {
    const f = figureText(x, metric, lang), m = measure?.byId.get(x.id) || {}, title = areaTitle(label(x), x, metric, unit, lang);
    return `<li><button type="button" class="area-row${m.few ? ' is-few' : ''}" data-action="${esc(action)}" data-id="${esc(x.id)}" aria-label="${esc(m.few ? title : t(`อันดับ ${i + 1} ${title}`, `Rank ${i + 1}, ${title}`))}">
      <span class="rank-index data-number" aria-hidden="true">${m.few ? '' : i + 1}</span><i class="price-swatch" style="background:${esc(m.fill || 'transparent')}" aria-hidden="true"></i>
      <span class="area-name">${esc(label(x))}</span><span class="area-figure"><b class="data-number">${esc(f.value)}</b><small>${esc(f.note)}</small></span></button></li>`;
  };
  const fold = (title, rows, from) => (rows.length ? `<details class="more-records"><summary>${title}</summary><ol class="area-list">${rows.map((x, i) => row(x, i + from)).join('')}</ol></details>` : '');
  const rest = list.slice(limit);
  return `<ol class="area-list">${list.slice(0, limit).map(row).join('')}</ol>${fold(t(`อีก ${num(rest.length, lang)} พื้นที่`, `${num(rest.length, lang)} more`), rest, limit)}${fold(t(`${num(few.length, lang)} พื้นที่ที่มีราคาน้อยกว่า 5 แห่ง ไม่จัดอันดับ`, `${num(few.length, lang)} areas with fewer than five prices, not ranked`), few, 0)}`;
}
/** The heading words of a ranking under a measure. */
const rankTitle = (metric, lang) => pick(lang)(...{
  median: ['เรียงตามค่ากลางราคาประเมิน', 'by median appraisal price'], upper: ['เรียงตามระดับบนของราคาประเมิน', 'by upper level of appraisal prices'],
  top: ['เรียงตามจำนวนคอนโดที่มีห้องระดับบนสุด', 'by condominiums with top-tier units'], records: ['เรียงตามจำนวนรายการ', 'by number of records']}[metricOf(metric).id]);

/** How the condominiums of a view stand on the map: on a building of their own, at an unverified reference point, or without a point. */
function pointLine(p, ctx) {
  if (!p?.records) return '';
  const lang = ctx.lang, t = pick(lang), hidden = p.records - p.drawn, loose = p.drawn - p.tied;
  return `<p class="fact-line point-line">${pic('maps', 'fact-icon')}<span>${[
    p.agreed ? t(`หลักฐานตรงกันว่าอยู่อาคารไหน ${placesText(p.agreed, lang)}`, `${num(p.agreed, lang)} on a building the evidence agrees on`) : '',
    p.likely ? t(`อาคารที่น่าจะใช่ ${placesText(p.likely, lang)}`, `${num(p.likely, lang)} on the probable building`) : '',
    loose ? t(`รู้แค่ที่อยู่ตามบัญชี ${placesText(loose, lang)}`, `${num(loose, lang)} at the list’s address only`) : '',
    hidden ? t(`ไม่มีจุดบนแผนที่ ${placesText(hidden, lang)}`, `${num(hidden, lang)} without a point on the map`) : ''].filter(Boolean).join(' · ')}</span></p>`;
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

/** The two numbers of every view, side by side: the records of the appraisal list and those counted in their district.
 *  `short` (the phone dock) adds how many wait and uses the short words, so the first screen says all three. */
export function bothNumbers(summary, ctx, {where = '', short = false} = {}) {
  const lang = ctx.lang, t = pick(lang), n = v => `<strong class="data-number">${num(v, lang)}</strong>`;
  if (short) {
    return `<span class="both-numbers is-short"><span class="both-all"><strong class="aha-number data-number">${num(summary.records, lang)}</strong>&nbsp;${t('รายการในบัญชีราคาประเมิน', summary.records === 1 ? 'appraisal record' : 'appraisal records')}</span> <span class="both-pass">${n(summary.counted)}&nbsp;${t('นับเข้าพื้นที่แล้ว', 'counted in a district')}</span> <span class="both-wait">${n(summary.waiting)}&nbsp;${t('รอตรวจพื้นที่', summary.waiting === 1 ? 'waits for an area check' : 'wait for an area check')}</span></span>`;
  }
  return `<span class="both-numbers">${where ? `<span class="both-where">${esc(where)}</span> ` : ''}<span class="both-all"><strong class="aha-number data-number">${num(summary.records, lang)}</strong> ${t('รายการในบัญชีราคาประเมิน', recordsWord(summary.records, lang) + ' in the appraisal list')}</span> <span class="both-pass">${n(summary.counted)} ${t('นับเข้าเขตหรืออำเภอแล้ว', summary.counted === 1 ? 'is counted in its district' : 'are counted in their district')}</span></span>`;
}

/** The finding of the country or a province in one block: what the price says first, then what its average hides. */
export function ahaBlock({insight, overview, focusMode = 'auto', ctx}) {
  const lang = ctx.lang, t = pick(lang), summary = overview.summary, province = overview.province, price = overview.price, scale = ctx.scale, unit = unitOfPrice(ctx.meta, lang);
  const label = t('ข้อค้นพบ', 'Finding'), first = t('ข้อค้นพบแรก', 'First finding');
  if (!summary.records) {
    return `<section class="aha" aria-label="${label}"><p class="eyebrow">${first}</p><h2>${t('ไม่พบรายการตามตัวกรองนี้', 'No record under these filters')}</h2>
      <div class="aha-actions"><button type="button" data-action="clear-filter" data-id="all" class="btn">${t('ล้างตัวกรอง', 'Clear filters')}</button>${province ? `<button type="button" class="btn quiet" data-action="leave-province">${t('ดูทั้งประเทศ', 'See the whole country')}</button>` : ''}</div></section>`;
  }
  const items = insight.items || [], word = districtWord(province, lang), place = province ? provinceName(province, lang) : '';
  const go = (x, cls = 'link-button') => (province ? `<button type="button" class="${cls}" data-action="select-unit" data-id="${esc(x.id)}">${esc(districtText(ctx.index?.byId.get(x.id) || x, province, lang))}</button>`
    : `<button type="button" class="${cls}" data-action="select-province" data-id="${esc(x.code || x.id)}">${esc(provinceName(x.code || x.id, lang))}</button>`);
  const names = items.map(x => go(x)).join(' · ');
  const big = (v, words) => `<span class="aha-line"><strong class="aha-number data-number">${v}</strong> ${words}</span>`;
  const hidden = insight.hidden?.length ? `<p class="aha-secondary">${pic('compare')}${province
    ? t(`${num(insight.hidden.length, lang)} ${word}ค่ากลางต่ำกว่าประเทศ แต่มีห้องระดับบนสุด`, `${num(insight.hidden.length, lang)} ${insight.hidden.length === 1 ? 'district has' : 'districts have'} a median below the country’s, yet hold top-tier units`)
    : t(`${num(insight.hidden.length, lang)} เขต·อำเภอค่ากลางต่ำกว่าประเทศ แต่มีห้องระดับบนสุด`, `${num(insight.hidden.length, lang)} districts have a median below the country’s, yet hold top-tier units`)} <button type="button" class="link-button" data-action="see-hidden">${t('ดูรายชื่อ', 'See the list')}</button></p>` : '';
  let head = '', finding = '', actions = '';
  if (insight.by !== 'price' || !price?.n) {
    // No price under the filters: where the records are.
    head = `<h2>${bothNumbers(summary, ctx, {where: place})}</h2>`;
    if (items.length) finding = `<p class="aha-copy">${nw(`<strong class="data-number">${pct(insight.value, insight.total)}</strong>`)} ${t('ของรายการอยู่ใน', 'of the records are in')} ${names}<br>${nw(`<strong class="data-number">${num(insight.value, lang)}</strong> ${t('จาก', 'of')} ${recordsText(insight.total, lang)}`)}</p>`;
    finding += `<p class="aha-secondary">${ctx.recordsLoaded === false ? t('กำลังโหลดราคาของรายการ', 'Loading the prices of the records') : t('ไม่มีราคาห้องพักอาศัยภายใต้ตัวกรองนี้', 'No residential price under these filters')}</p>`;
  } else if (!province) {
    head = items.length ? `<h2>${big(pct(insight.value, insight.total), t(`ของคอนโดระดับบนสุดของประเทศ อยู่ใน ${num(items.length, lang)} จังหวัด`, `of the country’s top-tier condominiums stand in ${items.length === 1 ? 'one province' : `${num(items.length, lang)} provinces`}`))}</h2><p class="aha-copy">${names}</p>`
      : `<h2>${big(baht(price.median, lang), t(`${unit} คือค่ากลางของประเทศ`, `${unit} is the country’s median`))}</h2>`;
    finding = `<p class="aha-copy">${items.length ? `${nw(`<strong class="data-number">${num(insight.value, lang)}</strong> ${t('จาก', 'of')} ${placesText(insight.total, lang)}`)} · ` : ''}${t(`ระดับบนสุด = ค่ากลางของคอนโดตั้งแต่ ${baht(scale.topFrom, lang)} ${unit} (10% บนสุดของประเทศ) · ค่ากลางทั้งประเทศ ${baht(price.median, lang)}`, `top tier = a condominium whose median is ${baht(scale.topFrom, lang)} ${unit} or more (the country’s top 10%) · the country’s median is ${baht(price.median, lang)}`)} ${esc(fromText(price.n, lang))}</p>`;
    actions = items.length ? (focusMode === 'auto' ? `<button type="button" data-action="clear-focus" class="btn quiet">${t('ดูทุกจังหวัดเท่ากัน', 'Every province alike')}</button>` : `<button type="button" data-action="explore-top" class="btn primary">${t(`เน้น ${num(items.length, lang)} จังหวัดนี้`, `Mark ${items.length === 1 ? 'this province' : `these ${num(items.length, lang)} provinces`}`)}</button>`) : '';
  } else {
    head = `<h2><span class="aha-where">${t(`ค่ากลางราคาประเมินห้องพักอาศัย ${place}`, `Median residential appraisal price, ${place}`)}</span>${big(baht(price.median, lang), `${unit} <small>${esc(fromText(price.n, lang))}</small>`)}</h2>`;
    const hl = insight.high && insight.low ? t(`สูงสุด ${go(insight.high)} ${nw(`<strong class="data-number">${baht(insight.high.price.median, lang)}</strong>`)} · ต่ำสุด ${go(insight.low)} ${nw(`<strong class="data-number">${baht(insight.low.price.median, lang)}</strong>`)}`, `Highest ${go(insight.high)} ${nw(`<strong class="data-number">${baht(insight.high.price.median, lang)}</strong>`)} · lowest ${go(insight.low)} ${nw(`<strong class="data-number">${baht(insight.low.price.median, lang)}</strong>`)}`) : '';
    const top = insight.top.total ? t(`คอนโดระดับบนสุด ${nw(`<strong class="data-number">${num(insight.top.total, lang)}</strong> แห่ง`)}${items.length ? ` · ${pct(insight.value, insight.total)} อยู่ใน ${names}` : ''}`, `${nw(`<strong class="data-number">${num(insight.top.total, lang)}</strong>`)} top-tier ${insight.top.total === 1 ? 'condominium' : 'condominiums'}${items.length ? ` · ${pct(insight.value, insight.total)} in ${names}` : ''}`) : t('ไม่มีคอนโดระดับบนสุดของประเทศในบัญชี', 'The list holds no condominium of the country’s top tier here');
    finding = `<p class="aha-copy">${[hl, top].filter(Boolean).join('<br>')}</p>`;
  }
  actions += `<button type="button" data-action="open-charts" class="btn quiet" data-value="${province ? 'districts' : 'provinces'}">${province ? t(`เปรียบเทียบ${word}`, 'Compare districts') : t('เปรียบเทียบจังหวัด', 'Compare provinces')}</button>`;
  const note = `<p class="aha-note">${t('1 แห่ง = 1 รายการในบัญชีราคาประเมินห้องชุด โครงการใหญ่อาจมีหลายรายการ', 'One condominium here is one record of the appraisal list; a large project may have several')}</p>`;
  return `<section class="aha${focusMode === 'auto' && !province ? ' is-auto' : ''}" aria-label="${label}"><p class="eyebrow">${first}</p>${head}${finding}${hidden}${note}
      <div class="aha-actions">${actions}</div></section>`;
}

/* ---------- Overview ---------- */

/** The list's own numbers under the reading: every record shown, how many are counted in their district, how many wait. */
function recordsSection(summary, statuses, groups, ctx, {status = '', type = '', share = null, place = '', zero = 0} = {}) {
  const lang = ctx.lang, t = pick(lang);
  return `<section class="panel-section records-section"><div class="section-heading">${heading('dataset', t('รายการที่อยู่เบื้องหลังตัวเลข', 'The records behind the figures'))}<span class="hint">${t('รายการ', 'records')}</span></div>
    <p class="both-line">${bothNumbers(summary, ctx)}</p>
    ${share?.total ? `<p class="hint">${t(`${pct(share.value, share.total)} ของรายการ${place}`, `${pct(share.value, share.total)} of the records ${place}`)}</p>` : ''}${zero ? `<p class="hint">${t(`ไม่มีรายการใน ${num(zero, lang)} จังหวัด ซึ่งไม่ได้แปลว่าไม่มีอาคารชุด`, `No record in ${num(zero, lang)} provinces, which does not mean there is no condominium`)}</p>` : ''}
    ${statusBars(statuses, ctx, {active: status})}
    <h4>${t('การใช้ตามบัญชี', 'Use as the list states it')}</h4>${groupBars(groups, ctx, {active: type})}</section>`;
}

/**
 * The overview of Thailand or of the province of the จังหวัด filter. focusMode: 'auto' (the first finding's provinces carry
 * the focus stroke) · 'none' (every province alike). measure: the map's own reading of the areas (js/measure.js).
 */
export function renderOverview({insight, overview, focusMode = 'auto', measure = null, ctx = {}, search = null}) {
  const lang = ctx.lang || 'th', t = pick(lang), province = overview.province, price = overview.price, metric = overview.metric;
  const word = province ? districtWord(province, lang) : t('จังหวัด', 'provinces'), place = province ? provinceName(province, lang) : t('ประเทศไทย', 'Thailand');
  const areaName = x => (province ? districtText(ctx.index?.byId.get(x.id) || x, province, lang) : provinceName(x.code, lang));
  const list = (province ? overview.districts : overview.provinces) || [];
  const ranking = list.length > 1 ? `<section class="panel-section"><div class="section-heading">${heading(province ? 'area' : 'province', t(`${word}${rankTitle(metric, lang)}`, `${province ? 'Districts' : 'Provinces'} ${rankTitle(metric, lang)}`))}<span class="hint" data-count="${province ? 'districts' : 'provinces'}">${t(`${num(list.length, lang)} ${word}`, `${num(list.length, lang)} ${province ? 'districts' : 'provinces'}`)}</span></div>
      ${areaRows(list, ctx, {action: province ? 'select-unit' : 'select-province', metric, measure, label: areaName})}${overview.unpriced && isPrice(metric) ? `<p class="hint">${t(`อีก ${num(overview.unpriced, lang)} ${word}มีรายการแต่ไม่มีราคาห้องพักอาศัย`, `${num(overview.unpriced, lang)} more districts hold records without a residential price`)}</p>` : ''}</section>` : '';
  const decision = province ? areaDecision({name: place, price, scale: ctx.scale, word: t('จังหวัด', 'province'), starts: insight.items.map(areaName), lang}) : countryDecision({insight, scale: ctx.scale, lang, nameOf: x => provinceName(x.code, lang)});
  return `${searchBlock(search, ctx)}${ahaBlock({insight, overview, focusMode, ctx})}
    ${powerSection(price, ctx, {name: place, title: province ? '' : t('คอนโดทั้งประเทศตามระดับราคา', 'The country’s condominiums by price tier'), standing: overview.standing, of: t('จังหวัดที่มีราคาตั้งแต่ 5 แห่ง', 'provinces with five prices or more'), peer: x => provinceName(x.code || x.id, lang)})}
    ${hiddenSection(overview.hidden, ctx, {province})}${ranking}
    ${roundLine(price, ctx)}
    ${recordsSection(overview.summary, overview.statuses, overview.groups, ctx, {status: overview.status, type: overview.type, share: overview.share, place: t('ทั้งประเทศ', 'of the country'), zero: province ? 0 : insight.zero?.length || 0})}
    ${pointLine(overview.points, ctx)}
    ${actionBar({kind: 'overview', province: province ? place : ''}, lang)}
    ${trendSection(ctx)}
    ${decisionSection(decision, ctx)}
    ${provenance(ctx, esc(`${place} · ${t('จังหวัดและอำเภอตามขอบเขตของ CityMETER', 'provinces and districts by CityMETER’s boundaries')}`), {points: Boolean(overview.points?.drawn), buildings: Boolean(overview.points?.tied), units: Boolean(price?.topKnown), trend: trendOf(ctx)})}`;
}

/* ---------- District ---------- */

/** “ยังระบุแขวงไม่ได้ 2 แห่ง”: the records of a district no subdistrict is known for — counted in the district, named apart, never placed by a name. */
function lostLine(n, province, ctx, {where = ''} = {}) {
  if (!n) return '';
  const lang = ctx.lang, t = pick(lang), word = subdistrictWord(province), dWord = districtWord(province);
  return `<p class="fact-line lost-line">${pic('area', 'fact-icon')}<span>${t(`ยังระบุ${word}ไม่ได้ <strong class="data-number">${num(n, lang)}</strong> แห่ง${where ? `ใน${esc(where)}` : ''} เป็นรายการรอตรวจพื้นที่ หรือรายการที่บัญชีราคาประเมินระบุคนละ${dWord}กับรหัสของทะเบียนวิจัย จึงนับไว้ที่ระดับ${dWord} ไม่อยู่ใน${word}ใด`,
    `No subdistrict is known yet for <strong class="data-number">${num(n, lang)}</strong> ${n === 1 ? 'record' : 'records'}${where ? ` of ${esc(where)}` : ''}: ${n === 1 ? 'it waits' : 'they wait'} for an area check, or the appraisal list names another district than the research register’s code; ${n === 1 ? 'it is' : 'they are'} counted in the district, in no subdistrict`)}</span></p>`;
}

/**
 * The subdistricts of a district (js/sublevel.js#subdistrictList): those ranked by their median, the highest first; those
 * with fewer than five prices — the median in its colour with “จาก N แห่ง”, a dashed swatch and no rank, as an area of any
 * level; the records no subdistrict is known for; and how many subdistricts hold no record. A row opens its subdistrict
 * where the outlines are read.
 */
function subdistrictSection(list, province, ctx) {
  if (!list || !(list.ranked.length + list.thin.length + list.lost)) return '';
  const lang = ctx.lang, t = pick(lang), word = subdistrictWord(province, lang), scale = ctx.scale, unit = unitOfPrice(ctx.meta, lang);
  const nameOf = x => (lang === 'en' ? x.nameEn || x.name : x.name);
  const row = (x, i) => {
    const p = x.price, priced = p.n > 0, full = p.n >= scale.fewBelow, few = priced && !full;
    const figure = priced ? `<b class="data-number">${baht(p.median, lang)}</b><small>${esc(fromText(p.n, lang))}</small>`
      : `<b class="data-number">—</b><small>${esc(t(`${recordsText(x.records, lang)} ไม่มีราคา`, `${recordsText(x.records, lang)}, no price`))}</small>`;
    const label = full ? t(`อันดับ ${i + 1} ${nameOf(x)} ค่ากลาง ${baht(p.median, lang)} ${unit} ${fromText(p.n, lang)}`, `Rank ${i + 1}, ${nameOf(x)}: median ${baht(p.median, lang)} ${unit} ${fromText(p.n, lang)}`)
      : few ? t(`${nameOf(x)} ค่ากลาง ${baht(p.median, lang)} ${unit} ${fromText(p.n, lang)} น้อยกว่า 5 แห่ง ไม่จัดอันดับ`, `${nameOf(x)}: median ${baht(p.median, lang)} ${unit} ${fromText(p.n, lang)}, fewer than five, not ranked`)
        : t(`${nameOf(x)} ${recordsText(x.records, lang)} ไม่มีราคาห้องพักอาศัย`, `${nameOf(x)}: ${recordsText(x.records, lang)}, no residential price`);
    const inner = `${list.clickable ? `<span class="rank-index data-number" aria-hidden="true">${full ? i + 1 : ''}</span>` : ''}<i class="price-swatch" style="background:${esc(priced ? scale.fillOf(p.median) : 'transparent')}" aria-hidden="true"></i>
      <span class="area-name">${keep(nameOf(x), lang)}${p.holding ? `<small>${t(`มีห้องระดับบนสุด ${placesText(p.holding, lang)}`, `${num(p.holding, lang)} with top-tier units`)}</small>` : ''}</span><span class="area-figure">${figure}</span>`;
    return list.clickable ? `<li><button type="button" class="area-row${few ? ' is-few' : ''}" data-action="select-sub" data-id="${esc(x.id)}" aria-label="${esc(label)}">${inner}</button></li>`
      : `<li class="area-row is-static${few ? ' is-few' : ''}">${inner}</li>`;
  };
  const rows = items => `<ol class="area-list subdistrict-list">${items.map(row).join('')}</ol>`;
  const shown = list.ranked.slice(0, 10), rest = list.ranked.slice(10);
  const none = list.empty ? `<p class="hint">${list.lost ? t(`อีก ${num(list.empty, lang)} ${word}ยังไม่ทราบ: ไม่มีรายการที่ระบุ${word}นั้น แต่ยังมีรายการที่ระบุ${word}ไม่ได้`, `${num(list.empty, lang)} more ${list.empty === 1 ? 'subdistrict is' : 'subdistricts are'} not known: no record is placed there, yet some records have no subdistrict`)
    : t(`อีก ${num(list.empty, lang)} ${word}ไม่มีรายการในบัญชีตามตัวกรอง`, `${num(list.empty, lang)} more ${list.empty === 1 ? 'subdistrict holds' : 'subdistricts hold'} no record of the list under the filters`)}</p>` : '';
  return `<section class="panel-section" id="subdistricts"><div class="section-heading">${heading('area', t(`${word}เรียงตามค่ากลางราคาประเมิน`, 'Subdistricts by median appraisal price'))}<span class="hint">${esc(unit)}</span></div>
    ${shown.length ? rows(shown) : ''}
    ${rest.length ? `<details class="more-records"><summary>${t(`อีก ${num(rest.length, lang)} ${word}`, `${num(rest.length, lang)} more subdistricts`)}</summary><ol class="area-list subdistrict-list" start="11">${rest.map((x, i) => row(x, i + 10)).join('')}</ol></details>` : ''}
    ${list.thin.length ? `<h4>${t(`${word}ที่มีราคาน้อยกว่า 5 แห่ง ไม่จัดอันดับ`, 'Subdistricts with fewer than five prices: not ranked')}</h4>${rows(list.thin)}` : ''}
    ${lostLine(list.lost, province, ctx)}${none}</section>`;
}

/** A median beside the country's: “สูงเป็น 2.3 เท่าของค่ากลางประเทศ” · “ต่ำกว่าค่ากลางประเทศ 30%”. */
function besideCountry(price, scale, lang) {
  const t = pick(lang), ratio = price.median / scale.median;
  return ratio >= 1.95 ? t(`สูงเป็น ${ratio.toFixed(1)} เท่าของค่ากลางประเทศ`, `${ratio.toFixed(1)} times the country’s median`) : ratio >= 1.05 ? t(`สูงกว่าค่ากลางประเทศ ${Math.round((ratio - 1) * 100)}%`, `${Math.round((ratio - 1) * 100)}% above the country’s median`)
    : ratio > 0.95 ? t('ใกล้เคียงค่ากลางประเทศ', 'about the country’s median') : t(`ต่ำกว่าค่ากลางประเทศ ${Math.round((1 - ratio) * 100)}%`, `${Math.round((1 - ratio) * 100)}% below the country’s median`);
}

/** The finding of a district: its middle against the country's, and the upper group a low middle hides. */
function districtFinding(p, name, ctx) {
  const lang = ctx.lang, t = pick(lang), price = p.price, scale = ctx.scale, unit = unitOfPrice(ctx.meta, lang);
  if (!price?.n) return `<p class="aha-copy">${p.recordsLoaded ? t('ไม่มีราคาห้องพักอาศัยในพื้นที่นี้ตามตัวกรอง', 'No residential price here under the filters') : t('กำลังโหลดราคาของรายการ', 'Loading the prices of the records')}</p>`;
  const times = besideCountry(price, scale, lang);
  const own = price.tiers[4], some = price.holding - own;
  const upper = own ? t(`${p.hidden ? 'แต่' : ''}มีคอนโดระดับบนสุดของประเทศ <strong class="data-number">${num(own, lang)}</strong> แห่ง${some ? ` อีก ${placesText(some, lang)}มีบางห้อง` : ''}`, `${p.hidden ? 'yet it holds' : 'It holds'} <strong class="data-number">${num(own, lang)}</strong> ${own === 1 ? 'condominium' : 'condominiums'} of the country’s top tier${some ? ` and ${num(some, lang)} more with some top-tier units` : ''}`)
    : some ? t(`${p.hidden ? 'แต่' : ''}มี <strong class="data-number">${num(some, lang)}</strong> แห่งที่บางห้องถึงระดับบนสุดของประเทศ`, `${p.hidden ? 'yet' : ''} <strong class="data-number">${num(some, lang)}</strong> ${some === 1 ? 'condominium has' : 'condominiums have'} some units in the country’s top tier`) : t('บัญชีไม่มีห้องระดับบนสุดของประเทศที่นี่', 'The list holds no top-tier unit here');
  return `<p class="price-line"><strong class="data-number">${baht(price.median, lang)}</strong> <span class="price-unit">${esc(unit)}</span> <span class="hint">${t('ค่ากลาง', 'median')} ${esc(fromText(price.n, lang))}</span></p>
    <p class="aha-copy${p.hidden ? ' is-hidden-top' : ''}"><span>${times}</span> · <span>${upper}</span></p>`;
}

export function renderDistrict(p, ctx = {}) {
  if (!p) return '';
  const lang = ctx.lang || 'th', t = pick(lang), u = p.unit, word = districtWord(u.province, lang);
  const area = ctx.index?.byId.get(u.id) || u, name = districtText(area, u.province, lang), province = provinceName(u.province, lang);
  const records = p.records === null ? `<section class="panel-section"><p class="hint">${t('กำลังโหลดรายการ', 'Loading the records')}</p></section>`
    : p.records.length ? `<section class="panel-section"><div class="section-heading">${heading('building', t('คอนโดในพื้นที่', 'Condominiums here'))}<span class="hint">${t('ราคาสูงก่อน · บาท/ตร.ม.', 'highest price first · baht/sq m')}</span></div>${recordList(p.records.slice(0, 15), ctx, {showPlace: false})}${p.records.length > 15 ? moreButton(p.records.length, lang) : ''}</section>` : '';
  const summary = {records: u.records, counted: u.counted};
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${t('กลับ', 'Back')}</button>
      <div class="identity">${pic('area', 'identity-pic')}<div>
        <p class="eyebrow">${esc(lang === 'en' ? 'District' : districtWord(u.province))} · <button type="button" class="link-button" data-action="select-province" data-id="${esc(u.province)}">${esc(province)}</button></p>
        <h2>${keep(name, lang)}</h2>${lang === 'en' ? `<p class="subtle" lang="th">${esc(districtText(area, u.province, 'th'))}</p>` : area.nameEn ? `<p class="subtle">${esc(area.nameEn)}</p>` : ''}</div></div>
      ${districtFinding(p, name, ctx)}
      ${actionBar({kind: 'district', area: {place: districtText(area, u.province, 'th'), placeEn: area.nameEn || '', province: provinceName(u.province, 'th'), provinceEn: provinceName(u.province, 'en')}}, lang)}
      <div class="detail-actions">${link(productionLink({province: u.province, district: u.id}), t('ดูใน CityMETER', 'Open in CityMETER'), 'btn quiet source-link')}</div>
    </section>
    ${powerSection(p.price, ctx, {name, standing: p.standing, of: t(`${districtWord(u.province)}ใน${province}ที่มีราคาตั้งแต่ 5 แห่ง`, `districts of ${province} with five prices or more`), peer: x => districtText(ctx.index?.byId.get(x.id) || x, u.province, lang)})}
    ${records}
    ${subdistrictSection(p.subdistricts, u.province, ctx)}
    ${roundLine(p.price, ctx)}
    ${recordsSection({...summary, waiting: u.waiting || 0}, p.statuses, p.groups, ctx, {status: p.status, type: p.type, share: p.share, place: t(`ใน${province}`, `of ${province}`)})}
    ${pointLine(p.points, ctx)}
    ${trendSection(ctx)}
    ${decisionSection(areaDecision({name, price: p.price, scale: ctx.scale, word: lang === 'en' ? 'district' : word, lang}), ctx)}
    ${provenance(ctx, `${keep(name, lang)} · ${esc(province)} · ${esc(t('ขอบเขตของ CityMETER', 'CityMETER’s boundaries'))}`, {points: Boolean(p.points?.drawn), buildings: Boolean(p.points?.tied), units: Boolean(p.price?.topKnown || p.records?.some(r => r.units)), trend: trendOf(ctx)})}`;
}

/* ---------- Subdistrict ---------- */

/**
 * The finding of a subdistrict: its middle against the country's and the upper group a low middle hides, as a district's.
 * From fewer than five prices the middle still stands with its n (“จาก N แห่ง”), but the line of an upper group and the
 * tiers wait for five: the records are read one by one below.
 */
function subFinding(p, ctx, {district = ''} = {}) {
  const lang = ctx.lang, t = pick(lang), price = p.price, word = subdistrictWord(p.province), few = ctx.scale.fewBelow;
  if (p.unknown) return `<p class="aha-copy">${t(`ยังไม่ทราบ: ไม่มีรายการที่ระบุ${word}นี้ แต่ใน${esc(district)}ยังมี ${placesText(p.lost, lang)}ที่ระบุ${word}ไม่ได้`, `Not known: no record is placed here, yet ${num(p.lost, lang)} ${p.lost === 1 ? 'record' : 'records'} of ${esc(district)} ${p.lost === 1 ? 'has' : 'have'} no subdistrict`)}</p>`;
  if (!p.row.records) return `<p class="aha-copy">${t(`บัญชีไม่มีรายการใน${word}นี้ตามตัวกรอง`, 'The list holds no record in this subdistrict under the filters')}</p>`;
  if (!price.n) return `<p class="aha-copy">${t(`มี ${recordsText(p.row.records, lang)} แต่ไม่มีราคาห้องพักอาศัย`, `${recordsText(p.row.records, lang)} here, none with a residential price`)}</p>`;
  if (p.few) return `<p class="price-line"><strong class="data-number">${baht(price.median, lang)}</strong> <span class="price-unit">${esc(unitOfPrice(ctx.meta, lang))}</span> <span class="hint">${t('ค่ากลาง', 'median')} ${esc(fromText(price.n, lang))}</span></p>
    <p class="aha-copy"><span>${besideCountry(price, ctx.scale, lang)}</span> · <span>${t(`น้อยกว่า ${num(few, lang)} แห่ง จึงไม่จัดอันดับและไม่แจกแจงระดับราคา ให้อ่านราคารายแห่งด้านล่าง`, `fewer than ${num(few, lang)} condominiums: no rank and no breakdown by price tier; read each price below`)}</span></p>`;
  return districtFinding({price, hidden: p.hidden, recordsLoaded: true}, '', ctx);
}

/** The records behind a subdistrict's figures: both numbers, its share of the district, how a record gets its subdistrict, and the records of the district that have none. */
function subRecordsSection(p, ctx, {district = ''} = {}) {
  const lang = ctx.lang, t = pick(lang), word = subdistrictWord(p.province), dWord = districtWord(p.province);
  return `<section class="panel-section records-section"><div class="section-heading">${heading('dataset', t('รายการที่อยู่เบื้องหลังตัวเลข', 'The records behind the figures'))}<span class="hint">${t('รายการ', 'records')}</span></div>
    <p class="both-line">${bothNumbers({records: p.row.records, counted: p.row.counted}, ctx)}</p>
    ${p.share.total ? `<p class="hint">${t(`${pct(p.share.value, p.share.total)} ของ ${recordsText(p.share.total, lang)}ใน${esc(district)}`, `${pct(p.share.value, p.share.total)} of the ${recordsText(p.share.total, lang)} of ${esc(district)}`)}</p>` : ''}
    <p class="hint">${t(`รายการอยู่ใน${word}ตามรหัส${word}ที่ทะเบียนวิจัยให้ไว้ และตรวจกับ${dWord}ของรายการ ไม่จัดจากชื่อ และไม่จัดจากจุดที่ยังไม่มีใครยืนยัน`, 'A record stands in a subdistrict by the subdistrict code the research register gives it, checked against its own district; never by a name, and never by a point nobody has verified')}</p>
    ${lostLine(p.lost, p.province, ctx, {where: district})}</section>`;
}

/**
 * A subdistrict (แขวง/ตำบล): the same reading as its district, one level down — the middle with its n, whatever the n;
 * from five prices the five tiers and the upper group a low middle hides; below five its records one by one instead.
 * `p`: js/sublevel.js#buildSubProfile; ctx.districtArea: its district in the outlines (for the boundary words).
 */
export function renderSubdistrict(p, ctx = {}) {
  if (!p) return '';
  const lang = ctx.lang || 'th', t = pick(lang), a = p.area, province = provinceName(p.province, lang), word = subdistrictWord(p.province, lang);
  const d = ctx.index?.byId.get(p.district) || null, name = areaName(a, lang), district = d ? districtText(d, p.province, lang) : ctx.districtArea ? areaName(ctx.districtArea, lang) : '';
  const list = p.records, shown = p.few ? list : list.slice(0, 15);
  const records = list.length ? `<section class="panel-section" id="sub-records"><div class="section-heading">${heading('building', p.few ? t('ราคารายแห่ง', 'The price of each condominium') : t(`คอนโดใน${word}นี้`, 'Condominiums in this subdistrict'))}<span class="hint">${t('ราคาสูงก่อน · บาท/ตร.ม.', 'highest price first · baht/sq m')}</span></div>${recordList(shown, ctx, {showPlace: false, showSub: false})}${list.length > shown.length ? moreButton(list.length, lang) : ''}</section>` : '';
  const place = {place: `${areaName(a, 'th')} ${d ? districtText(d, p.province, 'th') : ''}`.trim(), placeEn: [a.nameEn, d?.nameEn].filter(Boolean).join(', '), province: provinceName(p.province, 'th'), provinceEn: provinceName(p.province, 'en')};
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${t('กลับ', 'Back')}</button>
      <div class="identity">${pic('area', 'identity-pic')}<div>
        <p class="eyebrow">${esc(lang === 'en' ? 'Subdistrict' : word)} · <button type="button" class="link-button" data-action="select-unit" data-id="${esc(p.district)}">${keep(district, lang)}</button> · <button type="button" class="link-button" data-action="select-province" data-id="${esc(p.province)}">${esc(province)}</button></p>
        <h2>${keep(name, lang)}</h2>${lang === 'en' ? `<p class="subtle" lang="th">${esc(areaName(a, 'th'))}</p>` : a.nameEn ? `<p class="subtle">${esc(a.nameEn)}</p>` : ''}</div></div>
      ${subFinding(p, ctx, {district})}
      ${actionBar({kind: 'subdistrict', area: place}, lang)}
      <div class="detail-actions">${link(productionLink({province: p.province, district: p.district}), t(`ดู${district}ใน CityMETER`, `Open ${district} in CityMETER`), 'btn quiet source-link')}</div>
    </section>
    ${p.few ? '' : powerSection(p.price, ctx, {name, standing: p.standing, of: t(`${word}ใน${district}ที่มีราคาตั้งแต่ 5 แห่ง`, `subdistricts of ${district} with five prices or more`), peer: x => (lang === 'en' ? x.nameEn || x.name : `${word}${x.name}`)})}
    ${records}
    ${roundLine(p.price, ctx)}
    ${subRecordsSection(p, ctx, {district})}
    ${decisionSection(areaDecision({name, price: p.price, scale: ctx.scale, word: lang === 'en' ? 'subdistrict' : word, lang}), ctx)}
    ${provenance(ctx, `${esc(boundaryText(a, {district: ctx.districtArea || null, provinceName: province, lang}))} · ${esc(t('รหัสแขวง/ตำบลของรายการจากทะเบียนวิจัย', 'the record’s subdistrict code from the research register'))}`, {points: list.some(r => isDrawn(r.point)), buildings: list.some(r => r.link?.own), units: Boolean(p.price?.topKnown || list.some(r => r.units))})}`;
}

/* ---------- Appraisal record ---------- */

/** One range of appraisal prices: lowest – highest (one value when both are equal), the unit said once per table. */
const range = (s, lang) => (s.min === s.max ? baht(s.min, lang) : `${baht(s.min, lang)} – ${baht(s.max, lang)}`);

/** The price of a record at a glance: its median on the national scale, its range, its tier and its place in the country. */
function recordPrice(p, ctx) {
  const r = p.record, lang = ctx.lang, t = pick(lang), scale = ctx.scale, unit = unitOfPrice(ctx.meta, lang);
  if (!r.res) return `<p class="aha-copy">${t('บัญชีไม่มีราคาห้องพักอาศัยของรายการนี้', 'The list has no residential price for this record')}</p>`;
  const tier = scale.tiers[r.tier], some = r.maxTier > r.tier ? t(` · ห้องแพงสุดถึงระดับ${tierName(scale.tiers[r.maxTier], lang)}`, ` · its highest unit reaches ${tierName(scale.tiers[r.maxTier], lang).toLowerCase()}`) : '';
  const beside = p.area?.n > 1 ? (() => { const x = r.res.median / p.area.median, d = Math.round(Math.abs(x - 1) * 100); return x >= 1.95 ? t(`${x.toFixed(1)} เท่าของค่ากลางเขต`, `${x.toFixed(1)} times the district’s median`) : d < 5 ? t('ใกล้เคียงค่ากลางของเขต', 'about the district’s median') : x > 1 ? t(`สูงกว่าค่ากลางของเขต ${d}%`, `${d}% above the district’s median`) : t(`ต่ำกว่าค่ากลางของเขต ${d}%`, `${d}% below the district’s median`); })() : '';
  const areaWord = districtWord(r.province, lang);
  return `<p class="price-line"><i class="price-swatch is-big" style="background:${esc(scale.fillOf(r.res.median))}" aria-hidden="true"></i><strong class="data-number">${baht(r.res.median, lang)}</strong> <span class="price-unit">${esc(unit)}</span> <span class="hint">${t('ค่ากลางห้องพักอาศัย', 'median, residential')}</span></p>
    <p class="hint">${t(`ต่ำสุด ${baht(r.res.min, lang)} – สูงสุด ${baht(r.res.max, lang)}`, `lowest ${baht(r.res.min, lang)} – highest ${baht(r.res.max, lang)}`)} · ${r.effective ? t(`บัญชีที่มีผล${yearText(r.effective, lang)}`, `the round effective in ${yearText(r.effective, lang)}`) : t('ไม่ระบุวันที่มีผล', 'no effective date')} · ${t('ไม่ใช่ราคาตลาด', 'not a market price')}</p>
    <p class="aha-copy"><strong>${esc(t(`กลุ่ม${tierName(tier, lang)}${/%$/.test(tierName(tier, lang)) ? ' ' : ''}ของประเทศ`, `${tierName(tier, lang)} of the country`))}</strong> · ${t(`อันดับ ${num(r.rank.rank, lang)} จาก ${placesText(r.rank.of, lang)}`, `rank ${num(r.rank.rank, lang)} of ${num(r.rank.of, lang)}`)}${beside ? ` · ${lang === 'en' ? beside : beside.replace('เขต', areaWord)}` : ''}${some}</p>`;
}

/** Building names in a row, five at most: “B1, B2, B3”, “B1, B2, B3, B4, B5 และอีก 7 อาคาร”. */
function namesInRow(names, lang) {
  const t = pick(lang), more = names.length > 5 ? names.length - 5 : 0, said = names.slice(0, more ? 5 : names.length).map(n => keep(n || t('ไม่ระบุชื่อ', 'no name'), lang));
  return `${more || said.length < 2 ? said.join(', ') : `${said.slice(0, -1).join(', ')} ${t('และ', 'and')} ${said.at(-1)}`}${more ? t(` และอีก ${num(more, lang)} อาคาร`, ` and ${num(more, lang)} more`) : ''}`;
}
/** The lists of a plan that are the same for several of its buildings, each group once ([] when one list stands for all). */
const sameLists = plan => (plan?.mode === 'floors' && !plan.same ? [...new Map(plan.buildings.filter(b => b.names?.length > 1).map(b => [b.names.join('|'), b.names])).values()] : []);

/**
 * What the page knows of the record's building on the map, in words (js/shell/venue-campus.js finds it, js/floor-stack.js
 * draws it). It starts with one of three: the evidence agrees on the building, the probable building, the address only.
 */
function buildingLine(r, ctx) {
  const lang = ctx.lang, t = pick(lang), words = ctx.meta?.building?.words || {}, say = k => wordOf(words[k], lang), b = ctx.building || {};
  const drawn = isDrawn(r.point), unverified = t('หมุดอยู่ที่จุดอ้างอิงของบัญชี ตำแหน่งยังไม่ยืนยัน', 'the mark stands at the list’s reference point, position not verified');
  let text, state = 'none';
  if (!r.link) text = `${say(r.held ? 'held' : 'none')}${drawn ? ` · ${unverified}` : ` · ${pointWords(ctx.meta, r.counted && r.other?.from === 'map' && r.point === 'held' ? 'heldListDistrict' : r.point, lang)}`}`;
  else if (!r.link.own) { state = 'shared'; text = t(`รู้แค่ที่อยู่ · อาคารที่ตรงที่สุดตรงกับ ${recordsText(r.link.shared, lang)} ยังแยกไม่ได้ว่าเป็นของรายการใด · ${unverified}`, `Address only · the best match answers to ${num(r.link.shared, lang)} records and cannot be told apart yet · ${unverified}`); }
  else {
    state = 'own';
    const n = r.link.points.length;
    const count = r.buildings > n ? t(`รู้ ${num(n, lang)} จาก ${num(r.buildings, lang)} อาคารในบัญชี`, `${num(n, lang)} of the list’s ${num(r.buildings, lang)} buildings known`) : n > 1 ? t(`${num(n, lang)} อาคาร`, `${num(n, lang)} buildings`) : '';
    text = `${say(r.link.how === 'plan' ? 'plan' : r.link.agreed ? 'agreed' : r.link.how)}${count ? ` · ${count}` : ''}`;
  }
  const more = [];
  if (state !== 'none' && b.plan) {
    if (b.plan.why === 'several') more.push(t('บัญชีมีหลายอาคารและแยกกันด้วยจำนวนชั้นบนแผนที่ไม่ได้ จึงใช้สีค่ากลางของรายการ', 'The list prices several buildings that floor counts cannot tell apart on the map, so they take the colour of the record’s median'));
    if (b.plan.why === 'shared') more.push(t('อาคารใช้สีค่ากลางของรายการนี้', 'The building takes the colour of this record’s median'));
    if (b.plan.mode === 'floors' && b.plan.buildings.some(x => x.estimated)) more.push(t('ความสูงโดยประมาณจากจำนวนชั้น', 'Height estimated from the number of floors'));
  }
  if (state !== 'none' && b.state?.how === 'none') more.push(t('แผนที่ที่โหลดอยู่ยังไม่แสดงอาคารนี้', 'The map in view does not show this building'));
  // Drawn from the project's own plan: how far off it may be, and the page it was read on.
  const plan = ctx.meta?.building?.plans?.records?.[r.id];
  const from = r.link?.how === 'plan' && plan ? [`${esc(t(`ตำแหน่งอาจคลาดราว ${num(plan.withinM, lang)} ม.`, `It may be about ${num(plan.withinM, lang)} m off`))} · <a href="${esc(plan.url)}" target="_blank" rel="noopener noreferrer">${esc(t(`${plan.th} อ่าน ${dateText(plan.readOn, lang)}`, `Source: ${plan.en}, read ${dateText(plan.readOn, lang)}`))}</a>`] : [];
  const said = [...more.map(esc), ...from, ...(state === 'none' ? [] : sameLists(b.plan)).map(names => t(`อาคาร ${namesInRow(names, lang)} ราคาเท่ากันทุกชั้นในบัญชี แผนที่ไม่บอกว่าหลังใดคืออาคารใด`, `${namesInRow(names, lang)} have the same price on every floor of the list; the map does not say which is which`))];
  return `<p class="fact-line building-line is-${state}" data-link="${state}">${pic('building', 'fact-icon')}<span>${t('อาคารบนแผนที่', 'Building on the map')}: <strong>${esc(text)}</strong>${said.length ? `<br>${said.join(' · ')}` : ''}</span></p>`;
}

/** The section drawing of the record's buildings, with the switch of the building and of the effective date. */
function floorBlock(r, ctx) {
  const lang = ctx.lang, t = pick(lang), f = ctx.floors, unit = unitOfPrice(ctx.meta, lang), words = ctx.meta?.section;
  const wrap = (body, hint = '') => `<section class="panel-section floor-section" id="floor-section"><div class="section-heading">${heading('level', t('ราคาทีละชั้น', 'Price floor by floor'))}<span class="hint">${esc(hint || unit)}</span></div>${body}</section>`;
  if (!f || f.status === 'loading') return wrap(`<p class="hint">${t('กำลังโหลดราคารายชั้น', 'Loading the prices by floor')}</p>`);
  if (f.status === 'failed') return wrap(`<p class="hint">${t('โหลดราคารายชั้นไม่สำเร็จ ช่วงราคาด้านบนยังใช้ได้', 'The prices by floor did not load; the range above still holds')}</p>`);
  const s = f.section;
  const sets = f.sets.length > 1 ? `<div class="chip-row" role="group" aria-label="${t('งวดของราคา', 'Round of the prices')}">${f.sets.map((x, i) => `<button type="button" class="chip${i === f.set ? ' is-on' : ''}" data-action="section-set" data-value="${i}" aria-pressed="${i === f.set}">${esc(setText(x.effective, lang))}${i ? '' : ` <small>${t('ล่าสุด', 'latest')}</small>`}</button>`).join('')}</div>` : '';
  const label = b => [buildingText(b.name, lang) || t('อาคารเดียว', 'The only building'), b.high ? `${b.low === b.high ? baht(b.high, lang) : `${baht(b.low, lang)}–${baht(b.high, lang)}`}` : t('ไม่มีราคาห้องพักอาศัย', 'no residential price')].join(' · ');
  const buildings = f.buildings.length > 1 ? (f.buildings.length > 4
    ? `<label class="building-select">${t(`อาคาร (${num(f.buildings.length, lang)} ในบัญชี)`, `Building (${num(f.buildings.length, lang)} in the list)`)}<select data-action="section-building">${f.buildings.map((b, i) => `<option value="${i}"${i === f.building ? ' selected' : ''}${lang === 'en' && /[\u0E01-\u0E3A\u0E40-\u0E4E]/.test(b.name || '') ? ' lang="th"' : ''}>${esc(label(b))}</option>`).join('')}</select></label>`
    : `<div class="chip-row" role="group" aria-label="${t('อาคาร', 'Building')}">${f.buildings.map((b, i) => `<button type="button" class="chip${i === f.building ? ' is-on' : ''}" data-action="section-building" data-value="${i}" aria-pressed="${i === f.building}">${keep(buildingText(b.name, lang) || t('อาคารเดียว', 'The only building'), lang)}</button>`).join('')}</div>`) : '';
  if (!s) return wrap(`${sets}<p class="hint">${t('งวดนี้ไม่มีราคารายชั้น', 'This round has no price by floor')}</p>`);
  const facts = sectionFacts(s, {unit, lang}), set = f.sets[f.set];
  const top = facts ? `<dl class="section-facts"><div><dt>${t('สูงสุด', 'Highest')}</dt><dd>${priceMark(facts.high.price, ctx)}<small>${esc(facts.high.at)}</small></dd></div>${facts.same ? '' : `<div><dt>${t('ต่ำสุด', 'Lowest')}</dt><dd>${priceMark(facts.low.price, ctx)}<small>${esc(facts.low.at)}</small></dd></div>`}</dl>${facts.perFloor ? `<p class="fact-line per-floor">${pic('level', 'fact-icon')}<span><strong>${esc(facts.perFloor.text)}</strong> <span class="hint">${esc(facts.perFloor.basis)}</span></span></p>` : ''}` : '';
  const on3d = ctx.building?.plan?.mode === 'floors' ? `<p class="hint">${t('สีเดียวกับอาคาร 3 มิติบนแผนที่ กดชั้นในภาพหรือบนอาคารเพื่ออ่านชั้นเดียวกัน', 'The same colours as the 3D building on the map; press a floor here or on the building to read it in both')}</p>` : '';
  const earlier = f.set ? `<p class="hint">${t('งวดก่อนหน้า แสดงตามที่บัญชีระบุ ไม่ได้อ่านเป็นแนวโน้มราคา', 'An earlier round, shown as the list states it and not read as a price trend')}</p>` : '';
  const others = f.unpriced.length ? `<p class="hint">${t('อาคารที่บัญชีไม่ให้ราคา', 'Buildings the list gives no price for')}: ${f.unpriced.map(n => keep(buildingText(n, lang) || t('ไม่ระบุชื่อ', 'no name'), lang)).join(' · ')}</p>` : '';
  return wrap(`${sets}${buildings}${top}${on3d}${earlier}
    ${sectionHTML(s, {words, paint: ctx.paint, unit, effective: set.effective, lang, selected: f.read || ''})}
    <p class="hint section-note">${t('ตัวเลขบนแถบ = บาทต่อตารางเมตร แถบที่ไม่มีคำกำกับคือห้องพักอาศัย · แถบสีเทาคือชั้นที่บัญชีไม่ให้ราคา', 'Figures on the slabs are baht per square metre; a slab without a word is residential · grey slabs are floors the list does not price')}</p>
    ${unreadHTML(s, {words, unit, lang})}${others}
    <details class="source-details"><summary>${t('ดูเป็นตาราง', 'Show as a table')}</summary>${sectionTable(s, {words, unit, lang})}</details>`, `${unit} · ${setText(set.effective, lang)}`);
}

/** The classes of the latest round in one table: the residential prices, then shops and offices, then parking. */
function classTable(r, ctx) {
  const lang = ctx.lang, t = pick(lang), meta = ctx.meta || {}, unit = unitOfPrice(meta, lang);
  const rows = [['residential', r.res], ['nonresidential', r.com], ['parking', r.park]].filter(([, s]) => s);
  if (!rows.length) return '';
  const dates = [r.announced ? t(`ประกาศ ${dateText(r.announced, lang)}`, `announced ${dateText(r.announced, lang)}`) : t('ไม่ระบุวันประกาศ', 'no announcement date'),
    r.effective ? t(`มีผล ${dateText(r.effective, lang)}`, `effective ${dateText(r.effective, lang)}`) : t('ไม่ระบุวันที่มีผล', 'no effective date')].join(' · ');
  return `<section class="panel-section class-section"><div class="section-heading">${heading('fee', t('ราคาตามประเภทห้องชุด', 'Prices by class of unit'))}<span class="hint">${t('ราคาประเมินทางราชการ', 'official appraisal')}</span></div>
    <p class="hint">${esc(dates)}</p>
    <table class="price-table"><thead><tr><th scope="col">${t('ประเภทห้องชุด', 'Class of unit')}</th><th scope="col" class="num">${esc(unit)}</th><th scope="col" class="num">${t('ค่ากลาง', 'Median')}</th></tr></thead>
      <tbody>${rows.map(([k, s]) => `<tr><th scope="row">${esc(wordOf(meta.floorClasses?.[k], lang))}</th><td class="num"><span class="data-number">${range(s, lang)}</span></td><td class="num"><span class="data-number">${s.median != null ? baht(s.median, lang) : '—'}</span></td></tr>`).join('')}</tbody></table></section>`;
}

/** The condominiums round a record: the same reading as an area's, within a kilometre of it. */
function aroundSection(p, ctx) {
  const a = p.around, lang = ctx.lang, t = pick(lang);
  if (!p.pointsLoaded) return `<section class="panel-section"><p class="hint">${t('กำลังโหลดตำแหน่งของรายการรอบ ๆ', 'Loading the condominiums round it')}</p></section>`;
  if (!a) return '';
  const km = t('1 กม.', '1 km');
  if (!a.price.n) return `<section class="panel-section power-section"><div class="section-heading">${heading('fee', t(`กำลังซื้อรอบ ${km} อ่านจากราคาห้อง`, `Purchasing power within ${km}, read from home prices`))}${inferenceChip(lang)}</div><p class="hint">${t(`ไม่มีคอนโดอื่นที่มีราคาในระยะ ${km}`, `No other condominium with a price stands within ${km}`)}</p></section>`;
  const near = a.list.filter(x => x.record.tier === 4).slice(0, 5);
  return powerSection(a.price, ctx, {name: t(`รอบ ${km}`, `within ${km}`), title: t(`กำลังซื้อรอบ ${km} อ่านจากราคาห้อง`, `Purchasing power within ${km}, read from home prices`)})
    + `<section class="panel-section around-section"><p class="hint">${t(`คอนโดอื่น ${placesText(a.price.n, lang)}ในระยะ ${km} เส้นตรง ตามตำแหน่งบนแผนที่นี้ ไม่รวมรายการนี้`, `${num(a.price.n, lang)} other condominiums within ${km}, straight line, by their place on this map; this record is left out`)}</p>${near.length ? `<h4>${t('คอนโดระดับบนสุดที่ใกล้ที่สุด', 'Nearest top-tier condominiums')}</h4>${recordList(near.map(x => x.record), ctx, {note: r => { const m = Math.round(near.find(x => x.record === r).metres / 10) * 10; return t(`ห่าง ${num(m, lang)} ม.`, `${num(m, lang)} m away`); }})}` : ''}</section>`;
}

/** What the listings of this condominium ask, each kind with its count, and the way to the listings themselves (js/offers.js). */
function offersSection(r, ctx) {
  const list = ctx.offers || [], lang = ctx.lang || 'th', t = pick(lang);
  if (!list.length) return '';
  const b = v => nw(`<strong class="data-number">${v}</strong>`), million = v => `${new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'th-TH', {maximumFractionDigits: 2}).format(v / 1e6)} ${t('ล้านบาท', 'million baht')}`, room = v => (v >= 1e6 ? million(v) : `${num(v, lang)} ${t('บาท', 'baht')}`);
  const line = o => (o.offer === 'sale' ? t(`${o.n > 1 ? 'ขอขายค่ากลาง' : 'ขอขาย'} ${b(num(o.sqm, lang))} บาท/ตร.ม. · ทั้งห้อง ${nw(esc(room(o.ask)))}`, `${o.n > 1 ? 'Sale listings ask a median of' : 'The sale listing asks'} ${b(num(o.sqm, lang))} baht/sq m · ${nw(esc(room(o.ask)))} for the whole room`)
    : t(`${o.n > 1 ? 'ขอค่าเช่าค่ากลาง' : 'ขอค่าเช่า'} ${b(num(o.ask, lang))} บาท/เดือน`, `${o.n > 1 ? 'Rent listings ask a median of' : 'The rent listing asks'} ${b(num(o.ask, lang))} baht/month`));
  const go = o => `<a class="btn offer-link" href="${esc(`${o.path}?e=record:${encodeURIComponent(r.id)}${lang === 'en' ? '&lang=en' : ''}`)}">${esc(t(`ดู ${num(o.n, lang)} ${o.th}`, `See ${num(o.n, lang)} ${o.en}${o.n === 1 ? '' : 's'}`))}</a>`;
  const reads = [...new Set(list.map(o => o.readOn))].filter(Boolean).sort();
  return `<section class="panel-section offers-section" id="offers"><div class="section-heading">${heading('fee', t('คอนโดนี้มีประกาศ', 'Listings in this condominium'))}<span class="hint">${esc(list.map(o => t(`${o.shortTh} ${num(o.n, lang)}`, `${num(o.n, lang)} ${o.shortEn}`)).join(' · '))}</span></div>
    ${list.map(o => `<p class="aha-copy">${line(o)}</p>`).join('\n    ')}
    <div class="detail-actions">${list.map(go).join('')}</div>
    <p class="hint">${t('ราคาที่ขอในประกาศ ไม่ใช่ราคาประเมินและไม่ใช่ราคาที่ตกลงกันจริง', 'What listings ask: no appraisal, and no price agreed')} · ${esc(list.map(o => o.dataset).join(' · '))}${reads.length ? ` · ${t('อ่าน', 'read')} ${esc(dateRange(reads[0], reads.at(-1), lang))}` : ''}</p></section>`;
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
  const top = r.topFloor ?? r.floors;
  const tiles = [
    top == null ? metricTile('—', t('ชั้นบนสุด', 'top floor'), 'level', t('บัญชีไม่ระบุชั้น', 'The list states no floor'), lang) : metricTile(top, t('ชั้นบนสุด', 'top floor'), 'level', t('ชั้นสูงสุดที่บัญชีรอบล่าสุดระบุ', 'The highest floor the latest round of the list names'), lang),
    r.buildings == null ? metricTile('—', t('อาคาร', 'buildings'), 'building', t('บัญชีไม่ระบุจำนวนอาคาร', 'The list states no number of buildings'), lang) : metricTile(r.buildings, t('อาคาร', r.buildings === 1 ? 'building' : 'buildings'), 'building', t('จำนวนอาคารตามที่บัญชีระบุ', 'Buildings as the list states'), lang),
    r.units ? metricTile(`${r.unitsAtLeast ? '≥ ' : ''}${num(r.units, lang)}`, t(r.unitsAtLeast ? 'ห้องชุดเป็นอย่างน้อย' : 'ห้องชุด', r.unitsAtLeast ? 'units at least' : 'units'), 'segment', t('จำนวนห้องชุดในทะเบียนอาคารชุดของกรมที่ดิน จับคู่ด้วยชื่อและอำเภอ', 'Units in the Department of Lands’ condominium register, joined by name and district'), lang)
      : metricTile('—', t('ห้องชุด', 'units'), 'segment', t('ยังจับคู่กับทะเบียนอาคารชุดของกรมที่ดินไม่ได้', 'Not joined to the Department of Lands’ condominium register'), lang)].join('');
  // The other records at the same point: separate records, each opens on its own.
  const SHARED_ROWS = 8, sharedRows = p.atPoint || [];
  const shared = sharedRows.length ? `<section class="panel-section"><div class="section-heading">${heading('maps', t('รายการที่ใช้จุดอ้างอิงเดียวกัน', 'Records at the same reference point'))}<span class="hint">${recordsText(sharedRows.length, lang)}</span></div>
    <p class="hint">${t('มักเป็นอาคารหรือเฟสของโครงการเดียวกันที่จดเป็นคนละรายการ', 'Often the buildings or phases of one project, registered as separate records')}</p>
    ${recordList(sharedRows.slice(0, SHARED_ROWS), ctx)}${sharedRows.length > SHARED_ROWS ? `<details class="more-records"><summary>${t(`อีก ${recordsText(sharedRows.length - SHARED_ROWS, lang)}`, `${recordsText(sharedRows.length - SHARED_ROWS, lang)} more`)}</summary>${recordList(sharedRows.slice(SHARED_ROWS), ctx)}</details>` : ''}</section>` : '';
  const drawn = isDrawn(r.point);
  const useLabel = r.use && r.use !== r.group?.th ? `<span class="fact-chip is-label" title="${esc(t('การใช้ตามที่บัญชีเขียน', 'The use as the list writes it'))}">${keep(r.use, lang)}</span>` : '';
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${t('กลับ', 'Back')}</button>
      <div class="identity"><span class="identity-cue">${cueMarkup(seriesOf(r.group?.id))}</span><div>
        <p class="eyebrow eyebrow-cue">${esc(groupName(r.group, lang))}</p>
        <h2>${keep(r.name, lang)}</h2></div></div>
      ${recordPrice(p, ctx)}
      <div class="metrics compact is-three">${tiles}</div>
      <div class="fact-chips">${p.unit ? `<button type="button" class="fact-chip" data-action="select-unit" data-id="${esc(r.district)}">${pic('area')}${keep(place, lang)}</button>` : `<span class="fact-chip">${pic('area')}${keep(place, lang)}</span>`}${useLabel}</div>
      ${buildingLine(r, ctx)}
      ${actionBar({kind: 'record', record: {name: r.name}, area: {place: districtText(area, r.province, 'th'), placeEn: area?.nameEn || '', province: provinceName(r.province, 'th'), provinceEn: provinceName(r.province, 'en')}}, lang)}
      <div class="detail-actions">${ctx.building?.plan?.buildings.length ? `<button type="button" class="btn quiet" data-action="frame-building">${t('ดูทั้งอาคาร', 'Frame the building')}</button>` : ''}${link(productionLink({province: r.province, district: r.district}), t('ดูใน CityMETER', 'Open in CityMETER'), 'btn quiet source-link')}</div>
    </section>
    ${offersSection(r, ctx)}
    ${floorBlock(r, ctx)}
    ${classTable(r, ctx)}
    ${aroundSection(p, ctx)}
    ${shared}
    <section class="panel-section status-section"><div class="section-heading">${heading('programme', t('สถานะและที่มาของรายการ', 'Status and source of the record'))}</div>
      <p class="status-line">${statusChip(meta, r.cohort, lang, {short: false})}</p>${areaFacts(r, ctx)}
      <dl class="facts compact-facts"><dt>${t('รหัสรายการ', 'Record id')}</dt><dd><span class="hint data-number">${esc(r.id)}</span></dd></dl></section>
    ${decisionSection(recordDecision({record: r, around: p.around, scale: ctx.scale, lang}), ctx)}
    ${provenance(ctx, `${keep(r.name, lang)} · ${keep(place, lang)}`, {points: drawn && !r.link?.own, buildings: Boolean(r.link), units: Boolean(r.units || p.around?.price.topKnown)})}`;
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
