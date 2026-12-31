/**
 * The condominiums on the map: one mark per record that has a place on it, in the colour of its own median appraisal price
 * on the national scale (js/scales.js#createPriceScale), neutral when it has no residential price.
 *
 * Where a mark stands, told by its shape and in words (legend, the mark's label, the record's panel), never by colour alone:
 *   disc   on a building of its own: one the evidence agrees on, or the probable one (the same name in OpenStreetMap, or
 *          position, size and floors); the record's panel says which of the two (DATA_METHOD.md §4)
 *   ring   at the reference point the appraisal list holds for the record id, the address alone: no building matched well
 *          enough, one that several records match, or one the evidence contradicts
 * The builder leaves out a point the research register holds or finds in conflict and a point outside the record's province
 * (scripts/build-data.py). The records that share a reference point stay separate records: one ring with their count, in
 * the colour of the median of their medians, and the open record's panel names them all — a shared point is a shared
 * reference, often the buildings or phases of one project, never the position of each.
 *
 * Marks show from MARK_ZOOM (the province's district fills carry the reading below it), from OPEN_ZOOM once a district or a
 * record is open; the records of the open district or the chosen province full size, the others smaller. Names and prices
 * are HTML tags over the marks (js/app.js#recordTagItems). Colours: the data scale and foundation tokens of assets/theme.css.
 */
import {GEOJSON_MAXZOOM} from './map-layers.js';
import {LANG} from './shell/i18n.js';
import {priceOrder, priceSummary, ownBuildings, placeLevel} from './model.js';
import {num, placesText, recordsText} from './words.js';

export const OPEN_ZOOM = 9.5, MARK_ZOOM = 12;
export const RECORD_LAYERS = Object.freeze({edge: 'record-edge', ring: 'record-ring', hole: 'record-hole', count: 'record-count', selected: 'record-selected'});
const SOURCE = 'record-points', SELECTED = 'record-selected';
const EMPTY = Object.freeze({type: 'FeatureCollection', features: []});
/** What a mark says of the record's place (js/model.js#placeLevel), Thai and English. */
const PLACE_WORDS = Object.freeze({agreed: ['หลักฐานตรงกันว่าอยู่อาคารนี้', 'the evidence agrees on this building'], likely: ['อาคารที่น่าจะใช่', 'the probable building'], address: ['รู้แค่ที่อยู่', 'address only']});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/**
 * Attach the reference point to every record that has a drawn one (r.lon, r.lat, r.at = the key of its point) and group the
 * records by point. data/record-points.json lists x and y (× 100,000; null for a record without a drawn point) in the order
 * of data/records.json; a file of another length, or a point on a record whose point code is not a drawn one, is refused.
 * Pure.
 */
