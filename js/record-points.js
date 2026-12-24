/**
 * Records on the map, at the point the appraisal export records for each record id (data/record-points.json).
 *
 * At the owner's request the page draws these points although the research register has selected none for publication:
 * every point is drawn with the cue of a position that is NOT VERIFIED — a ring with no centre dot (the non-colour cue;
 * a verified position would carry the dot, and this data has none) — and the words “ตำแหน่งยังไม่ยืนยัน / position not
 * verified” in the legend, on the mark's label and in the record's panel. The builder leaves out a point the register
 * holds or finds in conflict and a point outside the record's province (scripts/build-data.py, DATA_METHOD.md §4).
 *
 * One mark per point. The records that share a point stay separate records: the mark carries their count and the open
 * record's panel names them all (js/panel.js#renderRecord). A shared point is a shared reference — often the buildings
 * or phases of one project registered as separate condominiums — never the position of each of them. The mark is a
 * neutral ring in the card colour, never a use-group series or cue, from RECORD_MIN_ZOOM in; the records of the focus
 * (the chosen province, else every record) in the secondary text colour, the rest quiet; the open record's point ringed
 * in the selection stroke. Names from RECORD_LABEL_ZOOM. Colours are foundation tokens of assets/theme.css (context
 * marks: not a data scale, not a category).
 */
import {GEOJSON_MAXZOOM} from './map-layers.js';
import {LANG} from './shell/i18n.js';
import {recordOrder} from './model.js';

export const RECORD_MIN_ZOOM = 9.5;
export const RECORD_LABEL_ZOOM = 14.5;
export const RECORD_LAYERS = Object.freeze({ring: 'record-ring', dot: 'record-dot', count: 'record-count', label: 'record-label', selected: 'record-selected'});
const SOURCE = 'record-points';
const SELECTED = 'record-selected';
const EMPTY = Object.freeze({type: 'FeatureCollection', features: []});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/**
 * Attach the point to every record that has a drawn one (r.lon, r.lat, r.at = the key of its point, r.verified) and
 * group the records by point. data/record-points.json lists x and y (× 100,000; null for a record without a drawn
 * point) in the order of data/records.json; a file of another length, or a point on a record whose point code is not a
 * drawn one, is refused. Pure.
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
    r.lon = x / 1e5; r.lat = y / 1e5; r.at = key; r.verified = r.point === 'verified';
    let at = byKey.get(key);
    if (!at) byKey.set(key, at = []);
    at.push(r);
  });
  // The records at one point in reading order: the most floors first, then the name.
  for (const at of byKey.values()) at.sort(recordOrder);
  return {meta: json.meta || {}, byKey, keys: [...byKey.keys()]};
}

/** The other records at the record's point (reading order), [] for a record alone at its point or without one. */
export function recordsAtPoint(points, record) {
  const at = record?.at ? points?.byKey.get(record.at) || [] : [];
  return at.filter(r => r !== record);
}

/** A mark's label: a record's own name, or how many records a shared point holds. */
export function pointLabel(at, lang = LANG) {
  if (at.length > 1) return lang === 'en' ? `${at.length.toLocaleString('en-US')} records` : `${at.length.toLocaleString('th-TH')} รายการ`;
  return String(at[0]?.name || '').trim();
}

/**
 * GeoJSON of the points: one feature per point that holds a shown record (`visible`: a Set of records, null for all),
 * with the count and label of its shown records, whether one of them is in the focus province ('' for all) and `v`:
 * 1 only when every record there has a verified position (the centre dot), else 0 (the cue of an unverified position). Pure.
 */
export function pointCollection(points, {visible = null, focusProvince = '', lang = LANG} = {}) {
  const features = [];
  if (!points) return EMPTY;
  points.keys.forEach((key, i) => {
    const at = visible ? points.byKey.get(key).filter(r => visible.has(r)) : points.byKey.get(key);
    if (!at.length) return;
    const r = at[0];
    features.push({type: 'Feature', id: i, geometry: {type: 'Point', coordinates: [r.lon, r.lat]},
      properties: {key, n: at.length, label: pointLabel(at, lang), v: at.every(x => x.verified) ? 1 : 0,
        focus: !focusProvince || at.some(x => x.province === focusProvince) ? 1 : 0}});
  });
  return {type: 'FeatureCollection', features};
}

