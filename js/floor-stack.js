/**
 * The appraisal by floor on the 3D building of the open record: one slab per floor of the section (js/section.js), in the
 * colour of its price on the national scale, grey where the list prices nothing.
 *
 * The building is the one the data links to the record (js/shell/venue-campus.js finds its footprint and heights from the
 * points of data/records.json `lk`). Its height is the map's; the slabs divide it evenly by the floors above the ground
 * that the list names, so a slab is a floor of the list, not a surveyed floor. Where the map has only a default height, or
 * one no building of that many floors has (outside FLOOR_RANGE per floor), the height is the floors × FLOOR_M and the page
 * says “ความสูงโดยประมาณจากจำนวนชั้น”.
 *
 * Whose floors (`stackPlan`): one price list for the record → its floors on every linked building; several → each building
 * its own floors only when their floor counts tell them apart and fit the heights on the map, or when every list is the
 * same; otherwise the buildings stay in the colour of the record's median and the page says why. Where the evidence says
 * which building is which (`link.names`), each takes the floors of its own list, whatever their counts, and a base that
 * several of them stand on stays grey (`plan.base`). Buildings drawn from the
 * project's site plan carry the name the list gives them, so each takes its own floors, and its height from their number;
 * a tower on a wider base starts on the floor the plan states (`startsOn`), also in a list with a half floor below it. Lists that price every
 * floor the same are interchangeable (a tower and five low buildings of one list): they are drawn, and the page says that
 * the map does not tell which of them is which. A building that several records match is never drawn by floor.
 */
import {growRingM, isDefaultOsmHeight, pointInRing} from './shell/venue-campus.js';
import {GEOJSON_MAXZOOM} from './map-layers.js';
import {buildSection, hasPrice} from './section.js';
import {LOOK} from './look.js';

export const FLOOR_M = 3.2;
export const FLOOR_RANGE = Object.freeze([2.2, 6.5]);
/** Floor counts tell two buildings apart from this ratio up. */
export const APART = 1.15;
const GROW_M = 0.35, READ_GROW_M = 2.4, GAP = 0.1;
const LAYER = 'record-floors', MIN_ZOOM = 13.5;
export const FLOOR_LAYER = LAYER;
const EMPTY = Object.freeze({type: 'FeatureCollection', features: []});

/** The buildings of a project's plan as the shell draws them (js/shell/venue-campus.js#shapeParts): a tower on a wider base is two parts of one building. */
export const shapesFor = shapes => shapes.flatMap((s, point) => (s.base ? [{ring: s.base, heightM: (s.from - 1) * FLOOR_M, point}, {ring: s.ring, baseM: (s.from - 1) * FLOOR_M, heightM: s.floors * FLOOR_M, point}] : [{ring: s.ring, heightM: s.floors * FLOOR_M, point}]));
const priceSign = s => JSON.stringify(s.floorSlots().map(f => [f.level, f.cells.map(c => c.price), f.units.map(u => u.price)]));
/** A drawn part whose height the map or the model states: not the map's default, nor a modelled one the family does not believe. */
const stated = ({height_m: height, base_m: base, height_status: status}) => height > 0 && status !== 'map_default_height' && status !== 'model_height_limited' && !(status === 'basemap_render_height' && isDefaultOsmHeight(height, base));
/** The price a floor's slab shows: its lowest residential price for a unit on that floor, else its first price; null when it has none. */
export function slabPrice(floor) {
  const homes = floor.cells.filter(c => c.cls.room), one = homes.filter(c => c.cls.storeys === 1), pool = one.length ? one : homes;
  if (pool.length) return Math.min(...pool.map(c => c.price));
  const units = floor.units.filter(u => u.cls.room);
  if (units.length) return Math.min(...units.map(u => u.price));
  return floor.cells[0]?.price ?? floor.units[0]?.price ?? null;
}

