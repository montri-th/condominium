/**
 * CityMETER · Condominium — the names a reader of this page may type (js/shell/finder.js lists them and opens what they name).
 * A condominium by its registered name; a type of them.
 */
import {provinces, setProvinces, decodeDataset, decodeRecords} from './model.js';
import {buildAreaIndex} from './areas.js';

export const SEARCH_KINDS = Object.freeze([{id: 'group', auto: true}, {id: 'record'}]);
export const SEARCH_HEADS = Object.freeze([['อาคารชุด', 'คอนโดมิเนียม', 'คอนโด'], ['โครงการ'], 'เดอะ', 'condo', 'condominium', 'the']);
export const SEARCH_HINT = 'ลองชื่อคอนโด แขวง/ตำบล เขต/อำเภอ หรือจังหวัด';

export function* searchEntries({data, records, index}) {
  const byCode = new Map(provinces().map(p => [p.code, p])), places = new Map();
  for (const g of data.groups) yield {id: g.id, kind: 'group', name: g.th, nameEn: g.en, aka: [g.short]};
  for (const r of records?.records || []) {
    const key = r.district || r.province || '';
    if (!places.has(key)) { const a = index.byId.get(r.district), p = byCode.get(r.province); places.set(key, [a?.name, a?.nameEn, p?.th, p?.en]); }
    yield {id: r.id, kind: 'record', name: r.name, within: places.get(key), province: r.province || '', area: r.district || '', weight: r.units || 0, row: r};
  }
}

export function searchNote(entry, {index}) {
  if (entry.kind === 'group') return 'ประเภท';
  const r = entry.row;
  return ['คอนโด', index.byId.get(r.district)?.name, provinces().find(p => p.code === r.province)?.th].filter(Boolean).join(' · ');
}

/** The address a name opens, in the shared grammar (js/shell/url.js). */
export const searchAddress = entry => (entry.kind === 'group' ? `f.type=${encodeURIComponent(entry.id)}` : `e=record:${encodeURIComponent(entry.id)}`);

/** The files the names come from, and how they are read, for the pictures and titles of shared links. */
export const SEARCH_FILES = Object.freeze({condos: 'data/condos.json', records: 'data/records.json', index: 'data/area-index.json'});
export function searchContext(f) { setProvinces(f.index.provinces); const index = buildAreaIndex(f.index), data = decodeDataset(f.condos, index); return {data, index, records: decodeRecords(f.records, data)}; }
