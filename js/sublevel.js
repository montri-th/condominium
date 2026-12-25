/**
 * Province → district → subdistrict (แขวง/ตำบล): the price reading of a district, one level down. Pure.
 *
 * The outlines and the place of every record come from the family's shared module (js/shell/subareas.js): the outlines
 * CityMETER · Administrative Area publishes, one file per province, and `assignSubareas`. A record stands in a
 * subdistrict by the official subdistrict code the research register gives a record that passes its count rule, checked
 * against the record's own district. A point places a record only when someone has verified it: this release holds no
 * such point, so no record is placed by a point — and never one by a name. A record without a subdistrict stays counted
 * in its district and is named apart (“ยังระบุแขวง/ตำบลไม่ได้ N แห่ง”): it is never dropped.
 *
 * A figure from few prices follows the one rule of the page, as for a province and a district (js/measure.js): a
 * subdistrict with one priced condominium or more is coloured by its median on the national scale and says “จาก N แห่ง”;
 * below `scale.fewBelow` (5) its outline is dashed and it takes no rank — no subdistrict with a price stays without a
 * colour. Two things alone wait for five prices at this level: the block of price tiers and the line of an upper group a
 * low median hides. Below five the panel lists the records one by one instead, each with its own price.
 */
import {assignSubareas} from './shell/subareas.js';
import {priceSummary, filterRecords, priceOrder, subdistrictsOf} from './model.js';
import {buildMeasure} from './measure.js';
import {standingOf} from './reading.js';

/** The point of a record that may place it: only one somebody verified (data/records.json `pt`); null otherwise. */
export const verifiedPoint = r => (r?.point === 'verified' && Number.isFinite(r.lon) && Number.isFinite(r.lat) ? [r.lon, r.lat] : null);

/** Where every record of a province stands among its subdistricts: the shell's assignment (see the head of this file). */
export function placeRecords(records, store, province) {
  return assignSubareas((records || []).filter(r => r.province === province), store,
    {provinceOf: r => r.province, districtOf: r => r.district, codeOf: r => r.sub?.code || '', pointOf: verifiedPoint});
}

/** The records of a placement by the level they are known at: {records, inDistrict, inSubdistrict, unplaced, why}. */
export function placementFacts(placement) {
  const why = {code: 0, point: 0, no_point: 0, outside: 0, conflict: 0, unread: 0};
  let inDistrict = 0, inSubdistrict = 0;
  for (const p of placement?.placeOf.values() || []) { why[p.why] = (why[p.why] || 0) + 1; if (p.district) inDistrict++; if (p.code) inSubdistrict++; }
  const records = placement?.placeOf.size || 0;
  return {records, inDistrict, inSubdistrict, unplaced: records - inSubdistrict, why};
}

/**
 * The subdistricts of a district under the filters (status, use group): one row per subdistrict of the outlines — also
 * one without a record — with its records (the highest price first) and its price summary, and `lost`: the records of
 * the district no subdistrict is known for. Null until the outlines, the records and their places are in.
 */
export function subdistrictLevel(district, {store, placement, records, scale, status = '', type = ''} = {}) {
  const areas = store?.unitsOf(district) || [];
  if (!areas.length || !placement || !records) return null;
  const list = filterRecords(records.byDistrict.get(district) || [], {status, type});
  const by = new Map(areas.map(a => [a.code, []])), lost = [];
  for (const r of list) (by.get(placement.placeOf.get(r)?.code || '') || lost).push(r);
  const rows = areas.map(a => {
    const own = by.get(a.code).sort(priceOrder);
    return {id: a.code, area: a, name: a.name, nameEn: a.nameEn || '', province: a.province, district, records: own.length, counted: own.filter(r => r.counted).length, price: priceSummary(own, scale), list: own};
  });
  return {district, province: areas[0].province, areas, rows, byId: new Map(rows.map(x => [x.id, x])), lost: lost.sort(priceOrder), total: list.length};
}

/** Whether a price summary is thin: some prices, fewer than `scale.fewBelow` — a dashed outline, no rank, and at this level no tiers. */
export const tooFew = (price, scale) => Boolean(price?.n) && price.n < scale.fewBelow;

/**
 * What each subdistrict shows under the measure in use: js/measure.js#buildMeasure as it is, the rule of provinces and
 * districts — a price keeps its colour whatever its n, and `few` marks one from fewer than five condominiums (the dashed
 * outline, “จาก N แห่ง”, no rank). One state is this level's own: `unknown` — no record placed here while records of the
 * district have no subdistrict: not a known zero.
 */
export function subMeasure(level, {metric = 'median', scale, unit = ''} = {}) {
  const m = buildMeasure(level.rows, {metric, scale, unit}), byId = new Map();
  for (const x of level.rows) {
    const c = m.byId.get(x.id);
    byId.set(x.id, !x.records && level.lost.length ? {...c, fill: null, ink: null, plate: false, outline: null, value: null, state: 'unknown', few: false} : c);
  }
  const count = test => [...byId.values()].filter(test).length;
  return {...m, byId, zeroCount: count(x => x.state === 'measured_zero'), noDataCount: count(x => x.state === 'no_data'), fewCount: count(x => x.few), unknownCount: count(x => x.state === 'unknown')};
}

/**
 * A subdistrict: its price reading and its place among the subdistricts of its district, and its records one by one.
 * `few`: one to four prices — the median still stands with its n, but there are no tiers, no line of a hidden upper group
 * and no place among the peers: the records are read one by one; `unknown`: no record placed here, not a known zero.
 */
export function buildSubProfile(code, level, {scale} = {}) {
  const row = level?.byId.get(code);
  if (!row) return null;
  const price = row.price, few = tooFew(price, scale);
  return {row, area: row.area, district: level.district, province: level.province, price, few,
    hidden: !few && Boolean(price.n) && price.median < scale.median && price.holding > 0,
    standing: few ? null : standingOf(code, level.rows),
    records: row.list, share: {value: row.records, total: level.total}, lost: level.lost.length,
    unknown: !row.records && level.lost.length > 0, siblings: level.rows.length};
}

/**
 * The subdistricts of a district as the district's panel lists them: those ranked by their median (five prices or more,
 * the highest first), those that take no rank (one to four prices: the median with its n, the highest first; then records
 * without a price), how many hold no record, and the records no subdistrict is known for.
 */
export function subdistrictList(level, scale) {
  const held = level.rows.filter(x => x.records > 0);
  return {...split(held, scale), empty: level.rows.length - held.length, lost: level.lost.length, total: level.total, clickable: true};
}
const split = (held, scale) => ({
  ranked: held.filter(x => x.price.n >= scale.fewBelow).sort((a, b) => b.price.median - a.price.median || b.records - a.records || (a.id < b.id ? -1 : 1)),
  thin: held.filter(x => x.price.n < scale.fewBelow).sort((a, b) => (b.price.median ?? -1) - (a.price.median ?? -1) || b.records - a.records || (a.id < b.id ? -1 : 1)),
});
/**
 * The same list on a site that does not carry the outlines: by the records' own subdistrict codes (js/model.js
 * #subdistrictsOf), not to be opened, and how many subdistricts hold no record is not known (`empty` null).
 */
export function subdistrictListByCode(records, scale) {
  const rows = subdistrictsOf(records, scale);
  const held = rows.filter(x => x.code).map(x => ({id: x.code, area: null, name: x.name, nameEn: '', records: x.records, counted: x.counted, price: x.price}));
  return {...split(held, scale), empty: null, lost: rows.find(x => !x.code)?.records || 0, total: records.length, clickable: false};
}
