/**
 * The Aha of the first screen (the family's “Aha first”, made for this dataset's grain): where the records of the
 * appraisal list concentrate.
 *
 *  - Thailand (no จังหวัด filter): up to three provinces with the most records under the filters, their share of the
 *    total (numerator and denominator), how many of those records pass the research register's count rule, and the
 *    provinces where the list holds no record under the filters (a measured zero of this list, never “no condominium”).
 *  - A province: up to three districts with the most records, and their share of the province's total.
 * Never cut through a tie (a 3rd and 4th place with the same value → two), never focus every item that holds the
 * measure. Membership is the area the page shows a record in (DATA_METHOD.md §3); nothing is re-assigned by a point. Pure.
 */
import {provinceTotals, districtsOf, unitValue} from './model.js';

const COLLATOR = new Intl.Collator('th');

/** The first k of a ranked list, k ≤ limit, never cutting through a tie; 0 when every item ties or one item holds everything. */
export function topWithoutTie(ranked, limit = 3, value = x => x.value) {
  let k = Math.min(limit, ranked.length);
  // Focusing every item that holds the measure says nothing about concentration (one item alone is its own finding).
  const positive = ranked.filter(x => value(x) > 0).length;
  if (positive > 1 && k >= positive) k = positive - 1;
  while (k > 0 && k < ranked.length && value(ranked[k - 1]) === value(ranked[k])) k--;
  return ranked.slice(0, k);
}

/**
 * units: the filtered district rows (scope, before any focus); provinces: [{code}] of the area index.
 * Returns {mode: 'national'|'province', items, ids, value, total, counted, countedTotal, zero, spread, home, ranked}.
 */
export function summarizeInsight(units = [], {province = '', provinces = [], nameOf = c => c} = {}) {
  const total = units.reduce((s, u) => s + unitValue(u), 0);
  const countedTotal = units.reduce((s, u) => s + (u.counted || 0), 0);
  if (!province) {
    const by = provinceTotals(units);
    const ranked = [...by.values()].filter(p => p.value > 0).map(p => ({...p, id: p.code, name: nameOf(p.code)}))
      .sort((a, b) => b.value - a.value || COLLATOR.compare(a.name, b.name));
    const top = topWithoutTie(ranked);
    const zero = provinces.map(p => p.code).filter(c => !by.has(c));
    return {mode: 'national', items: top, ids: top.map(p => p.code), value: top.reduce((s, p) => s + p.value, 0), total,
      counted: top.reduce((s, p) => s + p.counted, 0), countedTotal, zero, spread: !top.length && ranked.length > 0, home: '', ranked};
  }
  const inProvince = units.filter(u => u.province === province);
  const ranked = districtsOf(inProvince).filter(x => x.value > 0);
  const top = topWithoutTie(ranked);
  return {mode: 'province', items: top, ids: top.map(x => x.id), value: top.reduce((s, x) => s + x.value, 0),
    total: inProvince.reduce((s, u) => s + unitValue(u), 0), counted: top.reduce((s, x) => s + (x.counted || 0), 0),
    countedTotal: inProvince.reduce((s, u) => s + (u.counted || 0), 0), zero: [], spread: !top.length && ranked.length > 0, home: province,
    ranked, nationalTotal: total};
}
