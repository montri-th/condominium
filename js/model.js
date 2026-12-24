/**
 * Dataset vocabulary, decoding, shared filter and summary helpers of CityMETER · Condominium.
 *
 * data/condos.json and data/records.json are built by scripts/build-data.py from the research master “CityMETER
 * Condominium Thailand — Research Master” (registry research.TH.condominium) and from the appraisal export (the Treasury
 * Department's official appraisal prices of condominium units, as CityMETER's condominium dataset holds them). One
 * grain (DATA_METHOD.md §1):
 *   record — one appraisal record id of a condominium in the appraisal price list: its name, the use the list writes,
 *            the buildings and floors it states, its appraisal prices by class of unit for each effective date the
 *            export holds, and the area the page shows it in (province, district and — for a record of the count rule
 *            — subdistrict). An id is an appraisal record, never a project: some projects have several ids. Records
 *            load after the first paint (data/records.json); the district rows of data/condos.json are their totals
 *            (`unit` below: one row per district).
 * One measure (a contract, DATA_METHOD.md §1): records — the appraisal records the filters keep (“รายการ”, LDS `count`).
 * At the owner's request the page shows EVERY record, each with its status (js/model.js#COHORTS): `counted` passes the
 * research register's count rule; `area_conflict` and `no_area` wait for a check. The status filter narrows the measure
 * to one of them; every total says how many of its records pass the count rule.
 * A use group (from the explicit lists of scripts/dataset.json) narrows the measure to the records of that group.
 * Nothing here merges, moves or mutates a record.
 */
import {productionHref} from './shell/area-path.js';

export const METRICS = Object.freeze({
  records: Object.freeze({id: 'records', one: 'รายการ', oneEn: 'records', label: 'รายการในบัญชีราคาประเมิน', labelEn: 'Records in the appraisal list',
    subject: 'รายการในบัญชีราคาประเมิน', subjectEn: 'records in the appraisal list', per: 'รายการ'}),
});
export const metricOf = () => METRICS.records;
/** Unit words of the measure. */
export const unitWords = () => ({...METRICS.records, mode: 'records'});
/** The value a district row adds to the measure: its records under the filters. */
export const unitValue = u => u?.records || 0;
/** The value of an aggregate ({records}) under the measure. */
export const valueOf = a => a?.records || 0;

/** The status of a record (scripts/dataset.json `status`; the words come with the data, meta.status). */
export const COHORTS = Object.freeze(['counted', 'area_conflict', 'no_area']);
/** The values of the status filter: every record, those that pass the count rule, those that wait (each reason). */
export const STATUS_FILTERS = Object.freeze(['', 'counted', 'waiting', 'area_conflict', 'no_area']);
/** The rows of a district's status × group table a status filter keeps. */
export const cohortRows = status => (status === 'counted' ? [0] : status === 'waiting' ? [1, 2] : status === 'area_conflict' ? [1] : status === 'no_area' ? [2] : [0, 1, 2]);
/** What stands for a record's point (scripts/build-data.py POINT_CODES): only the first two are drawn. */
export const POINT_CODES = Object.freeze(['verified', 'unverified', 'held', 'conflict', 'outside', 'none']);
export const isDrawn = code => code === 'verified' || code === 'unverified';
/** A median over several records is shown from this many records up (the data file says the same, meta.price.minRecords). */
export const MIN_PRICE_RECORDS = 5;

/** Every province of the area index, keyed by the production route code (/v3/citymeter/{code}). */
let PROVINCE_LIST = [];
export function setProvinces(list) { PROVINCE_LIST = Object.freeze((list || []).map(p => Object.freeze({code: p.id, dopa: p.code, th: p.name, en: p.nameEn}))); }
export const provinces = () => PROVINCE_LIST;
export const provinceByCode = code => PROVINCE_LIST.find(p => p.code === String(code || '').toUpperCase()) || null;
/** Accept a production code (BKK), a DOPA code (10) or an English/Thai name; returns the production code or ''. */
export const provinceCodeFrom = value => {
  const v = String(value || '').trim();
  const p = PROVINCE_LIST.find(x => x.code === v.toUpperCase() || x.dopa === v || x.en.toLowerCase() === v.toLowerCase() || x.th === v);
  return p ? p.code : '';
};

