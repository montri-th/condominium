/**
 * Condominium · the area's context over time (the demo hub's docs/new-demo/STARTER.md §7), read with the shared trend
 * module (citymeter-shell, js/shell/trend.js) the way every demo reads a series. Two readings, both published by
 * CityMETER · Administrative Area on the same Pages site and read by relative URL — context for the area, never a figure
 * about the appraisal records of this page, and never added to them:
 *   registrations  condominiums registered with the Department of Lands by year, by the registration date and the
 *                  province on the department's page for each condominium (`condo-registrations.json`, citymeter-trend/1:
 *                  the country and the 77 provinces). One registration is one condominium of the land register — another
 *                  register and another unit than an appraisal record id. A district reads its province's line.
 *                  A year that is still open is never drawn or read beside full years (`openYear`): the yearly reading
 *                  ends at the last full year, the open one is said on its own line — “2569 (ถึง พ.ย.)” — and the
 *                  latest 12 report months are compared with the 12 before them, from the monthly file of the same
 *                  register (`condo-registrations-month.json`) when the site carries it.
 *   population     people in the civil register by month (`population-pack/<CODE>.json`, citymeter-trend-pack/1: the
 *                  country, the province and its districts); this view takes the measure `population` out of the pack.
 * This dataset has no series of its own: the appraisal export holds one announcement date per record; the price rows it
 * keeps under an earlier effective date are listed on the record as the list states them and are not read as a series
 * (DATA_METHOD.md §6). No file is read from production. Shown on the country, a province and a district; the view's one
 * provenance line names the sources.
 */
import {summaryText, chartHtml, badgeHtml, tableHtml, chipsHtml, chipsOf, direction, dateLabel, periodLabel, spanLabel, numberText, seriesOf, lastMeasured, isMeasured, trendFromPack, TREND_SCHEMA, TREND_PACK_SCHEMA} from './shell/trend.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/**
 * Where Administrative Area publishes its trend files, relative to this page as every data fetch is: the demos stand
 * side by side on the CityMETER Pages site and on GitHub Pages.
 */
export const REGISTRATIONS_FILE = '../administrativearea/data/trend/condo-registrations.json';
export const REGISTRATIONS_MONTH_FILE = '../administrativearea/data/trend/condo-registrations-month.json';
export const POPULATION_BASE = '../administrativearea/data/trend/population-pack/';
export const REGISTRATIONS_ID = 'condo-registrations';
export const POPULATION_ID = 'population';

/** The trend address of a place: TH for the country, the province code, or a district `BKK/D/1012`. */
export function trendAt({province = '', area = null} = {}) {
  if (area?.id && area.province) return `${area.province}/D/${area.id}`;
  return province || 'TH';
}
/** The province of an address ('TH' for the country): the finest area the registrations file holds. */
export const provinceAt = at => (!at || at === 'TH' ? 'TH' : String(at).split('/')[0]);
/** The population pack of a place: one per province, `TH.json` for the country. */
export const populationFile = at => `${POPULATION_BASE}${provinceAt(at)}.json`;
/** The population measure out of a fetched pack (five measures in one file since citymeter-shell 0.7.4). */
export const populationDoc = json => trendFromPack(json, POPULATION_ID);

/** A file is usable when it is the contract and names the measure this view expects. */
export const validTrend = (doc, id) => doc?.schema === TREND_SCHEMA && doc.measure?.id === id && Boolean(doc.areas) && typeof doc.areas === 'object';

const defaultChip = (doc, at) => (chipsOf(doc, at).includes('10y') ? '10y' : 'all');
const chipFor = (doc, at, chip) => (chip && chipsOf(doc, at).includes(chip) ? chip : defaultChip(doc, at));

/**
 * The reading of one place with the module's pieces. Empty when the file holds no measured period for the place (the
 * section is then left out, never drawn empty). Each reading keeps its own range chip (js/app.js#trendCtx).
 */
