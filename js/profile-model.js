/**
 * View models of the reading panel. Pure: data in, plain objects out (js/panel.js renders them).
 *
 * One grain (DATA_METHOD.md §1): the appraisal record. Every view starts from the price of the homes — the area's median,
 * its upper level, how its condominiums spread over the country's price tiers, where they stand among the areas of the
 * same level — and carries both numbers of the list beside it (shown at the owner's request): the records it holds and how
 * many of them pass the research register's count rule. A price is the Treasury Department's official appraisal, never a
 * market price.
 */
import {summarize, groupMixOf, statusMixOf, districtsOf, provinceRows, rankAreas, hiddenTop, unitValue, unitOrder, priceOrder, priceOf, priceSummary,
  filterUnits, filterRecords, inStatus, isDrawn, placeLevel, tableCount, tableGroups, COHORTS, DEFAULT_METRIC} from './model.js';
import {standingOf, aroundRecord} from './reading.js';
import {subdistrictList, subdistrictListByCode} from './sublevel.js';

/** Provinces ranked by a measure, each with its records and its price summary. */
export function rankProvinces(units, {data, metric = DEFAULT_METRIC, records = null, status = '', type = '', nameOf = c => c} = {}) {
  return rankAreas(provinceRows(units, {data, records, status, type}).map(p => ({...p, name: nameOf(p.code)})), metric);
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
 * the filters without the province (the province's national place); records: the decoded records (null while loading).
 */
export function buildOverview(units, {data, metric = DEFAULT_METRIC, province = '', status = '', type = '', allUnits = units, nameOf = c => c, records = null, points = null} = {}) {
  let price = scopePrice(data, {province, status, type});
  // A waiting status: the file carries no summary; it is read from the records once they are in.
  if (!price && records) price = priceSummary(filterRecords(records.records, {status, type, province}), data.scale);
  const all = provinceRows(allUnits, {data, records, status, type}).map(p => ({...p, name: nameOf(p.code)}));
  const overview = {
    province, status, type, metric, summary: summarize(units), price,
    // Records per status of the place whatever the status filter: the bars keep the whole picture (a status filter
    // drops the district rows without such a record, so the rows of the place are read again without it).
    statuses: statusMixOf(filterUnits(data.units, {province}, data.groups), data.groups, type),
    groups: groupMixOf(units, data.groups),
    hidden: hiddenTop(districtsOf(units, 'records'), data.scale),
    points: points && records ? pointFacts(filterRecords(records.records, {status, type, province})) : null,
  };
  if (!province) overview.provinces = rankAreas(all, metric);
  else {
    overview.districts = districtsOf(units.filter(u => u.province === province), metric);
    overview.unpriced = units.filter(u => u.province === province && u.records > 0 && !u.price?.n).length;
    overview.standing = standingOf(province, all);
    overview.share = {value: summarize(units).records, total: summarize(allUnits).records};
  }
  return overview;
}

/**
 * How the records of a scope stand on the map: on a building of their own the evidence agrees on, on the probable one, at
 * the list's reference point, or without a place. `drawn` counts every record with a mark: a building found for a record
 * whose own point is held back gives it one.
 */
export function pointFacts(records) {
  const by = {verified: 0, unverified: 0, held: 0, conflict: 0, outside: 0, none: 0}, level = {agreed: 0, likely: 0, address: 0};
  let drawn = 0;
  for (const r of records) { by[r.point] = (by[r.point] || 0) + 1; level[placeLevel(r)]++; if (r.link?.own || isDrawn(r.point)) drawn++; }
  return {records: records.length, drawn, tied: level.agreed + level.likely, agreed: level.agreed, likely: level.likely, ...by};
}

/**
 * A district (เขต/อำเภอ): its price reading and its place in the province, its records (once data/records.json is in; the
 * highest price first), its subdistricts, and its records by status and use group. `unit` is the row under the filters;
 * `level` its subdistricts as the outlines place the records (js/sublevel.js), null on a site without the outlines.
 */
export function buildDistrictProfile(unit, {data, records = null, status = '', type = '', units = data.units, level = null} = {}) {
  const inProvince = units.filter(u => u.province === unit.province);
  const base = unit.base || unit;
  const k = type ? data.groups.findIndex(g => g.id === type) : -1;
  const list = records ? filterRecords(records.byDistrict.get(unit.id) || [], {status, type}).sort(priceOrder) : null;
  const price = unit.price || (list ? priceSummary(list, data.scale) : null);
  return {unit, status, type, price,
    hidden: Boolean(price?.n) && price.median < data.scale.median && price.holding > 0,
    standing: standingOf(unit.id, inProvince.map(u => (u.id === unit.id ? {...u, price} : u))),
    statuses: COHORTS.map(id => ({id, records: tableCount(base.m, id, k)})),
    groups: tableGroups(base.m, status).map((v, j) => ({...data.groups[j], records: v, value: v, count: v})),
    share: {value: unitValue(unit), total: inProvince.reduce((s, u) => s + unitValue(u), 0)},
    subdistricts: level ? subdistrictList(level, data.scale) : list ? subdistrictListByCode(list, data.scale) : null, records: list, recordsLoaded: Boolean(records),
    points: list ? pointFacts(list) : null};
}

/** An appraisal record: its district row, the other records at its point, and the condominiums round it. */
export function buildRecordProfile(record, {data, records = null, atPoint = [], pointsLoaded = false} = {}) {
  const unit = record.unit || data.units.find(u => u.id === record.district) || null;
  const point = Number.isFinite(record.lon) && Number.isFinite(record.lat) ? [record.lon, record.lat] : null;
  return {record, unit, point, atPoint: point ? atPoint : [], pointsLoaded, area: unit?.price || null, around: pointsLoaded && records ? aroundRecord(record, records.records, data.scale) : null};
}

/** Share helpers for the charts and tests. */
export const totalOf = units => units.reduce((s, u) => s + unitValue(u), 0);
export {unitOrder, inStatus};

/**
 * What a search finds (the finder above the overview): provinces and districts by name, and records by name,
 * subdistrict, use or id once data/records.json is in, the highest price first. The search never narrows the measure: the
 * totals stay those of the filters.
 */
export function buildSearch(query, {data, records = null, index = null, provinces = [], limit = 8} = {}) {
  const q = String(query || '').toLocaleLowerCase('th-TH').trim();
  if (!q) return null;
  const hit = v => String(v || '').toLocaleLowerCase('th-TH').includes(q);
  const prov = provinces.filter(p => hit(p.th) || hit(p.en));
  const units = data.units.filter(u => hit(u.name) || hit(u.nameEn)).sort(unitOrder);
  const recs = records ? records.records.filter(r => r.search.includes(q)).sort(priceOrder) : null;
  return {query: String(query).trim(), provinces: prov, units: units.slice(0, limit), unitCount: units.length,
    records: recs ? recs.slice(0, limit) : null, recordCount: recs ? recs.length : null, index};
}