const lower = v => String(v || '').toLocaleLowerCase('th-TH');
const COLLATOR = new Intl.Collator('th');
const sum = list => list.reduce((n, v) => n + (v || 0), 0);

/** A price summary of an area as the data file writes it → {n, median, from, to, undated}; median is null below the minimum. */
export const priceOf = p => (Array.isArray(p) ? {n: p[0] || 0, median: p[1] ?? null, from: p[2] || '', to: p[3] || '', undated: p[4] || 0} : {n: 0, median: null, from: '', to: '', undated: 0});

/** Records of a status × group table under a status filter and a use group (index −1 for every group). */
export function tableCount(m, status = '', k = -1) {
  let n = 0;
  for (const c of cohortRows(status)) n += k < 0 ? sum(m?.[c] || []) : m?.[c]?.[k] || 0;
  return n;
}
/** Records per use group of a status × group table under a status filter. */
export const tableGroups = (m, status = '') => (m?.[0] || []).map((_, k) => tableCount(m, status, k));

/**
 * The price summary the data file carries for an area under the filters: of all its records, or of those that pass the
 * count rule; null for a waiting status (the file carries none: js/model.js#priceSummary reads it from the records).
 */
function areaPrice(row, status, k) {
  const list = status === '' ? row.pa : status === 'counted' ? row.pc : null;
  return list ? list[k + 1] || null : null;
}

/**
 * Decode data/condos.json into district rows plus dictionaries. `index` (js/areas.js#buildAreaIndex) gives the names of
 * provinces and districts; every province code of the file must be a province of the index.
 */
export function decodeDataset(json, index = null) {
  if (!json?.districts?.id || !Array.isArray(json?.meta?.groups) || !json?.areas?.m || !json?.country?.m) throw new Error('Invalid condominium dataset');
  const meta = json.meta;
  const codes = json.provinces || [];
  if (index) for (const c of codes) if (!index.provinceById.get(c)) throw new Error(`Unknown province ${c}`);
  const provinceName = c => index?.provinceById.get(c)?.name || '';
  const provinceEn = c => index?.provinceById.get(c)?.nameEn || '';
  const groups = meta.groups.map((g, i) => Object.freeze({id: g.id, th: g.th, en: g.en, short: g.short || g.th, shortEn: g.shortEn || g.en, uses: g.uses || [], index: i}));

  const D = json.districts;
  const units = D.id.map((id, i) => {
    const area = index?.byId.get(id) || null;
    const province = codes[D.province[i]];
    const m = D.m[i];
    const u = {id, kind: 'unit', name: area?.name || id, nameEn: area?.nameEn || '', province, m, pa: D.pa[i], pc: D.pc[i],
      records: tableCount(m), counted: tableCount(m, 'counted'), waiting: tableCount(m, 'waiting'), groups: tableGroups(m),
      price: D.pa[i]?.[0] || null, count: 1, base: null};
    u.search = lower([u.name, u.nameEn, provinceName(province), provinceEn(province)].join(' '));
    return u;
  });
  const A = json.areas;
  const areaTotals = new Map(codes.map((c, i) => [c, {code: c, m: A.m[i], pa: A.pa[i], pc: A.pc[i], records: tableCount(A.m[i]), counted: tableCount(A.m[i], 'counted')}]));
  const country = {m: json.country.m, pa: json.country.pa, pc: json.country.pc, records: tableCount(json.country.m), counted: tableCount(json.country.m, 'counted')};
  return {meta, groups, groupById: new Map(groups.map(g => [g.id, g])), units, provinces: codes, areaTotals, country};
}

const groupIndex = (groups, id) => groups.findIndex(g => g.id === id);

/**
 * District rows under the filters: the status and the use group (`type`) narrow every row to the records they keep (a
 * row without any leaves the scope); province; search over the district and its province. Each row carries `records`
 * (the measure), `counted` and `waiting` of those records, `groups` (per use group, under the status) and `price`.
 */