export function trendBlock(doc, at, {id, chip = '', t = '', nameOf = a => a, lang = 'th', ask = true} = {}) {
  if (!at || !validTrend(doc, id) || !(doc.areas[at] || []).some(p => isMeasured(p[2]))) return '';
  const e = lang === 'en';
  const c = chipFor(doc, at, chip);
  const question = !ask ? '' : e ? doc.display?.questionEn : doc.display?.question;
  return `<div class="trend" data-schema="${TREND_SCHEMA}" data-measure="${esc(doc.measure.id)}" data-scale="${esc(doc.display?.scale || 'landometer-series-10-v8')}">`
    + (question ? `<p class="trend-question">${esc(question)}</p>` : '')
    + `<p class="trend-summary">${esc(summaryText(doc, at, {chip: c, lang, nameOf}))}</p>`
    + chartHtml(doc, at, {chip: c, lang, nameOf, t})
    + badgeHtml(direction(doc, at, {chip: c}), {lang})
    + `<details class="trend-table-fold"><summary>${e ? 'Show as a table' : 'ดูเป็นตาราง'}</summary>${tableHtml(doc, at, {chip: c, lang, nameOf})}</details>`
    + chipsHtml(doc, at, {chip: c, lang})
    + '</div>';
}

/* ---------- the year that is still open ---------- */

/**
 * The monthly registrations out of a fetched file: {count, units} — one citymeter-trend/1 file of counts, or a pack that
 * holds the counts and the units registered as two files. Null when it holds no monthly count.
 */
export function monthlyDocs(json) {
  const docs = json?.schema === TREND_PACK_SCHEMA ? Object.values(json.docs || {}) : [json];
  const monthly = docs.filter(d => d?.schema === TREND_SCHEMA && /^condo-registrations/.test(d.measure?.id || '') && d.areas && /^\d{4}-\d{2}$/.test(d.time?.end || ''));
  const isUnits = d => /unit/.test(d.measure.id) || /ห้อง|หน่วย/.test(d.measure.unit || '');
  const count = monthly.find(d => !isUnits(d));
  return count ? {count, units: monthly.find(isUnits) || null} : null;
}

/**
 * The year of the registrations file that is not over yet: {year, through: 'YYYY-MM'|''}, or null when every year is full.
 * Known from the monthly file (its last measured month is not a December), else from the file's own mark
 * (time.preliminaryFrom), else from the day it was read: a measured year equal to the year it was read in is open.
 */
export function openYear(doc, months = null) {
  const last = doc?.areas ? Object.keys(doc.areas).map(at => lastMeasured(seriesOf(doc, at))?.period || '').sort().at(-1) : '';
  const month = months?.count ? lastMeasured(seriesOf(months.count, 'TH'))?.period || '' : '';
  if (month && !month.endsWith('-12') && month.slice(0, 4) >= last) return {year: month.slice(0, 4), through: month};
  const mark = /^\d{4}$/.test(doc?.time?.preliminaryFrom || '') ? doc.time.preliminaryFrom : '';
  if (mark && last >= mark) return {year: last, through: ''};
  const read = String(doc?.source?.retrievedAt || '');
  return last && last === read.slice(0, 4) && read.slice(5, 10) !== '12-31' ? {year: last, through: ''} : null;
}
/** The yearly file up to its last full year: the points of the open year read “not yet”, so nothing compares them. */
export function fullYears(doc, open) {
  if (!open) return doc;
  const areas = Object.fromEntries(Object.entries(doc.areas).map(([at, rows]) => [at, rows.map(r => (r[0] >= open.year ? [r[0], null, 'not_yet', ...r.slice(3)] : r))]));
  return {...doc, areas, time: {...doc.time, preliminaryFrom: null}};
}

/**
 * The open year in words: “2569 (ถึง พ.ย.): 84 แห่ง”, then the latest 12 report months against the 12 before — the same
 * months of the year on both sides. Without the monthly file the open year stands alone and says it is not compared.
 */
