/**
 * The districts of the chosen province on the map: each filled with the measure in use, on the page's own scale — a price
 * on the one national price scale (js/scales.js#createPriceScale), a count by its rank among the districts being read.
 *
 * Outlines: ../hospital/data/frames/<CODE>.json, the district frames CityMETER · Hospital publishes for the family (CityMETER
 * production boundaries, one file per province), read by relative URL when a province is chosen and never copied here. A
 * site that does not carry them keeps the chips; nothing else changes. Navigation frames, never an administrative claim.
 *
 * EVID-05: measured (its colour) · no price (the district holds records and none has a residential price: hatch) · no
 * record (bare basemap) · 0 of a count (lowest fill with the zero outline). A figure from fewer than `fewBelow`
 * condominiums keeps its colour and carries a dashed outline — a cue that is not a colour, told in the legend and the tag.
 * Hidden while a district or a record is open: its condominiums carry the reading there, and the open district keeps its
 * outline.
 */
import {firstLineLayerId, hatchImage, HATCH, GEOJSON_MAXZOOM} from './map-layers.js';

export const FRAMES_BASE = '../hospital/data/frames/';
export const framesFile = code => `${FRAMES_BASE}${code}.json`;
export const DISTRICT_FILL_MAX_ZOOM = 13;
const SOURCE = 'districts';
export const DISTRICT_LAYERS = Object.freeze({fill: 'district-fill', hatch: 'district-nodata', zero: 'district-zero-outline', outline: 'district-outline', few: 'district-few', hidden: 'district-hidden', selected: 'district-selected'});
const EMPTY = Object.freeze({type: 'FeatureCollection', features: []});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/** The district frames of a frames file (its `areas`), each with its DOPA code as id; an error for a file of another shape. */
export function decodeFrames(json, province) {
  const list = json?.areas?.features;
  if (!Array.isArray(list) || !list.length) throw new Error('Invalid district frames');
  return {type: 'FeatureCollection', features: list.filter(f => (f.properties?.province || province) === province && f.geometry).map(f => ({type: 'Feature', id: String(f.id ?? f.properties?.id), properties: {id: String(f.id ?? f.properties?.id)}, geometry: f.geometry}))};
}

export function installDistrictLayers(map) {
  const beforeId = firstLineLayerId(map);
  if (!map.hasImage(HATCH)) map.addImage(HATCH, hatchImage(cssVar('--data-no-data', '#D5DAD6'), cssVar('--border-emphasis', '#7D877F')));
  map.addSource(SOURCE, {type: 'geojson', data: EMPTY, maxzoom: GEOJSON_MAXZOOM, promoteId: 'id'});
  const fs = (key, on, off = 0) => ['case', ['boolean', ['feature-state', key], false], on, off];
  const line = (id, paint, extra = {}) => map.addLayer({id, type: 'line', source: SOURCE, maxzoom: 15, paint, ...extra});
  map.addLayer({id: DISTRICT_LAYERS.fill, type: 'fill', source: SOURCE, maxzoom: DISTRICT_FILL_MAX_ZOOM, paint: {'fill-color': ['coalesce', ['feature-state', 'fill'], '#000000'], 'fill-opacity': fs('filled', 1), 'fill-antialias': true}}, beforeId);
  map.addLayer({id: DISTRICT_LAYERS.hatch, type: 'fill', source: SOURCE, maxzoom: DISTRICT_FILL_MAX_ZOOM, paint: {'fill-pattern': HATCH, 'fill-opacity': fs('nodata', 1)}}, beforeId);
  line(DISTRICT_LAYERS.outline, {'line-color': cssVar('--border-emphasis', '#7D877F'), 'line-width': 0.8, 'line-opacity': fs('shown', 1)});
  line(DISTRICT_LAYERS.zero, {'line-color': cssVar('--data-zero-outline', '#7D877F'), 'line-width': 2, 'line-opacity': fs('zero', 1)}, {maxzoom: DISTRICT_FILL_MAX_ZOOM});
  line(DISTRICT_LAYERS.few, {'line-color': cssVar('--text-secondary', '#4E5B52'), 'line-width': 1.8, 'line-dasharray': [2.2, 1.8], 'line-opacity': fs('few', 1)}, {maxzoom: DISTRICT_FILL_MAX_ZOOM});
  line(DISTRICT_LAYERS.hidden, {'line-color': cssVar('--map-focus-stroke', '#176B82'), 'line-width': 2.4, 'line-opacity': fs('hidden', 1)}, {maxzoom: DISTRICT_FILL_MAX_ZOOM});
  line(DISTRICT_LAYERS.selected, {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': 2.6, 'line-opacity': fs('selected', 1)});
  let held = null;

  /** frames: the FeatureCollection of the province (null: nothing); states: Map(id → {fill, state, few, hidden}); selected: the open district; filled: whether the fills are shown. */
  function update({frames = null, states = new Map(), selected = '', filled = true, visible = true} = {}) {
    if (frames !== held) { held = frames; map.getSource(SOURCE)?.setData(frames || EMPTY); }
    for (const f of frames?.features || []) {
      const s = states.get(f.id) || {state: 'no_record'}, on = visible && filled;
      map.setFeatureState({source: SOURCE, id: f.id}, {fill: s.fill || '#000000', filled: on && Boolean(s.fill), nodata: on && s.state === 'no_data', zero: on && s.state === 'measured_zero', few: on && Boolean(s.few), hidden: on && Boolean(s.hidden), shown: visible, selected: f.id === selected});
    }
  }
  /** The district under a screen point ('' for none). */
  function at(point) {
    if (!held || !map.getLayer(DISTRICT_LAYERS.fill)) return '';
    const f = map.queryRenderedFeatures(point, {layers: [DISTRICT_LAYERS.fill]})[0];
    return f ? String(f.id ?? f.properties?.id) : '';
  }
  function dispose() { for (const id of Object.values(DISTRICT_LAYERS)) if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(SOURCE)) map.removeSource(SOURCE); }
  return {update, at, dispose, layerIds: DISTRICT_LAYERS};
}
