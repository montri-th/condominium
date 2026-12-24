/**
 * View models of the reading panel. Pure: data in, plain objects out (js/panel.js renders them).
 *
 * One grain (DATA_METHOD.md §1): the appraisal record. The measure is read over the records by the province and the
 * district the page shows each in. Every view model carries both numbers (shown at the owner's request): the records it holds
 * and how many of them pass the research register's count rule. A price is the Treasury Department's official
 * appraisal, never a market price; a point is a reference the appraisal list holds for the record id, not verified.
 */
import {summarize, groupMixOf, statusMixOf, provinceTotals, districtsOf, unitValue, unitOrder, recordOrder, priceOf, priceSummary, subdistrictsOf,
  filterUnits, filterRecords, inStatus, tableCount, tableGroups, COHORTS} from './model.js';

const COLLATOR = new Intl.Collator('th');

/** Provinces ranked by the measure (each with its records and how many pass the count rule). */
export function rankProvinces(units, {nameOf = c => c} = {}) {
  return [...provinceTotals(units).values()].map(p => ({...p, id: p.code, name: nameOf(p.code)}))
    .filter(p => p.value > 0).sort((a, b) => b.value - a.value || COLLATOR.compare(a.name, b.name));
}

/**
 * The price summary of a scope from the data file: of the whole country or one province under the status filter and the
 * use group (null for a waiting status: the file carries none).
 */
export function scopePrice(data, {province = '', status = '', type = ''} = {}) {
  const row = province ? data.areaTotals.get(province) : data.country;
  const k = type ? data.groups.findIndex(g => g.id === type) : -1;
  const list = status === '' ? row?.pa : status === 'counted' ? row?.pc : null;
  return list ? priceOf(list[k + 1]) : null;
}

/**
 * The overview of the selection: Thailand, or the province of the จังหวัด filter.
 * units: district rows of the scope (the province's, or every one) under the filters; allUnits: every district row of
 * the filters without the province (the province's national rank); records: the decoded records (null while loading).
 */
export function buildOverview(units, {data, province = '', status = '', type = '', allUnits = units, nameOf = c => c, records = null, points = null} = {}) {
  const summary = summarize(units);
  let price = scopePrice(data, {province, status, type});
  // A waiting status: the file carries no summary; it is read from the records once they are in.
  if (!price && records) price = priceSummary(filterRecords(records.records, {status, type, province}));
  const overview = {
    province, status, type, summary, price,
    // Records per status of the place whatever the status filter: the bars keep the whole picture (a status filter
    // drops the district rows without such a record, so the rows of the place are read again without it).
    statuses: statusMixOf(filterUnits(data.units, {province}, data.groups), data.groups, type),
    groups: groupMixOf(units, data.groups),
    points: points && records ? pointFacts(filterRecords(records.records, {status, type, province})) : null,
  };
  if (!province) overview.provinces = rankProvinces(units, {nameOf});
  else {
    overview.districts = districtsOf(units.filter(u => u.province === province)).filter(x => x.value > 0);
    const ranked = rankProvinces(allUnits, {nameOf});
    const i = ranked.findIndex(p => p.code === province);
    overview.rank = i >= 0 ? {rank: i + 1, of: ranked.length} : null;
  }
  return overview;
}

/** How the records of a scope stand on the map: with a drawn point (all of them unverified here), and without one by reason. */
export function pointFacts(records) {
  const by = {verified: 0, unverified: 0, held: 0, conflict: 0, outside: 0, none: 0};
  for (const r of records) by[r.point] = (by[r.point] || 0) + 1;
  return {records: records.length, drawn: by.verified + by.unverified, ...by};
}

/**
 * A district (เขต/อำเภอ): its records by status and use group, its share and rank in the province, its subdistricts
 * and its records (once data/records.json is in), most floors first. `unit` is the district row under the filters.
 */
export function buildDistrictProfile(unit, {data, records = null, status = '', type = '', units = data.units} = {}) {
  const inProvince = units.filter(u => u.province === unit.province);
  const ranked = districtsOf(inProvince).filter(x => x.value > 0);
  const i = ranked.findIndex(x => x.id === unit.id);
  const provinceTotal = inProvince.reduce((s, u) => s + unitValue(u), 0);
  const base = unit.base || unit;
  const k = type ? data.groups.findIndex(g => g.id === type) : -1;
  const list = records ? filterRecords(records.byDistrict.get(unit.id) || [], {status, type}).sort(recordOrder) : null;
  let price = unit.price ? priceOf(unit.price) : null;
  if (!price && list) price = priceSummary(list);
  return {unit, status, type,
    statuses: COHORTS.map(id => ({id, records: tableCount(base.m, id, k)})),
    groups: tableGroups(base.m, status).map((v, j) => ({...data.groups[j], records: v, value: v, count: v})),
    rank: i >= 0 ? {rank: i + 1, of: ranked.length} : null, share: {value: unitValue(unit), total: provinceTotal}, price,
    subdistricts: list ? subdistrictsOf(list) : null, records: list, recordsLoaded: Boolean(records),
    points: list ? pointFacts(list) : null};
}

/** An appraisal record: its district row, the other records at its point, and its price sets in reading order. */
export function buildRecordProfile(record, {data, atPoint = [], pointsLoaded = false} = {}) {
  const unit = record.unit || data.units.find(u => u.id === record.district) || null;
  const point = Number.isFinite(record.lon) && Number.isFinite(record.lat) ? [record.lon, record.lat] : null;
  return {record, unit, point, atPoint: point ? atPoint : [], pointsLoaded};
}

/** Share helpers for the charts and tests. */
export const totalOf = units => units.reduce((s, u) => s + unitValue(u), 0);
export {unitOrder, inStatus};

/**
 * What a search finds (the finder above the overview): provinces and districts by name, and records by name,
 * subdistrict, use or id once data/records.json is in. The search never narrows the measure: the totals stay those of
 * the filters.
 */
export function buildSearch(query, {data, records = null, index = null, provinces = [], limit = 8} = {}) {
  const q = String(query || '').toLocaleLowerCase('th-TH').trim();
  if (!q) return null;
  const hit = v => String(v || '').toLocaleLowerCase('th-TH').includes(q);
  const prov = provinces.filter(p => hit(p.th) || hit(p.en));
  const units = data.units.filter(u => hit(u.name) || hit(u.nameEn)).sort(unitOrder);
  const recs = records ? records.records.filter(r => r.search.includes(q)).sort(recordOrder) : null;
  return {query: String(query).trim(), provinces: prov, units: units.slice(0, limit), unitCount: units.length,
    records: recs ? recs.slice(0, limit) : null, recordCount: recs ? recs.length : null, index};
}
