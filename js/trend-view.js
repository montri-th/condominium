/**
 * Condominium · the area's context over time (the demo hub's docs/new-demo/STARTER.md §7), read with the shared trend
 * module (citymeter-shell, js/shell/trend.js) the way every demo reads a series. Two readings, both published by
 * CityMETER · Administrative Area on the same Pages site and read by relative URL — context for the area, never a figure
 * about the appraisal records of this page, and never added to them:
 *   registrations  condominiums registered with the Department of Lands by year, by the registration date and the
 *                  province on the department's page for each condominium (`condo-registrations.json`, citymeter-trend/1:
 *                  the country and the 77 provinces). One registration is one condominium of the land register — another
 *                  register and another unit than an appraisal record id. A district reads its province's line.
 *   population     people in the civil register by month (`population-pack/<CODE>.json`, citymeter-trend-pack/1: the
 *                  country, the province and its districts); this view takes the measure `population` out of the pack.
 * This dataset has no series of its own: the appraisal export holds one announcement date per record; the price rows it
 * keeps under an earlier effective date are listed on the record as the list states them and are not read as a series
 * (DATA_METHOD.md §6). No file is read from production. Shown on the country, a province and a district; the view's one
 * provenance line names the sources.
 */
import {summaryText, chartHtml, badgeHtml, tableHtml, chipsHtml, chipsOf, direction, dateLabel, isMeasured, trendFromPack, TREND_SCHEMA} from './shell/trend.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/**
 * Where Administrative Area publishes its trend files, relative to this page as every data fetch is: the demos stand
 * side by side on the CityMETER Pages site and on GitHub Pages.
 */
export const REGISTRATIONS_FILE = '../administrativearea/data/trend/condo-registrations.json';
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

/** Condominiums registered by year: the province of the place (a district reads its province), or the country — where
 * the file's question, written for a province, is left out. */
export const registrationsBlock = (doc, at, opts = {}) => trendBlock(doc, provinceAt(at), {...opts, id: REGISTRATIONS_ID, ask: provinceAt(at) !== 'TH'});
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
export function trendSources({registrations = null, population = null} = {}, lang = 'th') {
  const e = lang === 'en', out = [];
  if (registrations) {
    out.push(e ? `condominiums registered by year: Department of Lands, via CityMETER Administrative Area, read ${dateLabel(registrations.source.retrievedAt, lang)}`
      : `อาคารชุดจดทะเบียนรายปี: กรมที่ดิน ผ่าน CityMETER Administrative Area อ่าน ${dateLabel(registrations.source.retrievedAt, lang)}`);
  }
  if (population) {
    out.push(e ? `people by month: civil register (CityMETER production) via CityMETER Administrative Area, read ${dateLabel(population.source.retrievedAt, lang)}`
      : `คนรายเดือน: ทะเบียนราษฎร (CityMETER production) ผ่าน CityMETER Administrative Area อ่าน ${dateLabel(population.source.retrievedAt, lang)}`);
  }
  return out.join(' · ');
}
