/**
 * Province frames — the first reading of this dataset on the map. Every record of the appraisal list is shown in one
 * province and one district (DATA_METHOD.md §3): every one of the 77 provinces is a frame filled with the measure in use
 * (js/measure.js): a price on the page's one national scale, or a count by its rank among the provinces (LDS `count`).
 *
 * Thailand: every frame with a figure filled; the first finding's provinces carry the focus stroke. With a จังหวัด filter
 * that frame is filled until its districts are drawn over it (js/shell/subareas.js), and the others go quiet (outline only — a
 * data colour is never made paler). The fill is a hard switch at PROVINCE_FILL_MAX_ZOOM (never a fade): from there up the
 * condominiums and their buildings carry the reading, and the outline thins out until PROVINCE_OUTLINE_MAX_ZOOM.
 *
 * Boundaries: data/provinces.geojson (the family's frames, as montri-th/housingestate carries them: dissolved from
 * CityMETER production boundaries) — navigation frames, never an administrative claim.
 * EVID-05: measured · no_data (records without a residential price: hatch) · no record (bare basemap; for the measure
 * `records` a measured 0 of this list with the zero outline — a condominium may still stand there) · a figure from fewer
 * than five condominiums keeps its colour under a dashed outline.
 */
import {provinceByCode} from './model.js';
import {buildMeasure} from './measure.js';
import {featureBounds, firstLineLayerId, hatchImage, HATCH, GEOJSON_MAXZOOM} from './map-layers.js';

export const PROVINCE_FILL_MAX_ZOOM = 10.5;
export const PROVINCE_OUTLINE_MAX_ZOOM = 13;
export const PROVINCE_LABEL_MAX_ZOOM = 10;
const SOURCE = 'provinces';
export const PROVINCE_LAYERS = Object.freeze({fill: 'province-fill', hatch: 'province-nodata', few: 'province-few', zero: 'province-zero-outline', outline: 'province-outline', focus: 'province-focus', selected: 'province-selected'});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/** Per-province model: every frame with its row (js/model.js#provinceRows) and its state and colour under the measure. */
export function buildProvinceModel(rows, geojson, {metric = 'median', scale, unit = ''} = {}) {
  const held = new Map((rows || []).map(r => [r.code, r]));
  const provinces = (geojson?.features || []).map(f => {
    const code = String(f.id ?? f.properties?.id), meta = provinceByCode(code), r = held.get(code);
    return {id: code, code, name: meta?.th || f.properties?.name || code, nameEn: meta?.en || f.properties?.nameEn || code, records: r?.records || 0, counted: r?.counted || 0, price: r?.price || null, label: f.properties?.label || null, feature: f};
  });
  const measure = buildMeasure(provinces, {metric, scale, unit});
  for (const p of provinces) Object.assign(p, measure.byId.get(p.code));
  return {...measure, provinces, byCode: new Map(provinces.map(p => [p.code, p]))};
}