export function filterUnits(units, f = {}, groups = []) {
  const q = lower(f.search).trim();
  const status = STATUS_FILTERS.includes(f.status) ? f.status : '';
  const k = f.type ? groupIndex(groups, f.type) : -1;
  if (f.type && k < 0) return [];
  const out = [];
  for (const u of units) {
    if (f.province && u.province !== f.province) continue;
    if (q && !u.search.includes(q)) continue;
    if (!status && k < 0) { out.push(u); continue; }
    const records = tableCount(u.m, status, k);
    if (!records) continue;
    const keeps = c => cohortRows(status).includes(c);
    out.push({...u, records, counted: keeps(0) ? tableCount(u.m, 'counted', k) : 0,
      waiting: (keeps(1) ? tableCount(u.m, 'area_conflict', k) : 0) + (keeps(2) ? tableCount(u.m, 'no_area', k) : 0),
      groups: tableGroups(u.m, status), price: areaPrice(u, status, k), base: u});
  }
  return out;
}

/** Totals of a set of district rows. */
export function summarize(units = []) {
  const provs = new Set();
  let records = 0, counted = 0, waiting = 0;
  for (const u of units) { records += u.records || 0; counted += u.counted || 0; waiting += u.waiting || 0; provs.add(u.province); }
  return {count: units.length, records, counted, waiting, districts: units.length, provinces: provs.size};
}

/** Records per use group of a set of district rows (under their status filter) — every group listed, zero included. */
export function groupMixOf(units, groups = []) {
  const by = groups.map(g => ({...g, records: 0, value: 0, count: 0}));
  for (const u of units) u.groups?.forEach((v, i) => { if (by[i]) { by[i].records += v; by[i].value += v; by[i].count += v; } });
  return by;
}

/**
 * Records per status of a set of district rows, whatever the status filter (the use group `type` narrows them): the
 * numbers the headline and the status bars read — [{id, records}] in the order of COHORTS.
 */
export function statusMixOf(units, groups = [], type = '') {
  const k = type ? groupIndex(groups, type) : -1;
  return COHORTS.map(id => ({id, records: units.reduce((n, u) => n + tableCount((u.base || u).m, id, k), 0)}));
}

/** Per-province totals of a set of district rows: Map(code → {code, value, count, records, counted}). */
export function provinceTotals(units) {
  const by = new Map();
  for (const u of units) {
    let p = by.get(u.province);
    if (!p) by.set(u.province, p = {code: u.province, value: 0, count: 0, records: 0, counted: 0});
    p.value += unitValue(u); p.count++; p.records += u.records || 0; p.counted += u.counted || 0;
  }
  return by;
}

/** District rows ranked by the measure (the province finding and the district chart): {id, name, value, records, …}. */
export function districtsOf(units) {
  return units.map(u => ({unit: u, id: u.id, name: u.name, nameEn: u.nameEn, province: u.province, value: unitValue(u), records: u.records, counted: u.counted, count: u.records, price: u.price}))
    .sort((a, b) => b.value - a.value || COLLATOR.compare(a.name, b.name));
}

/** District rows ranked by the measure (ties by name). */
export const unitOrder = (a, b) => b.records - a.records || COLLATOR.compare(a.name, b.name);

export const safeURL = value => {
  try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
};

/**
 * Production CityMETER: its condominium appraisal layer (`?d=condo`) shows the records by province and district — the
 * deep link of a province or a district in the shared path grammar (js/shell/area-path.js).
 */
export const PRODUCTION_DATASET = 'condo';
export function productionLink({province = '', district = ''} = {}) {
  if (!province) return productionHref(PRODUCTION_DATASET);
  return productionHref(PRODUCTION_DATASET, district ? {province, kind: 'D', code: district} : {province, kind: 'P', code: ''});
}

/* ---------- records (data/records.json, after the first paint) ---------- */

const span = (v, median = false) => (Array.isArray(v) ? (median ? {min: v[0], max: v[1], median: v[2], n: v[3]} : {min: v[0], max: v[1], n: v[2]}) : null);

/**
 * Decode data/records.json: one object per appraisal record id, with its district row. `data` is the decoded condos
 * dataset (its district rows and groups). Every record has a province and a district; a subdistrict only when the
 * record passes the count rule (the appraisal list states none).
 */
