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
 * Four measures (a contract, DATA_METHOD.md §1), the first is the page's own reading:
 *   median  — the median of the area's condominiums' own median appraisal prices for residential units (baht per sq m)
 *   upper   — the area's upper level: the 90th percentile of its condominiums' highest residential price
 *   top     — how many of its condominiums hold a residential unit priced in the country's top 10 %
 *   records — the appraisal records the filters keep (“รายการ”, LDS `count`)
 * Prices read on one national scale (js/scales.js#createPriceScale); `top` and `records` are totals (LDS `count`). A price
 * is the Treasury Department's official appraisal: it stands for the price level of the homes, never for what the people
 * who live there earn. One “แห่ง” of the page is one record of the list; a large project may have several.
 * At the owner's request the page shows EVERY record, each with its status (js/model.js#COHORTS): `counted` passes the
 * research register's count rule; `area_conflict` and `no_area` wait for a check. The status filter narrows every measure
 * to one of them; every total says how many of its records pass the count rule.
 * A use group (from the explicit lists of scripts/dataset.json) narrows the measures to the records of that group.
 * Nothing here merges, moves or mutates a record.
 */
import {productionHref} from './shell/area-path.js';
import {createPriceScale} from './scales.js';

export const METRICS = Object.freeze({
  median: Object.freeze({id: 'median', kind: 'price', label: 'ค่ากลาง', labelEn: 'Median', title: 'ราคาประเมินค่ากลางของคอนโดในพื้นที่', titleEn: 'Median appraisal price of the area’s condominiums'}),
  upper: Object.freeze({id: 'upper', kind: 'price', label: 'ระดับบน', labelEn: 'Upper level', title: 'ราคาประเมินระดับบน: คอนโด 9 ใน 10 แห่งของพื้นที่มีราคาสูงสุดไม่เกินนี้', titleEn: 'Upper level: the highest price in 9 of 10 condominiums of the area is at or below this'}),
  top: Object.freeze({id: 'top', kind: 'count', label: 'คอนโดระดับบน', labelEn: 'Top condominiums', title: 'จำนวนคอนโดที่มีห้องราคาอยู่ใน 10% บนสุดของประเทศ', titleEn: 'Condominiums that hold a unit priced in the country’s top 10%'}),
  records: Object.freeze({id: 'records', kind: 'count', label: 'จำนวนรายการ', labelEn: 'Records', title: 'จำนวนรายการในบัญชีราคาประเมิน', titleEn: 'Records in the appraisal list'}),
});
export const DEFAULT_METRIC = 'median';
export const metricOf = id => METRICS[id] || METRICS[DEFAULT_METRIC];
/** Whether a measure is a price (its missing value is “no price”, never 0). */
export const isPrice = id => metricOf(id).kind === 'price';
/** The records a district row holds under the filters. */
export const unitValue = u => u?.records || 0;
/** The value of an area ({records, price}) under a measure: null where it has no price to read. */
export const valueOf = (a, metric = DEFAULT_METRIC) => (metric === 'records' ? a?.records || 0 : !a?.price?.n ? null : metric === 'top' ? a.price.holding : a.price[metric] ?? null);

/** The status of a record (scripts/dataset.json `status`; the words come with the data, meta.status). */
export const COHORTS = Object.freeze(['counted', 'area_conflict', 'no_area']);
/** The values of the status filter: every record, those that pass the count rule, those that wait (each reason). */
export const STATUS_FILTERS = Object.freeze(['', 'counted', 'waiting', 'area_conflict', 'no_area']);
/** The rows of a district's status × group table a status filter keeps. */
export const cohortRows = status => (status === 'counted' ? [0] : status === 'waiting' ? [1, 2] : status === 'area_conflict' ? [1] : status === 'no_area' ? [2] : [0, 1, 2]);
/** What stands for a record's point (scripts/build-data.py POINT_CODES): only the first two are drawn. */
export const POINT_CODES = Object.freeze(['verified', 'unverified', 'held', 'conflict', 'outside', 'none']);
export const isDrawn = code => code === 'verified' || code === 'unverified';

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

const NO_PRICE = Object.freeze({n: 0, median: null, from: '', to: '', undated: 0, upper: null, holding: 0, tiers: Object.freeze([0, 0, 0, 0, 0]), topUnits: 0, topKnown: 0});
/**
 * A price summary of an area as the data file writes it (meta.price.summary) → an object: n records with a residential
 * price, their median, the range of announcement dates and how many state none, the upper level, how many hold a unit in
 * the country's top tier, the records per national tier (by their own median), and the units of the top-tier records
 * with how many of them the units are known for. No price → n = 0 and nulls, never a price of 0.
 */
export const priceOf = p => (Array.isArray(p) && p.length ? {n: p[0], median: p[1], from: p[2] || '', to: p[3] || '', undated: p[4] || 0, upper: p[5], holding: p[6], tiers: p.slice(7, 12), topUnits: p[12], topKnown: p[13]} : NO_PRICE);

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
  return list ? priceOf(list[k + 1]) : null;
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
      price: priceOf(D.pa[i]?.[0]), count: 1, base: null};
    u.search = lower([u.name, u.nameEn, provinceName(province), provinceEn(province)].join(' '));
    return u;
  });
  const A = json.areas;
  const areaTotals = new Map(codes.map((c, i) => [c, {code: c, m: A.m[i], pa: A.pa[i], pc: A.pc[i], records: tableCount(A.m[i]), counted: tableCount(A.m[i], 'counted')}]));
  const country = {m: json.country.m, pa: json.country.pa, pc: json.country.pc, records: tableCount(json.country.m), counted: tableCount(json.country.m, 'counted')};
  return {meta, scale: createPriceScale(meta.price), groups, groupById: new Map(groups.map(g => [g.id, g])), units, provinces: codes, areaTotals, country};
}

