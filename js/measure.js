/**
 * What an area shows under the measure in use: its EVID-05 state, colour, value and the words of its chip. One rule for the
 * provinces and the districts, the map, the chips, the lists and the charts. Pure.
 *
 *   median · upper   the price on the national scale (js/scales.js#createPriceScale); no residential price → no_data (hatch);
 *                    fewer than `fewBelow` condominiums → the same colour, `few` (dashed outline, “จาก N แห่ง”)
 *   top · records    a count by its rank among the areas being read (LDS `count`); 0 → measured_zero
 *   no record        no_record: nothing is drawn for a price; for `records` it is the list's measured 0
 */
import {buildMetricRamp, classify, inkFor, needsPlate} from './scales.js';
import {metricOf, isPrice, valueOf} from './model.js';
import {num, pick, placesText, fromText, recordsText} from './words.js';

/** rows: [{id, records, price}]. Returns {metric, price: boolean, ramp: the count ramp or null, scale, byId: Map(id → {state, fill, ink, plate, value, n, few}), zeroCount, noDataCount, fewCount}. */
export function buildMeasure(rows, {metric = 'median', scale, unit = ''} = {}) {
  const price = isPrice(metric), values = rows.map(x => valueOf(x, metric));
  const ramp = price ? null : buildMetricRamp(values, {metric, unit});
  const byId = new Map();
  rows.forEach((x, i) => {
    const value = values[i], n = x.price?.n || 0;
    let c;
    if (metric !== 'records' && !x.records) c = {state: 'no_record', fill: null, ink: null};
    else if (value === null) c = {state: 'no_data', fill: null, ink: null};
    else if (price) { const fill = scale.fillOf(value); c = {state: 'measured', fill, ink: inkFor(fill), plate: needsPlate(fill)}; }
    else c = classify(value, ramp);
    byId.set(x.id, {state: c.state, fill: c.fill, ink: c.ink, plate: Boolean(c.plate), outline: c.outline || null, value, n, few: price && value !== null && n < scale.fewBelow});
  });
  const count = f => [...byId.values()].filter(f).length;
  return {metric, price, ramp, scale, byId, zeroCount: count(x => x.state === 'measured_zero'), noDataCount: count(x => x.state === 'no_data'), fewCount: count(x => x.few)};
}

/** The figure of a row or a chip (`short`): {value, note}: "55,100" with "จาก 3,120 แห่ง" ("· 3,120 แห่ง"), "689" with "จาก 4,010 แห่ง", "1,234" with "รายการ". */
export function figureText(x, metric, lang = 'th', {short = false, fewBelow = 5} = {}) {
  const t = pick(lang), v = valueOf(x, metric), n = x.price?.n || 0;
  if (v === null) return {value: '—', note: x.records ? t('ไม่มีราคา', 'no price') : t('ไม่มีรายการ', 'no record')};
  if (metric === 'records') return {value: num(v, lang), note: t('รายการ', v === 1 ? 'record' : 'records')};
  return {value: num(v, lang), note: short && n >= fewBelow ? `· ${lang === 'en' ? `n ${num(n, lang)}` : placesText(n, lang)}` : fromText(n, lang)};
}

/** The whole reading of an area in one line (titles and labels for screen readers). */
export function areaTitle(name, x, metric, unit, lang = 'th') {
  const t = pick(lang), p = x.price;
  if (!x.records) return t(`${name} · บัญชีไม่มีรายการในพื้นที่นี้ตามตัวกรอง`, `${name} · the list holds no record here under the filters`);
  if (!p?.n) return t(`${name} · ${recordsText(x.records, lang)} · ไม่มีราคาห้องพักอาศัย`, `${name} · ${recordsText(x.records, lang)} · no residential price`);
  const m = metricOf(metric);
  const lead = metric === 'upper' ? t(`ระดับบน ${num(p.upper, lang)} ${unit}`, `upper level ${num(p.upper, lang)} ${unit}`) : t(`ค่ากลาง ${num(p.median, lang)} ${unit}`, `median ${num(p.median, lang)} ${unit}`);
  const rest = metric === 'upper' ? t(`ค่ากลาง ${num(p.median, lang)}`, `median ${num(p.median, lang)}`) : t(`ระดับบน ${num(p.upper, lang)}`, `upper level ${num(p.upper, lang)}`);
  return `${name} · ${m.id === 'top' ? t(`มีห้องระดับบนสุดของประเทศ ${placesText(p.holding, lang)}`, `${placesText(p.holding, lang)} with top-tier units`) + ' · ' : ''}${lead} · ${rest} · ${fromText(p.n, lang)}${m.id !== 'top' && p.holding ? ` · ${t(`มีห้องระดับบนสุด ${placesText(p.holding, lang)}`, `${placesText(p.holding, lang)} with top-tier units`)}` : ''}`;
}