export function decodeRecordPoints(json, records) {
  const list = records?.records || [];
  if (!Array.isArray(json?.x) || !Array.isArray(json?.y) || json.x.length !== list.length || json.y.length !== list.length) {
    throw new Error('Invalid record points file');
  }
  const byKey = new Map();
  list.forEach((r, i) => {
    const x = json.x[i], y = json.y[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (r.point !== 'verified' && r.point !== 'unverified') throw new Error('Invalid record points file');
    const key = `${x},${y}`;
    r.lon = x / 1e5; r.lat = y / 1e5; r.at = key;
    let at = byKey.get(key);
    if (!at) byKey.set(key, at = []);
    at.push(r);
  });
  // The records at one point in reading order: the highest price first, then the name.
  for (const at of byKey.values()) at.sort(priceOrder);
  // A record whose own point is held back, but whose building is known.
  return {meta: json.meta || {}, byKey, keys: [...byKey.keys()], placed: list.filter(r => !r.at && ownBuildings(r))};
}

/** The other records at the record's reference point (reading order), [] for a record alone at its point or without one. */
export function recordsAtPoint(points, record) {
  const at = record?.at ? points?.byKey.get(record.at) || [] : [];
  return at.filter(r => r !== record);
}

/**
 * The marks: [{key, at: [lon, lat], tied, records}] — a record tied to its own building stands on it alone, the others at
 * their reference point, together when they share it. Made once per load. Pure.
 */
export function marksOf(points) {
  const marks = [];
  for (const [key, list] of points?.byKey || []) {
    const loose = [];
    for (const r of list) { const own = ownBuildings(r); if (own) marks.push({key: `b:${r.id}`, at: own[0], tied: true, records: [r]}); else loose.push(r); }
    if (loose.length) marks.push({key, at: [loose[0].lon, loose[0].lat], tied: false, records: loose});
  }
  for (const r of points?.placed || []) marks.push({key: `b:${r.id}`, at: ownBuildings(r)[0], tied: true, records: [r]});
  return marks;
}

/**
 * The marks as GeoJSON for the shown records (`visible`: a Set, null for all): `n` records, `v` the price the mark shows (the
 * record's median, or the median of the medians at a shared point; absent without one), `fill`, `tied`, and `focus`: 1 when
 * one of its records passes `inFocus` (null: all). Pure.
 */
export function markCollection(marks, {scale, visible = null, inFocus = null, neutral = '#D5DAD6'} = {}) {
  const features = [];
  marks.forEach((m, i) => {
    const list = visible ? m.records.filter(r => visible.has(r)) : m.records;
    if (!list.length) return;
    const price = list.length > 1 ? priceSummary(list, scale).median : list[0].res?.median ?? null;
    features.push({type: 'Feature', id: i, geometry: {type: 'Point', coordinates: m.at},
      properties: {key: m.key, n: list.length, ...(price == null ? {} : {v: price}), fill: price == null ? neutral : scale.fillOf(price), tied: m.tied ? 1 : 0, focus: !inFocus || list.some(inFocus) ? 1 : 0}});
  });
  return {type: 'FeatureCollection', features};
}

/** The words of a mark: a record's name and price, or how many records share the point and the median of their medians. */
export function markText(m, {unit = '', lang = LANG, scale} = {}) {
  const e = lang === 'en';
  if (m.records.length > 1) {
    const p = priceSummary(m.records, scale);
    return {name: recordsText(m.records.length, lang), price: p.median, title: `${e ? `${recordsText(m.records.length, lang)} at one reference point` : `${recordsText(m.records.length, lang)}ใช้จุดอ้างอิงเดียวกัน`}${p.n ? ` · ${e ? 'median' : 'ค่ากลาง'} ${num(p.median, lang)} ${unit} ${e ? `from ${placesText(p.n, lang)}` : `จาก ${placesText(p.n, lang)}`}` : ''}`};
  }
  const r = m.records[0];
  return {name: r.name, price: r.res?.median ?? null, title: `${r.name}${r.res ? ` · ${e ? 'median' : 'ค่ากลาง'} ${num(r.res.median, lang)} ${unit}` : ` · ${e ? 'no residential price' : 'ไม่มีราคาห้องพักอาศัย'}`} · ${PLACE_WORDS[placeLevel(r)][e ? 1 : 0]}`};
}

export function installRecordPoints(map, {beforeId} = {}) {
  map.addSource(SOURCE, {type: 'geojson', data: EMPTY, maxzoom: GEOJSON_MAXZOOM});
  map.addSource(SELECTED, {type: 'geojson', data: EMPTY, maxzoom: GEOJSON_MAXZOOM});
  // Zoom on the outside (MapLibre takes ['zoom'] only as the input of a top-level interpolate). Out of focus: smaller, never paler.
  const radius = k => ['+', ['*', 3.4 * k, ['case', ['==', ['get', 'focus'], 1], 1, 0.68]], ['case', ['>', ['get', 'n'], 1], 3 * Math.min(k, 1.6), 0]];
  const zoomed = at => ['interpolate', ['linear'], ['zoom'], OPEN_ZOOM, at(1), 13, at(1.55), 16, at(2.2)];
  const paint = () => {
    const card = cssVar('--surface-card', '#FCFCFA'), ink = cssVar('--text-primary', '#182327');
    return {
      edge: {'circle-radius': zoomed(k => ['+', radius(k), 1.1]), 'circle-color': ink},
      ring: {'circle-radius': zoomed(radius), 'circle-color': ['get', 'fill']},
      // The open centre: room for the count at a shared point, a small hole for a record alone.
      hole: {'circle-radius': zoomed(k => ['case', ['>', ['get', 'n'], 1], ['-', radius(k), 2.8], ['*', radius(k), 0.42]]), 'circle-color': card},
      count: {'text-color': ink},
      selected: {'circle-radius': ['interpolate', ['linear'], ['zoom'], OPEN_ZOOM, 9, 16, 15], 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': cssVar('--map-selected-stroke', '#176B82'), 'circle-stroke-width': 2.5},
    };
  };
  const p = paint();
  const mark = (id, more) => map.addLayer({id, type: 'circle', source: SOURCE, minzoom: MARK_ZOOM, layout: {'circle-sort-key': ['+', ['*', 1000000, ['get', 'focus']], ['coalesce', ['get', 'v'], 0]]}, ...more}, beforeId);
  mark(RECORD_LAYERS.edge, {paint: p.edge});
  mark(RECORD_LAYERS.ring, {paint: p.ring});
  mark(RECORD_LAYERS.hole, {paint: p.hole, filter: ['==', ['get', 'tied'], 0]});
  // A shared point says how many records it holds, inside its ring.
  map.addLayer({id: RECORD_LAYERS.count, type: 'symbol', source: SOURCE, minzoom: MARK_ZOOM, filter: ['>', ['get', 'n'], 1],
    layout: {'text-field': ['to-string', ['get', 'n']], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-allow-overlap': true, 'text-ignore-placement': true}, paint: p.count}, beforeId);
  map.addLayer({id: RECORD_LAYERS.selected, type: 'circle', source: SELECTED, paint: p.selected}, beforeId);
  let last = null, from = MARK_ZOOM, left = '';

  /**
   * Draw the marks (a new collection only when it changed), from zoom `minZoom`, without the keys of `without` (records whose
   * building is drawn), and ring the open record's place (null for none).
   */
  function update({points = EMPTY, selected = null, minZoom = MARK_ZOOM, without = []} = {}) {
    if (without.join() !== left) {
      left = without.join();
      const stay = without.length ? ['!', ['in', ['get', 'key'], ['literal', without]]] : null;
      for (const id of [RECORD_LAYERS.edge, RECORD_LAYERS.ring]) if (map.getLayer(id)) map.setFilter(id, stay);
    }
    if (points !== last) { map.getSource(SOURCE)?.setData(points); last = points; }
    if (minZoom !== from) { from = minZoom; for (const id of [RECORD_LAYERS.edge, RECORD_LAYERS.ring, RECORD_LAYERS.hole, RECORD_LAYERS.count]) if (map.getLayer(id)) map.setLayerZoomRange(id, minZoom, 24); }
    map.getSource(SELECTED)?.setData(selected ? {type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: selected}}]} : EMPTY);
  }
  function retheme() {
    const q = paint();
    for (const [k, id] of Object.entries(RECORD_LAYERS)) if (map.getLayer(id)) for (const [prop, v] of Object.entries(q[k])) map.setPaintProperty(id, prop, v);
  }
  /** The key of the mark under a screen point ('' when none): the nearest within `radius` px. */
  function hitTest(point, radius = 9) {
    if (!map.getLayer(RECORD_LAYERS.ring) || map.getZoom() < from) return '';
    const hits = map.queryRenderedFeatures([[point.x - radius, point.y - radius], [point.x + radius, point.y + radius]], {layers: [RECORD_LAYERS.ring]});
    let best = '', bestD = Infinity;
    for (const h of hits) {
      const c = h.geometry?.coordinates;
      if (!c) continue;
      const s = map.project(c), d = (s.x - point.x) ** 2 + (s.y - point.y) ** 2;
      if (d < bestD) { bestD = d; best = h.properties?.key || ''; }
    }
    return best;
  }
  function dispose() {
    for (const id of Object.values(RECORD_LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    for (const id of [SOURCE, SELECTED]) if (map.getSource(id)) map.removeSource(id);
  }
  return {update, retheme, hitTest, dispose, minZoom: () => from, layerIds: RECORD_LAYERS};
}