export function installRecordPoints(map, {beforeId} = {}) {
  map.addSource(SOURCE, {type: 'geojson', data: EMPTY, maxzoom: GEOJSON_MAXZOOM});
  map.addSource(SELECTED, {type: 'geojson', data: EMPTY, maxzoom: GEOJSON_MAXZOOM});
  // Zoom on the outside (MapLibre takes ['zoom'] only as the input of a top-level interpolate); a shared point a little larger.
  const radius = (base, pile) => ['interpolate', ['linear'], ['zoom'],
    RECORD_MIN_ZOOM, ['+', base, ['case', ['>', ['get', 'n'], 1], pile, 0]],
    13, ['+', base * 1.6, ['case', ['>', ['get', 'n'], 1], pile, 0]],
    16, ['+', base * 2.4, ['case', ['>', ['get', 'n'], 1], pile, 0]]];
  const paint = () => {
    const card = cssVar('--surface-card', '#FCFCFA'), strong = cssVar('--text-secondary', '#4E5B52'), quiet = cssVar('--text-muted', '#7B877D');
    const tone = ['case', ['==', ['get', 'focus'], 1], strong, quiet];
    return {
      ring: {'circle-radius': radius(2.6, 3.2), 'circle-color': card, 'circle-stroke-color': tone,
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], RECORD_MIN_ZOOM, 1, 14, 1.6], 'circle-opacity': ['case', ['==', ['get', 'focus'], 1], 1, 0.7],
        'circle-stroke-opacity': ['case', ['==', ['get', 'focus'], 1], 1, 0.7]},
      // The centre dot is the mark of a verified position: no record of this data has one (the filter keeps the layer empty).
      dot: {'circle-radius': radius(0.9, 0.6), 'circle-color': tone, 'circle-opacity': ['case', ['==', ['get', 'focus'], 1], 1, 0.7]},
      count: {'text-color': strong, 'text-halo-color': card, 'text-halo-width': 0.6},
      label: {'text-color': strong, 'text-halo-color': card, 'text-halo-width': 1.4},
      selected: {'circle-radius': ['interpolate', ['linear'], ['zoom'], RECORD_MIN_ZOOM, 8, 16, 13], 'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': cssVar('--map-selected-stroke', '#176B82'), 'circle-stroke-width': 2.5},
    };
  };
  const p = paint();
  map.addLayer({id: RECORD_LAYERS.ring, type: 'circle', source: SOURCE, minzoom: RECORD_MIN_ZOOM, paint: p.ring}, beforeId);
  map.addLayer({id: RECORD_LAYERS.dot, type: 'circle', source: SOURCE, minzoom: RECORD_MIN_ZOOM, filter: ['==', ['get', 'v'], 1], paint: p.dot}, beforeId);
  // A shared point says how many records it holds, inside its ring (from the zoom where the ring is wide enough).
  map.addLayer({id: RECORD_LAYERS.count, type: 'symbol', source: SOURCE, minzoom: 12, filter: ['>', ['get', 'n'], 1],
    layout: {'text-field': ['to-string', ['get', 'n']], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-allow-overlap': true, 'text-ignore-placement': true},
    paint: p.count}, beforeId);
  map.addLayer({id: RECORD_LAYERS.label, type: 'symbol', source: SOURCE, minzoom: RECORD_LABEL_ZOOM, filter: ['!=', ['get', 'label'], ''],
    layout: {'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.9],
      'text-optional': true, 'text-max-width': 10, 'symbol-sort-key': ['-', 0, ['get', 'n']]},
    paint: p.label}, beforeId);
  map.addLayer({id: RECORD_LAYERS.selected, type: 'circle', source: SELECTED, paint: p.selected}, beforeId);
  let last = null;
  let keys = [];

  /** Draw the points (a new collection only when it changed) and ring the open record's point (null for none). */
  function update({points = EMPTY, selected = null} = {}) {
    if (points !== last) { map.getSource(SOURCE)?.setData(points); last = points; keys = points.features.map(f => f.properties.key); }
    map.getSource(SELECTED)?.setData(selected && Number.isFinite(selected.lon)
      ? {type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: [selected.lon, selected.lat]}}]} : EMPTY);
  }
  function retheme() {
    const q = paint();
    const set = (id, props) => { if (map.getLayer(id)) for (const [k, v] of Object.entries(props)) map.setPaintProperty(id, k, v); };
    for (const k of ['ring', 'dot', 'count', 'label', 'selected']) set(RECORD_LAYERS[k], q[k]);
  }
  /** The key of the point under a screen point ('' when none): the nearest mark within `radius` px. */
  function hitTest(point, radius = 8) {
    if (!map.getLayer(RECORD_LAYERS.ring) || map.getZoom() < RECORD_MIN_ZOOM) return '';
    const hits = map.queryRenderedFeatures([[point.x - radius, point.y - radius], [point.x + radius, point.y + radius]], {layers: [RECORD_LAYERS.ring]});
    let best = '', bestD = Infinity;
    for (const h of hits) {
      const c = h.geometry?.coordinates;
      if (!c) continue;
      const s = map.project(c), d = (s.x - point.x) ** 2 + (s.y - point.y) ** 2;
      if (d < bestD) { bestD = d; best = h.properties?.key || keys[h.id] || ''; }
    }
    return best;
  }
  function dispose() {
    for (const id of Object.values(RECORD_LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    for (const id of [SOURCE, SELECTED]) if (map.getSource(id)) map.removeSource(id);
  }
  return {update, retheme, hitTest, dispose, layerIds: RECORD_LAYERS};
}
