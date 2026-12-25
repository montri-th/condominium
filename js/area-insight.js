/**
 * The first finding of a view (the family's “Aha first”, made for this dataset): it starts from the appraisal price, and
 * reads beyond the average — where the condominiums of the country's top price tier stand, and which areas hold some of
 * them although their median is low. How many records an area has comes after it, never first.
 *
 *  - Thailand (no จังหวัด filter): up to three provinces with the most condominiums of the top tier (by their own median),
 *    their share of all of them (numerator and denominator), and the districts whose median hides an upper group.
 *  - A province: its own median, its districts with the highest and the lowest median (districts with `fewBelow` prices or
 *    more speak first), up to three districts with the most top-tier condominiums, and its districts with a hidden group.
 *  - Without any price under the filters (a waiting status before the records are in, a use without homes): where the
 *    records concentrate, as before.
 * Never cut through a tie (a 3rd and 4th place with the same value → two), never focus every item that holds the measure.
 * Membership is the area the page shows a record in (DATA_METHOD.md §3); nothing is re-assigned by a point. Pure.
 */
import {provinceRows, districtsOf, hiddenTop, unitValue} from './model.js';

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

const total = list => list.reduce((s, x) => s + x.value, 0);
const ranked = (rows, value) => rows.map(x => ({...x, value: value(x)})).filter(x => x.value > 0).sort((a, b) => b.value - a.value || COLLATOR.compare(a.name, b.name));
/** {items, value, total}: the leading items of a ranked list and their share of it. */
function leading(rows, value) {
  const list = ranked(rows, value), items = topWithoutTie(list);
  return {items, value: total(items), total: total(list), ranked: list};
}

/**
 * units: the filtered district rows (scope, before any focus) with their prices; data: the decoded dataset.
 * Returns {mode: 'national'|'province', by: 'price'|'records', items, ids, value, total, top, hidden, high, low, records,
 * counted, zero, home}: `items` are what the map focuses (top-tier condominiums, else records), `high`/`low` the areas with
 * the highest and the lowest median, `hidden` the areas whose median hides an upper group (js/model.js#hiddenTop).
 */
export function summarizeInsight(units = [], {data, province = '', status = '', type = '', records = null, provinces = [], nameOf = c => c} = {}) {
  const scale = data.scale;
  const inScope = province ? units.filter(u => u.province === province) : units;
  const areas = province ? districtsOf(inScope, 'records') : provinceRows(units, {data, records, status, type}).map(p => ({...p, name: nameOf(p.code)}));
  const priced = areas.filter(x => x.price?.n);
  const top = leading(priced, x => x.price.tiers[4]), many = leading(areas, x => x.records);
  const lead = top.total ? top : priced.length ? {items: [], value: 0, total: 0, ranked: []} : many;
  const byMedian = [...priced].sort((a, b) => b.price.median - a.price.median || COLLATOR.compare(a.name, b.name));
  const solid = byMedian.filter(x => x.price.n >= scale.fewBelow), speak = solid.length >= 2 ? solid : byMedian;
  const held = new Set(areas.filter(x => x.records > 0).map(x => x.id));
  return {mode: province ? 'province' : 'national', by: priced.length ? 'price' : 'records', items: lead.items, ids: lead.items.map(x => x.id), value: lead.value, total: lead.total, ranked: lead.ranked,
    top, many, high: speak[0] || null, low: speak.length > 1 ? speak.at(-1) : null, few: solid.length < 2, priced: priced.length,
    hidden: hiddenTop(districtsOf(inScope, 'records'), scale),
    records: inScope.reduce((s, u) => s + unitValue(u), 0), counted: inScope.reduce((s, u) => s + (u.counted || 0), 0),
    nationalRecords: units.reduce((s, u) => s + unitValue(u), 0),
    zero: province ? [] : provinces.map(p => p.code).filter(c => !held.has(c)), home: province};
}
