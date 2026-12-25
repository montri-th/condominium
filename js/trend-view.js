/**
 * Condominium · the area's context over time (the demo hub's docs/new-demo/STARTER.md §7), read with the shared trend
 * module (citymeter-shell, js/shell/trend.js) the way every demo reads a series. Two readings, both published by
 * CityMETER · Administrative Area on the same Pages site and read by relative URL — context for the area, never a figure
 * about the appraisal records of this page, and never added to them:
 *   registrations  condominiums registered with the Department of Lands by year, by the registration date and the
 *                  province on the department's page for each condominium (`condo-registrations.json`, citymeter-trend/1:
 *                  the country and the 77 provinces). One registration is one condominium of the land register — another
 *                  register and another unit than an appraisal record id. A district reads its province's line.
 *                  From 2567 the file's years come from the department's monthly registration reports (its second
 *                  segment, by registration date): another source than the pages, so the two are never joined.
 *                  A year that is not over is never drawn or read beside full years (`openYear`). Under the chart
 *                  stand, from the files and never typed: the plain counts of the last full years and the year that is
 *                  not over (`recentYearsLine`), and from the two monthly files of the same reports — counted by the
 *                  month of the report, not of the registration (`condo-registrations-month.json`,
 *                  `condo-registrations-month-units.json`) — the reports of the year so far and the latest 12 reports
 *                  against the 12 before them (`monthlyLine`). A site that does not carry the monthly files keeps the
 *                  yearly reading.
 *   population     people in the civil register by month (`population-pack/<CODE>.json`, citymeter-trend-pack/1: the
 *                  country, the province and its districts); this view takes the measure `population` out of the pack.
 * This dataset has no series of its own: the appraisal export holds one announcement date per record; the price rows it
 * keeps under an earlier effective date are listed on the record as the list states them and are not read as a series
 * (DATA_METHOD.md §6). No file is read from production. Shown on the country, a province and a district; the view's one
 * provenance line names the sources.
 */
import {summaryText, chartHtml, badgeHtml, tableHtml, chipsHtml, chipsOf, direction, dateLabel, periodLabel, spanLabel, numberText, seriesOf, lastMeasured, isMeasured, trendFromPack, TREND_SCHEMA} from './shell/trend.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/**
 * Where Administrative Area publishes its trend files, relative to this page as every data fetch is: the demos stand
 * side by side on the CityMETER Pages site and on GitHub Pages.
 */
export const REGISTRATIONS_FILE = '../administrativearea/data/trend/condo-registrations.json';
export const REGISTRATIONS_MONTH_FILE = '../administrativearea/data/trend/condo-registrations-month.json';
export const REGISTRATIONS_MONTH_UNITS_FILE = '../administrativearea/data/trend/condo-registrations-month-units.json';
export const POPULATION_BASE = '../administrativearea/data/trend/population-pack/';
export const REGISTRATIONS_ID = 'condo-registrations';
export const REGISTRATIONS_MONTH_ID = 'condo-registrations-month';
export const REGISTRATIONS_MONTH_UNITS_ID = 'condo-registrations-month-units';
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

/* ---------- the year that is not over ---------- */

/**
 * The department's monthly reports as the page reads them: {count, units} from the two files Administrative Area
 * publishes, each a citymeter-trend/1 file by month that names its measure. Null without a usable file of counts; the
 * units are left out when their file is missing or covers other months.
 */