export function decodeRecords(json, data) {
  if (!json?.cols?.id || !Array.isArray(json.cols.id)) throw new Error('Invalid records file');
  const C = json.cols, provinceCodes = json.provinces || [], districts = json.districts || [], subs = json.subdistricts || {code: [], name: []};
  const uses = json.uses || [], dates = json.dates || [], others = json.otherAreas || [];
  const unitById = new Map((data?.units || []).map(u => [u.id, u]));
  const groups = data?.groups || [];
  const records = C.id.map((id, i) => {
    const cohort = COHORTS[C.c[i]] || 'no_area';
    const other = C.oa[i] >= 0 ? String(others[C.oa[i]] || '').split('|') : null;
    const r = {id, kind: 'rec', index: i, name: C.name[i] || '', cohort, counted: cohort === 'counted',
      province: provinceCodes[C.p[i]] || '', district: districts[C.d[i]] || '',
      sub: C.s[i] >= 0 ? {code: subs.code[C.s[i]], name: subs.name[C.s[i]]} : null,
      // Where the page's area comes from: the appraisal map (a record of the count rule) or the appraisal list's labels.
      basis: cohort === 'counted' ? 'map' : 'list',
      use: uses[C.u[i]] || '', group: groups[C.g[i]] || null, buildings: C.b[i] ?? null, floors: C.f[i] ?? null,
      announced: dates[C.an[i]] || '', effective: dates[C.ef[i]] || '',
      res: span(C.res[i], true), com: span(C.com[i]), park: span(C.park[i]),
      // Residential prices under the earlier effective dates the export holds (oldest first); never read as a trend.
      old: (C.old[i] || []).map(e => ({effective: dates[e[0]] || '', min: e[1], max: e[2], median: e[3], n: e[4]})),
      // The other area statement: the appraisal list's (a counted record) or the appraisal map's (an area conflict).
      other: other ? {sub: other[0] || '', district: other[1] || '', province: other[2] || '', from: cohort === 'counted' ? 'list' : 'map'} : null,
      point: POINT_CODES[C.pt[i]] || 'none'};
    r.unit = unitById.get(r.district) || null;
    r.search = lower([r.name, r.sub?.name, r.use, id].join(' '));
    return r;
  });
  const byId = new Map(records.map(r => [r.id, r]));
  const byDistrict = new Map();
  for (const r of records) { let l = byDistrict.get(r.district); if (!l) byDistrict.set(r.district, l = []); l.push(r); }
  return {meta: json.meta || {}, records, byId, byDistrict, counted: records.filter(r => r.counted), waiting: records.filter(r => !r.counted)};
}

/** Whether a record is kept by a status filter. */
export const inStatus = (r, status = '') => (!status ? true : status === 'counted' ? r.counted : status === 'waiting' ? !r.counted : r.cohort === status);

/** Records of the filters (the table, the lists): status, use group, province, search over name, subdistrict, use and id. */
export function filterRecords(records, f = {}) {
  const q = lower(f.search).trim();
  return records.filter(r => inStatus(r, f.status) && (!f.type || r.group?.id === f.type) && (!f.province || r.province === f.province) && (!q || r.search.includes(q)));
}

/** Records in reading order: the most floors first (a record without a floor count last), then the name, then the id. */
export const recordOrder = (a, b) => (b.floors ?? -1) - (a.floors ?? -1) || COLLATOR.compare(a.name || '~', b.name || '~') || (a.id < b.id ? -1 : 1);

/**
 * The price summary of a set of records, as scripts/build-data.py makes it for an area: n records with a price for
 * residential units, the median of their medians from MIN_PRICE_RECORDS up, and the range of their announcement dates.
 */
export function priceSummary(records, min = MIN_PRICE_RECORDS) {
  const priced = records.filter(r => r.res);
  const medians = priced.map(r => r.res.median).sort((a, b) => a - b), n = medians.length;
  const mid = !n ? null : n % 2 ? medians[(n - 1) / 2] : Math.floor((medians[n / 2 - 1] + medians[n / 2]) / 2 + 0.5);
  const dates = priced.map(r => r.announced).filter(Boolean).sort();
  return {n, median: n >= min ? mid : null, from: dates[0] || '', to: dates.at(-1) || '', undated: priced.filter(r => !r.announced).length};
}

/** Records per subdistrict of a district's records (a record without one — a waiting record — under ''), most first. */
export function subdistrictsOf(records) {
  const by = new Map();
  for (const r of records) {
    const key = r.sub?.code || '';
    let s = by.get(key);
    if (!s) by.set(key, s = {code: key, name: r.sub?.name || '', records: 0, counted: 0});
    s.records++; if (r.counted) s.counted++;
  }
  return [...by.values()].sort((a, b) => (a.code === '') - (b.code === '') || b.records - a.records || COLLATOR.compare(a.name, b.name));
}