export function openYearLine(doc, months, at, {nameOf = a => a, lang = 'th'} = {}) {
  const open = openYear(doc, months), place = provinceAt(at), e = lang === 'en';
  if (!open) return '';
  const value = seriesOf(doc, place).find(p => p.period === open.year), unit = e ? doc.measure.unitEn || doc.measure.unit : doc.measure.unit;
  const month = open.through ? periodLabel(open.through, lang).split(' ')[0] : '';
  const label = month ? (e ? `${periodLabel(open.year, lang)} (to ${month})` : `${periodLabel(open.year, lang)} (ถึง ${month})`) : e ? `${periodLabel(open.year, lang)} (year not over)` : `${periodLabel(open.year, lang)} (ยังไม่ครบปี)`;
  const count = value && isMeasured(value.state) ? `${label}: <strong class="data-number">${numberText(value.value, lang)}</strong> ${esc(unit)}` : '';
  const d = months ? direction(months.count, place, {}) : null;
  const pair = d && d.grain === 'month' && Number.isFinite(d.delta) ? (e
    ? `Latest 12 report months (${spanLabel(d.latest.start, d.latest.end, lang)}) <strong class="data-number">${numberText(d.latest.value, lang)}</strong>, against <strong class="data-number">${numberText(d.base.value, lang)}</strong> in the 12 months before`
    : `12 เดือนล่าสุด (${spanLabel(d.latest.start, d.latest.end, lang)}) <strong class="data-number">${numberText(d.latest.value, lang)}</strong> แห่ง เทียบ <strong class="data-number">${numberText(d.base.value, lang)}</strong> แห่งใน 12 เดือนก่อนหน้า`) : '';
  const units = pair && months.units ? direction(months.units, place, {}) : null;
  const rooms = units && Number.isFinite(units.delta) ? (e ? ` · ${numberText(units.latest.value, lang)} units, against ${numberText(units.base.value, lang)}` : ` · ${numberText(units.latest.value, lang)} ห้องชุด เทียบ ${numberText(units.base.value, lang)}`) : '';
  if (!count && !pair) return '';
  return `<p class="trend-open" data-open-year="${esc(open.year)}">${[count, pair ? `${pair}${rooms}` : ''].filter(Boolean).join('<br>')}<span class="hint"> · ${e ? 'a year that is not over is not compared with full years' : 'ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม'}</span></p>`;
}

/** Condominiums registered by year: the province of the place (a district reads its province), or the country — where
 * the file's question, written for a province, is left out. */
export function registrationsBlock(doc, at, {months = null, ...opts} = {}) {
  if (!validTrend(doc, REGISTRATIONS_ID)) return '';
  const block = trendBlock(fullYears(doc, openYear(doc, months)), provinceAt(at), {...opts, id: REGISTRATIONS_ID, ask: provinceAt(at) !== 'TH'});
  return block ? block + openYearLine(doc, months, at, opts) : '';
}
/** People in the register by month: the place itself (country, province or district). */
export const populationBlock = (doc, at, opts = {}) => trendBlock(doc, at, {...opts, id: POPULATION_ID});

/**
 * True when the registrations file holds measured years for the province of the place and every one of them is zero:
 * the Department of Lands pages the file was made from show no condominium registered there. Where this page lists
 * appraisal records in that province the two sources disagree, and the view says so (js/panel.js#trendSection).
 */
export function registrationsAllZero(doc, at) {
  if (!validTrend(doc, REGISTRATIONS_ID)) return false;
  const measured = (doc.areas[provinceAt(at)] || []).filter(p => isMeasured(p[2]));
  return measured.length > 0 && measured.every(p => !p[1]);
}

/** The sources the section adds to the view's provenance line, in the page's language (each with the day it was read). */
export function trendSources({registrations = null, months = null, population = null} = {}, lang = 'th') {
  const e = lang === 'en', out = [];
  if (registrations) {
    out.push(e ? `condominiums registered by year: Department of Lands, via CityMETER Administrative Area, read ${dateLabel(registrations.source.retrievedAt, lang)}`
      : `อาคารชุดจดทะเบียนรายปี: กรมที่ดิน ผ่าน CityMETER Administrative Area อ่าน ${dateLabel(registrations.source.retrievedAt, lang)}`);
  }
  if (months?.count) {
    out.push(e ? `by month: the department’s monthly lists, read ${dateLabel(months.count.source?.retrievedAt, lang)}` : `รายเดือน: บัญชีรายเดือนของกรมที่ดิน อ่าน ${dateLabel(months.count.source?.retrievedAt, lang)}`);
  }
  if (population) {
    out.push(e ? `people by month: civil register (CityMETER production) via CityMETER Administrative Area, read ${dateLabel(population.source.retrievedAt, lang)}`
      : `คนรายเดือน: ทะเบียนราษฎร (CityMETER production) ผ่าน CityMETER Administrative Area อ่าน ${dateLabel(population.source.retrievedAt, lang)}`);
  }
  return out.join(' · ');
}