/**
 * How the linked buildings are drawn. features: the drawn building parts of the record (the shell's, each with
 * `site_point`: which linked point it belongs to); set: a price set (js/section.js#sectionsOf); link: the record's link;
 * heightKnown: the shell's state; slotsOf(name): the most floors any set of the record names for that building;
 * sectionOf(building): the drawing of a building of the set — the page gives the one of its panel, which also holds the
 * floors another round names (js/section.js#otherRounds), so the building is divided into the floors the section lists.
 * Returns {mode: 'floors'|'median', same: one price list for every building, why: ''|'shared'|'several'|'no_price', buildings: [{point, parts, name, section, slots,
 * heightM, floorM, estimated, told: the map states its height, names: the buildings of the list it may be, when their lists are the same}]}.
 */
export function stackPlan({features = [], set = null, link = null, heightKnown = true, slotsOf = () => 0, sectionOf = buildSection} = {}) {
  const groups = new Map();
  for (const f of features) { const k = f.properties.site_point ?? 0; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  const built = [...groups].map(([point, parts]) => ({point, parts, told: parts.some(p => stated(p.properties)), heightM: Math.max(...parts.map(p => p.properties.height_m || 0))}));
  const median = why => ({mode: 'median', why, buildings: built});
  if (!built.length) return median('');
  if (link?.shared) return median('shared');
  const sections = (set?.buildings || []).filter(hasPrice).map(b => { const s = sectionOf(b); return {section: s, slots: Math.max(s.slots, slotsOf(b.name) || 0)}; }).filter(x => x.section.slots > 0);
  const homes = sections.filter(x => x.section.facts.high), lists = homes.length ? homes : sections;
  if (!lists.length) return median('no_price');
  const put = (b, x) => {
    const per = b.heightM / x.slots, plausible = heightKnown && b.told !== false && per >= FLOOR_RANGE[0] && per <= FLOOR_RANGE[1];
    return {...b, name: x.section.name, section: x.section, slots: x.slots, estimated: !plausible, floorM: plausible ? per : FLOOR_M, heightM: plausible ? b.heightM : x.slots * FLOOR_M};
  };
  const by = new Map(lists.map(x => [x.section.name, x]));
  if (link?.names) {
    // The evidence says which building is which: each takes the floors of its own list; one the list prices nothing in stays grey.
    // A part that also holds the point of another of the buildings is the base they share: it belongs to none of the lists.
    const shared = part => (link.points || []).filter(q => pointInRing(q, part.geometry.coordinates[0])).length > 1;
    const pairs = built.map(b => ({b: {...b, parts: b.parts.filter(p => !shared(p))}, x: by.get(link.names[b.point])})), priced = pairs.filter(({b, x}) => x && b.parts.length);
    if (priced.length) {
      const base = new Map(built.flatMap(b => b.parts.filter(shared)).map(p => [JSON.stringify(p.geometry.coordinates[0].slice(0, 3)), p]));
      return {mode: 'floors', why: '', ...(base.size ? {base: [...base.values()]} : {}), buildings: priced.map(({b, x}) => ({...put(b, x), names: [x.section.name]}))};
    }
  }
  if (link?.shapes) {
    const pairs = built.map(b => ({b, x: by.get(link.shapes[b.point]?.name)}));
    if (pairs.every(({x}) => x)) return {mode: 'floors', why: '', buildings: pairs.map(({b, x}) => ({...b, name: x.section.name, names: [x.section.name], section: x.section, slots: x.slots, estimated: true, floorM: FLOOR_M, heightM: x.slots * FLOOR_M, startsOn: link.shapes[b.point].from ?? null}))};
  }
  const same = lists.every(x => x.slots === lists[0].slots && priceSign(x.section) === priceSign(lists[0].section));
  if (same) {
    // One list for every building: parts of one tower keep one floor height (the tallest part's), lower parts stop where they end.
    const tallest = Math.max(...built.map(b => b.heightM)), all = put({point: -1, parts: [], heightM: tallest}, lists[0]);
    return {mode: 'floors', why: '', same: true, buildings: built.map(b => (all.estimated ? {...put(b, lists[0]), estimated: true, floorM: FLOOR_M, heightM: lists[0].slots * FLOOR_M} : {...b, name: all.name, section: all.section, slots: all.slots, estimated: false, floorM: all.floorM}))};
  }
  if (built.length !== lists.length || !heightKnown) return median('several');
  // The tallest building takes the list with the most floors; those whose height the map does not state come last.
  const order = [...built].sort((a, b) => b.told - a.told || b.heightM - a.heightM), bySlots = [...lists].sort((a, b) => b.slots - a.slots);
  const signs = new Map(lists.map(x => [x, `${x.slots}|${priceSign(x.section)}`])), alike = (a, b) => signs.get(a) === signs.get(b);
  const pairs = order.map((b, i) => ({...put(b, bySlots[i]), names: bySlots.filter(x => alike(x, bySlots[i])).map(x => x.section.name)}));
  // Only lists that differ have to be told apart.
  const differ = i => i > 0 && !alike(bySlots[i - 1], bySlots[i]);
  const apart = bySlots.every((x, i) => !differ(i) || bySlots[i - 1].slots >= x.slots * APART), heights = order.every((b, i) => !differ(i) || !b.told || order[i - 1].heightM >= b.heightM * 1.05);
  const told = pairs.filter(p => p.told), floorMs = told.map(p => p.floorM), even = Math.max(...floorMs) <= Math.min(...floorMs) * 1.4;
  // Without a stated height a building takes one of the lists left over: they must all be the same, and too low for the buildings before it.
  const left = bySlots.slice(told.length);
  const sure = left.every(x => alike(x, left[0])) && (!left.length || told.every((p, i) => alike(bySlots[i], left[0]) || p.heightM / left[0].slots > FLOOR_RANGE[1]));
  return told.length && apart && heights && even && sure && told.every(p => !p.estimated) ? {mode: 'floors', why: '', buildings: pairs} : median('several');
}

/**
 * The slabs of a plan as GeoJSON: a neutral core for each part (so the joints between floors read as lines) and one slab
 * per floor that the part reaches. `colourOf(price)`; `read`: {point|null, levels} of the floor being read, which stands out
 * by a wider slab between two rims in the ink that reads on its colour (`inkOf`), never by another data colour. Pure.
 */
export function stackFeatures(plan, {colourOf, inkOf = () => '#182327', neutral = '#D5DAD6', core = '#7D877F', read = null} = {}) {
  if (plan?.mode !== 'floors') return EMPTY;
  const features = [];
  const add = (ring, holes, base, top, color, properties) => { if (top > base) features.push({type: 'Feature', id: features.length + 1, properties: {base: Math.round(base * 100) / 100, top: Math.round(top * 100) / 100, color, ...properties}, geometry: {type: 'Polygon', coordinates: [ring, ...holes]}}); };
  for (const part of plan.base || []) add(growRingM(part.geometry.coordinates[0], GROW_M), part.geometry.coordinates.slice(1), part.properties.base_m || 0, (part.properties.height_m || FLOOR_M) + 0.5, neutral, {role: 'base', point: -1});
  for (const b of plan.buildings) {
    const tallest = Math.max(...b.parts.map(p => p.properties.height_m || 0)) || 1, stretch = b.estimated ? b.heightM / tallest : 1;
    const floors = new Map(b.section.floorSlots().map(f => [f.slot, f]));
    // The joint between the base and the tower of a plan stands where the list puts that floor, not where a count from the ground does.
    const first = b.startsOn ? [...floors.values()].find(f => f.level === b.startsOn)?.slot : null, joint = first ? (first - 1) * b.floorM : null;
    for (const part of b.parts) {
      const [outer, ...holes] = part.geometry.coordinates, low = part.properties.base_m || 0, high = part.properties.height_m || tallest;
      const from = joint !== null && low > 0 ? joint : low * stretch, to = Math.max(from + b.floorM, joint !== null && high < tallest ? joint : high * stretch);
      add(outer, holes, from, to - 0.2, core, {role: 'core', point: b.point});
      const ring = growRingM(outer, GROW_M);
      for (let slot = 1; slot <= b.slots; slot++) {
        const base = Math.max(from, (slot - 1) * b.floorM), end = Math.min(to, slot * b.floorM);
        if (end - base < b.floorM * 0.35) continue;
        const floor = floors.get(slot), price = floor ? slabPrice(floor) : null, level = floor?.level ?? null;
        const last = slot === b.slots || end >= to - 0.01, top = last ? end + 0.3 : end - b.floorM * GAP;
        const reading = read && level !== null && read.levels.includes(level) && (plan.same || (b.names || [b.name]).includes(read.name));
        const tag = {role: 'floor', point: b.point, level: level ?? '', building: b.name};
        if (!reading) { add(ring, holes, base, top, price == null ? neutral : colourOf(price), tag); continue; }
        const wide = growRingM(outer, READ_GROW_M), edge = Math.max(0.35, (top - base) * 0.2), fill = price == null ? neutral : colourOf(price), rim = inkOf(fill);
        add(wide, holes, base, base + edge, rim, {...tag, role: 'rim'});
        add(growRingM(outer, READ_GROW_M - 0.3), holes, base + edge, top - edge, fill, tag);
        add(wide, holes, top - edge, top, rim, {...tag, role: 'rim'});
      }
    }
  }
  return {type: 'FeatureCollection', features};
}

/** Every vertex of a plan at the ground and at its roof ([lon, lat, m]), for the building camera; [] without buildings. */
export function stackPoints(plan) {
  return (plan?.buildings || []).flatMap(b => b.parts.flatMap(p => {
    const top = plan.mode === 'floors' ? Math.min(b.heightM, b.estimated ? b.heightM : p.properties.height_m || b.heightM) : p.properties.display_height_m || 0;
    return p.geometry.coordinates[0].flatMap(([x, y]) => [[x, y, 0], [x, y, top]]);
  }));
}

export function installFloorStack(map, {beforeId} = {}) {
  const before = beforeId && map.getLayer(beforeId) ? beforeId : undefined;
  map.addSource(LAYER, {type: 'geojson', data: EMPTY, maxzoom: GEOJSON_MAXZOOM});
  map.addLayer({id: LAYER, type: 'fill-extrusion', source: LAYER, minzoom: MIN_ZOOM, paint: {'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-base': ['get', 'base'],
    'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-opacity': LOOK.place.opacity, 'fill-extrusion-vertical-gradient': false}}, before);
  let sign = '';
  /** Draw a plan (null: nothing). `sign` tells whether anything changed. */
  function update(plan, options = {}) {
    const next = plan?.mode === 'floors' ? `${plan.buildings.map(b => `${b.name}:${b.slots}:${b.heightM}:${b.parts.length}:${b.section.facts.high?.price}`).join('|')}|${options.id || ''}|${JSON.stringify(options.read || '')}|${options.neutral}` : '';
    if (next === sign) return;
    sign = next;
    map.getSource(LAYER)?.setData(stackFeatures(plan, options));
  }
  /** The floor under a screen point: {level, building}, or null. */
  function hitTest(point) {
    if (!sign || !map.getLayer(LAYER)) return null;
    const f = map.queryRenderedFeatures(point, {layers: [LAYER]})[0];
    return f ? {level: f.properties.level === '' || f.properties.level == null ? null : Number(f.properties.level), building: f.properties.building ?? '', role: f.properties.role} : null;
  }
  function dispose() { try { if (map.getLayer(LAYER)) map.removeLayer(LAYER); if (map.getSource(LAYER)) map.removeSource(LAYER); } catch { /* the style is already gone */ } }
  return {update, hitTest, dispose, drawn: () => Boolean(sign)};
}
