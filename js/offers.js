/**
 * What listings ask in the condominium on screen. CityMETER · Condo for Sale and CityMETER · Condo for Rent each publish one small
 * file of their own medians per condominium of this register (their data/pair.json: listings, the median amount of a whole room, the
 * median per square metre). This page reads both when a condominium opens, never before; a site that does not hold one of them has
 * no file, and its line stays out. What a listing asks is no appraisal and no price paid: the two are never set into one figure here.
 */
export const OFFERS = Object.freeze([
  {offer: 'sale', path: '../condosale/', th: 'ประกาศขาย', en: 'sale listing', shortTh: 'ขาย', shortEn: 'for sale'},
  {offer: 'rent', path: '../condorent/', th: 'ประกาศเช่า', en: 'rent listing', shortTh: 'เช่า', shortEn: 'for rent'},
]);
const FILE = 'data/pair.json';

/** One file as a page reads it: {offer, readOn, dataset, byId: Map(id → {n, ask, sqm})}, or null for a file of another shape. */
export function decodeOffer(json) {
  const o = OFFERS.find(x => x.offer === json?.meta?.offer);
  if (!o || ![json.id, json.n, json.ask, json.sqm].every(Array.isArray) || [json.n, json.ask, json.sqm].some(x => x.length !== json.id.length)) return null;
  return {...o, readOn: json.meta.readOn || '', dataset: json.meta.dataset || '', byId: new Map(json.id.map((id, i) => [id, {n: json.n[i], ask: json.ask[i], sqm: json.sqm[i]}]))};
}
let asked = null;
/** Both files, asked for once: a promise of the list of those the site holds. */
export const loadOffers = ({fetcher = globalThis.fetch, base = globalThis.document?.baseURI} = {}) => (asked ||= Promise.all(OFFERS.map(o => Promise.resolve()
  .then(() => fetcher(new URL(o.path + FILE, base).href)).then(r => (r.ok ? r.json() : null)).then(decodeOffer).catch(() => null))).then(list => list.filter(Boolean)));

/** What the listings of one condominium ask: [{offer, path, …, n, ask, sqm}], the offers without a listing there left out. */
export const offersOf = (files, id) => (files || []).filter(f => f.byId.get(id)?.n).map(({byId, ...f}) => ({...f, ...byId.get(id)}));
