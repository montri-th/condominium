/**
 * The page's three cues that are not a colour, on the areas of the level on view (districts of a province, subdistricts of
 * a district). The areas themselves — outlines, fills, the hatch of “not known”, the frame and the selection — are drawn
 * by the family's shared module (js/shell/subareas.js#installSubareaLayers); this module adds three lines over the same
 * outlines and holds no geometry of its own:
 *
 *   zero     a count of 0 that was measured (LDS EVID-05 measured zero): the zero outline over the lowest fill
 *   few      a figure from fewer than five condominiums: a dashed outline over its colour (“จาก N แห่ง”, no rank), at every level
 *   hidden   a median below the country's that hides units of the country's top tier: the focus stroke
 *
 * The lines live on the shell's outline source, found through the shell's own layer (`SUBAREA_LAYERS.outline`), and go
 * with the fills at `maxZoom`. Dispose this before the shell's layers: a source in use cannot be removed.
 */
import {SUBAREA_LAYERS, SUBAREA_FILL_MAX_ZOOM} from './shell/subareas.js';

export const CUE_LAYERS = Object.freeze({zero: 'area-cue-zero', few: 'area-cue-few', hidden: 'area-cue-hidden'});
const KEYS = Object.freeze({zero: 'cueZero', few: 'cueFew', hidden: 'cueHidden'});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/**
 * `beforeId`: the cues go under it — by default the shell's hover line, so they stand over the frame of the open district
 * (a dashed outline reads all the way round its subdistrict) and under the hover and the selection, which keep the last word.
 */
export function installAreaCues(map, {beforeId = SUBAREA_LAYERS.hover, maxZoom = SUBAREA_FILL_MAX_ZOOM} = {}) {
  const source = map.getLayer(SUBAREA_LAYERS.outline)?.source;
  if (!source) return null;
  const on = key => ['case', ['boolean', ['feature-state', key], false], 1, 0], before = map.getLayer(beforeId) ? beforeId : undefined;
  const line = (id, key, paint) => map.addLayer({id, type: 'line', source, maxzoom: maxZoom, filter: ['!=', ['get', 'role'], 'frame'], paint: {...paint, 'line-opacity': on(key)}}, before);
  line(CUE_LAYERS.zero, KEYS.zero, {'line-color': cssVar('--data-zero-outline', '#7D877F'), 'line-width': 2});
  line(CUE_LAYERS.few, KEYS.few, {'line-color': cssVar('--text-secondary', '#4E5B52'), 'line-width': 1.8, 'line-dasharray': [2.2, 1.8]});
  line(CUE_LAYERS.hidden, KEYS.hidden, {'line-color': cssVar('--map-focus-stroke', '#176B82'), 'line-width': 2.4});
  let drawn = [];

  /** codes: the areas the shell draws now; cueOf(code) → {zero, few, hidden}; `visible` false clears every cue. */
  function update({codes = [], cueOf = () => null, visible = true} = {}) {
    if (!map.getSource(source)) return;
    for (const id of drawn) if (!codes.includes(id)) map.setFeatureState({source, id}, {[KEYS.zero]: false, [KEYS.few]: false, [KEYS.hidden]: false});
    for (const id of codes) {
      const c = (visible && cueOf(id)) || {};
      map.setFeatureState({source, id}, {[KEYS.zero]: Boolean(c.zero), [KEYS.few]: Boolean(c.few), [KEYS.hidden]: Boolean(c.hidden)});
    }
    drawn = [...codes];
  }
  function dispose() { for (const id of Object.values(CUE_LAYERS)) if (map.getLayer(id)) map.removeLayer(id); }
  return {update, dispose, layerIds: CUE_LAYERS};
}

/**
 * The page's reading of an area in the shell's terms (js/shell/subareas.js#installSubareaLayers `update`). The shell fills
 * an area that counts something with `colorOf`, hatches one that counts nothing while rows are unplaced, and leaves the
 * ground bare where `fill` says no. Pure: `stateOf(code)` is the EVID-05 state of the measure in use (js/measure.js,
 * js/sublevel.js) and `fillOf(code)` its colour.
 *
 *   measured · measured_zero   the measure's colour, also from fewer than five condominiums (the dashed and the zero outline are this module's cues)
 *   no_data · unknown          the hatch of “not known”: records without a price, or no record placed while some are unplaced
 *   no_record                  bare ground: no record in the list here
 */
export function shellReading({stateOf, fillOf, filled = true} = {}) {
  const painted = code => ['measured', 'measured_zero'].includes(stateOf(code)), hatched = code => ['no_data', 'unknown'].includes(stateOf(code));
  return {countOf: code => (painted(code) ? 1 : 0), colorOf: code => (painted(code) ? fillOf(code) || '' : ''), unplaced: 1,
    fill: filled ? code => painted(code) || hatched(code) : false};
}