const groupIndex = (groups, id) => groups.findIndex(g => g.id === id);

/**
 * District rows under the filters: the status and the use group (`type`) narrow every row to the records they keep (a
 * row without any leaves the scope); province; search over the district and its province. Each row carries `records`
 * (the measure), `counted` and `waiting` of those records, `groups` (per use group, under the status) and `price` (null for
 * a waiting status, whose summaries the file does not carry: `withRecordPrices` reads them from the records).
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

/** District rows whose price summary the file does not carry (a waiting status), read from the records once they are in. */
export function withRecordPrices(units, records, scale, {status = '', type = ''} = {}) {
  if (!records || !units.some(u => u.price === null)) return units;
  return units.map(u => (u.price !== null ? u : {...u, price: priceSummary((records.byDistrict.get(u.id) || []).filter(r => inStatus(r, status) && (!type || r.group?.id === type)), scale)}));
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

/** Per-province totals of a set of district rows: Map(code → {code, value, count, records, counted}), `value` = records. */
export function provinceTotals(units) {
  const by = new Map();
  for (const u of units) {
    let p = by.get(u.province);
    if (!p) by.set(u.province, p = {code: u.province, value: 0, count: 0, records: 0, counted: 0});
    p.value += unitValue(u); p.count++; p.records += u.records || 0; p.counted += u.counted || 0;
  }
  return by;
}

/**
 * The provinces of a set of district rows with their own price summary (a median is never made from medians of districts):
 * [{code, id, records, counted, count, price}]. `data` carries the summaries under the filters; under a waiting status they
 * are read from the records (null until those are in).
 */
export function provinceRows(units, {data, records = null, status = '', type = ''} = {}) {
  const k = type ? groupIndex(data.groups, type) : -1;
  return [...provinceTotals(units).values()].map(p => {
    const row = data.areaTotals.get(p.code);
    let price = row ? areaPrice(row, status, k) : null;
    if (price === null && records) price = priceSummary(records.records.filter(r => r.province === p.code && inStatus(r, status) && (!type || r.group?.id === type)), data.scale);
    return {...p, id: p.code, price};
  });
}

/** Areas ranked by a measure (those without a value under it leave the list), ties by name; `value` is the measure's. */
export function rankAreas(rows, metric = DEFAULT_METRIC, nameOf = x => x.name) {
  return rows.map(x => ({...x, value: valueOf(x, metric)})).filter(x => x.value !== null && (isPrice(metric) || x.value > 0))
    .sort((a, b) => b.value - a.value || COLLATOR.compare(nameOf(a), nameOf(b)));
}

/** District rows ranked by a measure: {id, name, value, records, price, …}. */
export function districtsOf(units, metric = 'records') {
  return rankAreas(units.map(u => ({unit: u, id: u.id, name: u.name, nameEn: u.nameEn, province: u.province, records: u.records, counted: u.counted, count: u.records, price: u.price})), metric);
}

/**
 * Areas whose median hides an upper group: the area's median stands below the country's median, and at least one of its
 * condominiums holds a unit priced in the country's top 10 %. Ranked by the condominiums that are of the top tier by their
 * own median, then by those that hold a top-tier unit, then by the upper level — never by the area's median.
 */
export function hiddenTop(rows, scale) {
  return rows.filter(x => x.price?.n && x.price.median < scale.median && x.price.holding > 0)
    .sort((a, b) => b.price.tiers[4] - a.price.tiers[4] || b.price.holding - a.price.holding || b.price.upper - a.price.upper || COLLATOR.compare(a.name || '', b.name || ''));
}

/** District rows by their records (ties by name). */
export const unitOrder = (a, b) => b.records - a.records || COLLATOR.compare(a.name, b.name);

export const safeURL = value => {
  try { const u = new URL(value); return u.protocol === 'https:' && !/(^|\.)github(usercontent)?\.com$/.test(u.hostname) ? u.href : ''; } catch { return ''; }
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
  const groups = data?.groups || [], scale = data?.scale || null;
  const atLeast = new Set(json.unitsAtLeast || []);
  const records = C.id.map((id, i) => {
    const cohort = COHORTS[C.c[i]] || 'no_area';
    const placedByCode = cohort === 'counted' && C.s[i] >= 0;
    const other = C.oa[i] >= 0 ? String(others[C.oa[i]] || '').split('|') : null;
    const r = {id, kind: 'rec', index: i, name: C.name[i] || '', cohort, counted: cohort === 'counted',
      province: provinceCodes[C.p[i]] || '', district: districts[C.d[i]] || '',
      sub: C.s[i] >= 0 ? {code: subs.code[C.s[i]], name: subs.name[C.s[i]]} : null,
      // Where the page's area comes from: the register's code (the appraisal map), or the appraisal list's own labels — for a
      // record that waits, and for a counted one whose list names another district than the code (it has no subdistrict then).
      basis: placedByCode ? 'map' : 'list',
      use: uses[C.u[i]] || '', group: groups[C.g[i]] || null, buildings: C.b[i] ?? null, floors: C.f[i] ?? null,
      announced: dates[C.an[i]] || '', effective: dates[C.ef[i]] || '',
      res: span(C.res[i], true), com: span(C.com[i]), park: span(C.park[i]),
      // Residential prices under the earlier effective dates the export holds (oldest first); never read as a trend.
      old: (C.old[i] || []).map(e => ({effective: dates[e[0]] || '', min: e[1], max: e[2], median: e[3], n: e[4]})),
      // The other area statement: the appraisal map's when the list places the record, the list's when the code does.
      other: other ? {sub: other[0] || '', district: other[1] || '', province: other[2] || '', from: placedByCode ? 'list' : 'map'} : null,
      point: POINT_CODES[C.pt[i]] || 'none',
      // The section of the latest set (data/floors): building floors with a residential price, and the top floor.
      pricedFloors: C.pf?.[i] || 0, topFloor: C.tf?.[i] ?? null,
      // Units in the Department of Lands' register, when the name joins one registration for sure; `unitsAtLeast`: more may belong to it.
      units: C.un?.[i] ?? null, unitsAtLeast: atLeast.has(i),
      link: linkOf(C.lk?.[i], C.lv?.[i] === 1, json.plans?.[id], json.named?.[id]), held: C.lv?.[i] === 2};
    // National tiers (0–4) of the record's own median and of its highest price; null without a residential price.
    r.tier = r.res && scale ? scale.tierOf(r.res.median) : null;
    r.maxTier = r.res && scale ? scale.tierOf(r.res.max) : null;
    r.unit = unitById.get(r.district) || null;
    r.search = lower([r.name, r.sub?.name, r.use, id].join(' '));
    return r;
  });
  // The place of a record's median among every record with a price (1 = the highest; equal medians share a place).
  const medians = records.filter(r => r.res).map(r => r.res.median).sort((a, b) => b - a), place = new Map();
  medians.forEach((m, i) => { if (!place.has(m)) place.set(m, i + 1); });
  for (const r of records) r.rank = r.res ? {rank: place.get(r.res.median), of: medians.length} : null;
  const byId = new Map(records.map(r => [r.id, r]));
  const byDistrict = new Map();
  for (const r of records) { let l = byDistrict.get(r.district); if (!l) byDistrict.set(r.district, l = []); l.push(r); }
  return {meta: json.meta || {}, records, byId, byDistrict, counted: records.filter(r => r.counted), waiting: records.filter(r => !r.counted)};
}

/** How a building was tied to a record (scripts/building_checks.py LINK_METHODS): its name in OpenStreetMap; its position, size and floors; a check of that one record or of its evidence; or the site plan its project publishes. */
export const LINK_METHODS = Object.freeze(['name', 'size', 'checked', 'plan']);
/**
 * The 3D building(s) of a record from the data's study: {how, metres (from the list's point), p (0–1), shared (how many records
 * the same building answers to, 0 for this record alone), points ([lon, lat] inside each building; the main one first after a
 * check), agreed (at least two kinds of evidence name this building, and none another)}; null when none matches well
 * enough. Only a building no other record matches is the record's own (`own`). `shapes`: the buildings themselves, for a record
 * whose buildings no map holds yet ({name in the list, floors, ring, base?: the wider outline below floor `from`}, in the order of
 * `points`; scripts/building-plans.json). `names`: the name the list gives each building, in the order of `points`, where the
 * evidence says which building is which (scripts/building-links.json `inList`).
 */
function linkOf(v, agreed, plan, names) {
  if (!Array.isArray(v)) return null;
  const points = [];
  for (let i = 4; i + 1 < v.length; i += 2) points.push([v[i] / 1e5, v[i + 1] / 1e5]);
  const ringOf = at => at.flatMap((x, k) => (k % 2 ? [] : [[x / 1e6, at[k + 1] / 1e6]]));
  const shapes = (plan || []).map(([name, floors, ...at]) => (Array.isArray(at[0]) ? {name, floors, ring: ringOf(at[2]), base: ringOf(at[0]), from: at[1]} : {name, floors, ring: ringOf(at)}));
  return {how: LINK_METHODS[v[0]] || 'size', metres: v[1], p: v[2] / 100, shared: v[3] || 0, own: !v[3], agreed, points, ...(shapes.length ? {shapes} : {}), ...(names?.length === points.length ? {names} : {})};
}
/** What the page knows of a record's place: 'agreed' (a building of its own the evidence agrees on), 'likely' (one of its own, not yet backed twice), 'address' (the list's reference point alone). */
export const placeLevel = r => (r?.link?.own ? (r.link.agreed ? 'agreed' : 'likely') : 'address');
/** The one building (or the buildings) that stand for the record on the map, or null: a shared one is not the record's own. */
export const ownBuildings = r => (r?.link?.own ? r.link.points : null);

/** Whether a record is kept by a status filter. */
export const inStatus = (r, status = '') => (!status ? true : status === 'counted' ? r.counted : status === 'waiting' ? !r.counted : r.cohort === status);

/** Records of the filters (the table, the lists): status, use group, province, search over name, subdistrict, use and id. */
export function filterRecords(records, f = {}) {
  const q = lower(f.search).trim();
  return records.filter(r => inStatus(r, f.status) && (!f.type || r.group?.id === f.type) && (!f.province || r.province === f.province) && (!q || r.search.includes(q)));
}

/** Records in reading order: the most floors first (a record without a floor count last), then the name, then the id. */
export const recordOrder = (a, b) => (b.floors ?? -1) - (a.floors ?? -1) || COLLATOR.compare(a.name || '~', b.name || '~') || (a.id < b.id ? -1 : 1);

/** Records by price: the highest median first (a record without a residential price last), then the highest price, the name, the id. */
export const priceOrder = (a, b) => (b.res?.median ?? -1) - (a.res?.median ?? -1) || (b.res?.max ?? -1) - (a.res?.max ?? -1) || COLLATOR.compare(a.name || '~', b.name || '~') || (a.id < b.id ? -1 : 1);

/** The p-th percentile (0–100) of an ascending list by nearest rank: always a value of the list. */
export const percentileOf = (ordered, p) => (ordered.length ? ordered[Math.max(0, Math.ceil((p / 100) * ordered.length) - 1)] : null);

/** The price summary of a set of records, as scripts/build-data.py makes it for an area (see priceOf). */
export function priceSummary(records, scale) {
  const priced = records.filter(r => r.res);
  if (!priced.length) return NO_PRICE;
  const medians = priced.map(r => r.res.median).sort((a, b) => a - b), n = medians.length;
  const dates = priced.map(r => r.announced).filter(Boolean).sort();
  const tiers = [0, 0, 0, 0, 0];
  for (const r of priced) tiers[scale.tierOf(r.res.median)]++;
  const known = priced.filter(r => scale.tierOf(r.res.median) === 4 && r.units);
  return {n, median: n % 2 ? medians[(n - 1) / 2] : Math.floor((medians[n / 2 - 1] + medians[n / 2]) / 2 + 0.5),
    from: dates[0] || '', to: dates.at(-1) || '', undated: priced.filter(r => !r.announced).length,
    upper: percentileOf(priced.map(r => r.res.max).sort((a, b) => a - b), scale.upperPercentile), holding: priced.filter(r => r.res.max >= scale.topFrom).length,
    tiers, topUnits: sum(known.map(r => r.units)), topKnown: known.length};
}

/** Records per subdistrict of a district's records (a record without one — a waiting record — under '' and last), by median price when a scale is given, else most first. */
export function subdistrictsOf(records, scale = null) {
  const by = new Map();
  for (const r of records) {
    const key = r.sub?.code || '';
    let s = by.get(key);
    if (!s) by.set(key, s = {code: key, name: r.sub?.name || '', records: 0, counted: 0, list: []});
    s.records++; if (r.counted) s.counted++;
    s.list.push(r);
  }
  const rows = [...by.values()].map(({list, ...s}) => (scale ? {...s, price: priceSummary(list, scale)} : s));
  return rows.sort((a, b) => (a.code === '') - (b.code === '') || (b.price?.median ?? -1) - (a.price?.median ?? -1) || b.records - a.records || COLLATOR.compare(a.name, b.name));
}