export function installProvinceLayers(map, geojson) {
  const beforeId = firstLineLayerId(map);
  if (!map.hasImage(HATCH)) map.addImage(HATCH, hatchImage(cssVar('--data-no-data', '#D5DAD6'), cssVar('--border-emphasis', '#7D877F')));
  map.addSource(SOURCE, {type: 'geojson', data: geojson, maxzoom: GEOJSON_MAXZOOM, promoteId: 'id'});
  const fs = (key, on, off = 0) => ['case', ['boolean', ['feature-state', key], false], on, off];
  map.addLayer({id: PROVINCE_LAYERS.fill, type: 'fill', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM,
    paint: {'fill-color': ['coalesce', ['feature-state', 'fill'], '#000000'], 'fill-opacity': fs('filled', 1), 'fill-antialias': true}}, beforeId);
  map.addLayer({id: PROVINCE_LAYERS.hatch, type: 'fill', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM, paint: {'fill-pattern': HATCH, 'fill-opacity': fs('nodata', 1)}}, beforeId);
  map.addLayer({id: PROVINCE_LAYERS.zero, type: 'line', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM,
    paint: {'line-color': cssVar('--data-zero-outline', '#7D877F'), 'line-width': 2, 'line-opacity': fs('zero', 1)}}, beforeId);
  map.addLayer({id: PROVINCE_LAYERS.outline, type: 'line', source: SOURCE, maxzoom: PROVINCE_OUTLINE_MAX_ZOOM,
    paint: {'line-color': ['case', ['boolean', ['feature-state', 'quiet'], false], cssVar('--border-default', '#C9D0CB'), cssVar('--border-emphasis', '#7D877F')],
      'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 9, 1.2, 12, 1.6], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 1, 13, 0.35]}});
  map.addLayer({id: PROVINCE_LAYERS.few, type: 'line', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM,
    paint: {'line-color': cssVar('--text-secondary', '#4E5B52'), 'line-width': 1.8, 'line-dasharray': [2.2, 1.8], 'line-opacity': fs('few', 1)}});
  map.addLayer({id: PROVINCE_LAYERS.focus, type: 'line', source: SOURCE, maxzoom: PROVINCE_FILL_MAX_ZOOM,
    paint: {'line-color': cssVar('--map-focus-stroke', '#176B82'), 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.6, 9, 2.6], 'line-opacity': fs('focus', 1)}});
  map.addLayer({id: PROVINCE_LAYERS.selected, type: 'line', source: SOURCE, maxzoom: 14,
    paint: {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.8, 9, 2.8, 13, 2.2],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, fs('selected', 1), 14, fs('selected', 0.3)]}});
  const ids = (geojson?.features || []).map(f => String(f.id ?? f.properties?.id));

  /** model: buildProvinceModel of every province (whatever the จังหวัด filter); selectedCode: that filter; focus: the first finding's codes; districts: whether the chosen province's districts are drawn over it (they carry the outlines then). */
  function update({model, selectedCode = '', focus = [], visible = true, districts = false} = {}) {
    const focused = new Set(selectedCode ? [] : focus);
    for (const id of ids) {
      const p = model?.byCode.get(id) || {}, selected = id === selectedCode, quiet = Boolean(selectedCode) && !selected, on = !quiet && !(selected && districts);
      map.setFeatureState({source: SOURCE, id}, {fill: p.fill || '#000000', filled: on && Boolean(p.fill), nodata: on && p.state === 'no_data', few: on && Boolean(p.few), zero: on && p.state === 'measured_zero', quiet, selected: selected && !districts, focus: focused.has(id)});
    }
    for (const id of Object.values(PROVINCE_LAYERS)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
  function retheme() {
    if (map.getLayer(PROVINCE_LAYERS.zero)) map.setPaintProperty(PROVINCE_LAYERS.zero, 'line-color', cssVar('--data-zero-outline', '#7D877F'));
    if (map.getLayer(PROVINCE_LAYERS.focus)) map.setPaintProperty(PROVINCE_LAYERS.focus, 'line-color', cssVar('--map-focus-stroke', '#176B82'));
    if (map.getLayer(PROVINCE_LAYERS.selected)) map.setPaintProperty(PROVINCE_LAYERS.selected, 'line-color', cssVar('--map-selected-stroke', '#176B82'));
  }
  function dispose() {
    for (const id of Object.values(PROVINCE_LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  }
  return {update, retheme, dispose, layerIds: PROVINCE_LAYERS};
}

/** Bounds of one province frame (drill-down fit). */
export function provinceBounds(geojson, code, LngLatBounds) {
  const f = (geojson?.features || []).find(x => String(x.id ?? x.properties?.id) === code);
  return f ? featureBounds(f, LngLatBounds) : null;
}

/** Province code under a point (lng/lat) from the province frames (country view geometry), or ''. */
export function provinceLocator(provincesGeo) {
  const inRing = ([x, y], ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const items = (provincesGeo?.features || []).map(f => {
    const g = f.geometry;
    const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    const [w, s, e, n] = f.properties?.bbox || [-180, -90, 180, 90];
    return {id: String(f.id ?? f.properties?.id), polys, w, s, e, n};
  });
  return ([x, y]) => {
    for (const it of items) {
      if (x < it.w || x > it.e || y < it.s || y > it.n) continue;
      if (it.polys.some(p => inRing([x, y], p[0]) && !p.slice(1).some(h => inRing([x, y], h)))) return it.id;
    }
    return '';
  };
}