export function monthlyDocs(count, units = null) {
  const monthly = (doc, id) => validTrend(doc, id) && doc.time?.grain === 'month' && /^\d{4}-\d{2}$/.test(doc.time?.end || '');
  if (!monthly(count, REGISTRATIONS_MONTH_ID)) return null;
  return {count, units: monthly(units, REGISTRATIONS_MONTH_UNITS_ID) && units.time.start === count.time.start && units.time.end === count.time.end ? units : null};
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

const strong = (v, lang) => `<strong class="data-number">${numberText(v, lang)}</strong>`;
/** A file's unit word beside a number: the files give English units in the plural (“condominiums”, “homes”); one takes the singular. */
const unitOf = (doc, value, lang) => (lang === 'en' ? (value === 1 ? String(doc.measure.unitEn || doc.measure.unit).replace(/s$/, '') : doc.measure.unitEn || doc.measure.unit) : doc.measure.unit);
const NOT_COMPARED = Object.freeze({th: 'ปีที่ยังไม่ครบไม่นำไปเทียบกับปีเต็ม', en: 'a year that is not over is not compared with full years'});

/**
 * The last years of the yearly file in plain counts, every figure read from the file: the full years of its last segment
 * (at most the last two) and the year that is not over — with its count only where the file gives one, never a guess —
 * under the segment's own definition. '' when the file has no year that is not over, or no full year in that segment.
 */
export function recentYearsLine(doc, months, at, {lang = 'th'} = {}) {
  if (!validTrend(doc, REGISTRATIONS_ID)) return '';
  const place = provinceAt(at), e = lang === 'en', open = openYear(doc, months), segment = (doc.segments || []).at(-1);
  const unit = v => esc(unitOf(doc, v, lang));
  const points = seriesOf(doc, place).filter(p => !segment || (p.period >= segment.from && p.period <= segment.to));
  const over = p => !(open && p.period >= open.year) && p.state !== 'not_yet';
  const full = points.filter(p => over(p) && isMeasured(p.state)).slice(-2), pending = points.filter(p => !over(p));
  if (!full.length || !pending.length) return '';
  const year = p => (e ? periodLabel(p.period, lang) : `ปี ${periodLabel(p.period, lang)}`);
  const parts = full.map(p => `${year(p)}${e ? ':' : ''} ${strong(p.value, lang)} ${unit(p.value)}`);
  for (const p of pending) {
    const month = open?.through && open.year === p.period ? periodLabel(open.through, lang).split(' ')[0] : '';
    parts.push(isMeasured(p.state)
      ? `${year(p)}${month ? (e ? ` to ${month}` : ` ถึง ${month}`) : ''}${e ? ':' : ''} ${strong(p.value, lang)} ${unit(p.value)} ${e ? '(year not over)' : '(ยังไม่ครบปี)'}`
      : `${year(p)} ${e ? 'is not over: no yearly figure yet' : 'ยังไม่ครบปี จึงยังไม่มีตัวเลขรายปี'}`);
  }
  const definition = segment ? (e ? segment.definitionEn || segment.definition : segment.definition) : '';
  return `<p class="trend-open" data-open-year="${esc(pending[0].period)}">${parts.join(' · ')}<span class="hint"> · ${esc(NOT_COMPARED[e ? 'en' : 'th'])}${definition ? ` · ${esc(definition)}` : ''}</span></p>`;
}

/**
 * The monthly reports of the same register, every figure read from the two monthly files: the reports of the year so far
 * (a year that is not over, said so), then the latest 12 reports against the 12 before — the same months of the year on
 * both sides, by the files' own rule (js/shell/trend.js#direction) — with the units where their file is there. The files
 * count by the month of the report, not of the registration: their own definition stands under the figures. '' without
 * the file of counts, or where the place has no report in either span.
 */
export function monthlyLine(months, at, {lang = 'th'} = {}) {
  const doc = months?.count;
  if (!doc) return '';
  const place = provinceAt(at), e = lang === 'en', series = seriesOf(doc, place), last = lastMeasured(series);
  if (!last) return '';
  const word = (d, v) => esc(unitOf(d, v, lang));
  const sum = (d, from, to) => seriesOf(d, place).filter(p => p.period >= from && p.period <= to && isMeasured(p.state)).reduce((n, p) => n + p.value, 0);
  const parts = [];
  if (!last.period.endsWith('-12')) {
    const first = series.find(p => p.period.startsWith(last.period.slice(0, 4)) && isMeasured(p.state));
    const n = sum(doc, first.period, last.period), homes = months.units ? sum(months.units, first.period, last.period) : null;
    parts.push(`${e ? `Monthly reports, ${spanLabel(first.period, last.period, lang)}` : `รายงานรายเดือน ${spanLabel(first.period, last.period, lang)}`}: ${strong(n, lang)} ${word(doc, n)}`
      + `${homes === null ? '' : ` · ${numberText(homes, lang)} ${word(months.units, homes)}`} ${e ? '(year not over)' : '(ยังไม่ครบปี)'}`);
  }
  const d = direction(doc, place, {});
  if (d?.grain === 'month' && d.base && d.latest && (d.base.value || d.latest.value)) {
    const u = months.units ? direction(months.units, place, {}) : null;
    const homes = u?.grain === 'month' && u.base && u.latest ? (e ? ` · ${numberText(u.latest.value, lang)} ${word(months.units, u.latest.value)}, against ${numberText(u.base.value, lang)}` : ` · ${numberText(u.latest.value, lang)} ${word(months.units)} เทียบ ${numberText(u.base.value, lang)}`) : '';
    parts.push(e ? `The reports of the latest 12 months (${spanLabel(d.latest.start, d.latest.end, lang)}): ${strong(d.latest.value, lang)} ${word(doc, d.latest.value)}, against ${strong(d.base.value, lang)} in the 12 months before${homes}`
      : `รายงาน 12 เดือนล่าสุด (${spanLabel(d.latest.start, d.latest.end, lang)}) ${strong(d.latest.value, lang)} ${word(doc)} เทียบ ${strong(d.base.value, lang)} ${word(doc)}ในรายงาน 12 เดือนก่อนหน้า${homes}`);
  }
  if (!parts.length || !(sum(doc, series[0].period, last.period) > 0)) return '';
  const segment = (doc.segments || []).at(-1), definition = segment ? (e ? segment.definitionEn || segment.definition : segment.definition) : '';
  return `<p class="trend-open trend-months" data-through="${esc(last.period)}">${parts.join('<br>')}${definition ? `<span class="hint"> · ${esc(definition)}</span>` : ''}</p>`;
}

/** Condominiums registered by year: the province of the place (a district reads its province), or the country — where
 * the file's question, written for a province, is left out. Then the plain counts of the last years and the monthly reports. */
export function registrationsBlock(doc, at, {months = null, ...opts} = {}) {
  if (!validTrend(doc, REGISTRATIONS_ID)) return '';
  const block = trendBlock(fullYears(doc, openYear(doc, months)), provinceAt(at), {...opts, id: REGISTRATIONS_ID, ask: provinceAt(at) !== 'TH'});
  return block ? block + recentYearsLine(doc, months, at, opts) + monthlyLine(months, at, opts) : '';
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
    out.push(e ? `by month: the department’s monthly registration reports, via CityMETER Administrative Area, read ${dateLabel(months.count.source?.retrievedAt, lang)}`
      : `รายเดือน: รายงานการจดทะเบียนอาคารชุดรายเดือนของกรมที่ดิน ผ่าน CityMETER Administrative Area อ่าน ${dateLabel(months.count.source?.retrievedAt, lang)}`);
  }
  if (population) {
    out.push(e ? `people by month: civil register (CityMETER production) via CityMETER Administrative Area, read ${dateLabel(population.source.retrievedAt, lang)}`
      : `คนรายเดือน: ทะเบียนราษฎร (CityMETER production) ผ่าน CityMETER Administrative Area อ่าน ${dateLabel(population.source.retrievedAt, lang)}`);
  }
  return out.join(' · ');
}
