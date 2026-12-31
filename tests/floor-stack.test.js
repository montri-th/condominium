/**
 * The appraisal by floor on the 3D building (js/floor-stack.js): one slab per floor of the section in the colour of its
 * price on the national scale, grey where the list prices nothing. The height is the map's, divided evenly by the floors
 * the list names; where the map has no real height the floors are 3.2 m each and the plan says the height is estimated.
 * Several buildings get their own floors only when floor counts and heights tell them apart, or when every list is the
 * same; lists that are the same are anyone's, and a building without a stated height takes one only when those left are
 * all the same. A building that several records match is never drawn by floor.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load, readJSON} from './helpers.js';
import {sectionsOf, shardOf, readClass, buildSection, otherRounds} from '../js/section.js';
import {FLOOR_M, FLOOR_RANGE, APART, FLOOR_LAYER, slabPrice, stackPlan, stackFeatures, stackPoints, installFloorStack} from '../js/floor-stack.js';

const CHECK = 'e10b0ef7-2e88-4f75-be5b-6d750a688c3e';
/** A drawn building part as the shell gives it: a 20 m square at `dx` metres east, of the linked point `point`. */
const part = (point, height, {dx = 0, base = 0} = {}) => {
  const x = 100.5 + dx / 108000, y = 13.7, w = 20 / 108000, h = 20 / 110574;
  return {type: 'Feature', properties: {site_point: point, height_m: height, base_m: base, display_height_m: height}, geometry: {type: 'Polygon', coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]]}};
};
/** A building of the floor files with one residential price on each of floors 1…n. */
const tower = (name, floors, from = 40000, step = 500) => ({name, levels: Array.from({length: floors}, (_, i) => ({level: floors - i, cells: [{cls: readClass('room'), price: from + (floors - i) * step}]})), plain: [], units: [], unread: [], names: {}});
const setOf = (...buildings) => ({effective: '2024-01-01', buildings});
const checkSet = () => sectionsOf(readJSON(`data/floors/${shardOf(CHECK)}.json`), CHECK)[0];

test('the price a slab shows: the lowest residential price of a unit on that floor, else what the list prices there', () => {
  const room = readClass('room'), sea = readClass('room@sea'), duplex = readClass('room*2'), shop = readClass('shop');
  assert.equal(slabPrice({cells: [{cls: room, price: 50000}, {cls: sea, price: 56000}], units: []}), 50000);
  assert.equal(slabPrice({cells: [{cls: sea, price: 56000}, {cls: shop, price: 90000}], units: []}), 56000);
  assert.equal(slabPrice({cells: [{cls: duplex, price: 61000}], units: []}), 61000);
  assert.equal(slabPrice({cells: [], units: [{cls: duplex, price: 60000}, {cls: duplex, price: 58000}]}), 58000);
  assert.equal(slabPrice({cells: [{cls: shop, price: 90000}], units: []}), 90000, 'a floor of shops shows the shop price');
  assert.equal(slabPrice({cells: [], units: []}), null, 'no price: grey, never 0');
});

test('one linked building: the floors of the list on the height of the map; an implausible or default height is estimated', () => {
  const link = {how: 'size', own: true, shared: 0};
  const plan = stackPlan({features: [part(0, 120)], set: checkSet(), link, heightKnown: true});
  assert.deepEqual([plan.mode, plan.why, plan.same, plan.buildings.length], ['floors', '', true, 1]);
  const b = plan.buildings[0];
  assert.deepEqual([b.slots, b.estimated, b.heightM, Math.round(b.floorM * 100) / 100], [33, false, 120, 3.64]);
  // The map's default height (the shell says the height is not known): 33 floors × 3.2 m.
  const guess = stackPlan({features: [part(0, 5)], set: checkSet(), link, heightKnown: false}).buildings[0];
  assert.deepEqual([guess.estimated, guess.floorM, Math.round(guess.heightM * 10) / 10], [true, FLOOR_M, 105.6]);
  // A height no building of 33 floors has (0.6 m a floor) is not believed either.
  assert.deepEqual(FLOOR_RANGE, [2.2, 6.5]);
  assert.equal(stackPlan({features: [part(0, 20)], set: checkSet(), link, heightKnown: true}).buildings[0].estimated, true);
  assert.equal(stackPlan({features: [part(0, 33 * 7)], set: checkSet(), link, heightKnown: true}).buildings[0].estimated, true);
  // A later set may name fewer floors: the building keeps the most floors any set names for it.
  assert.equal(stackPlan({features: [part(0, 120)], set: setOf(tower('A', 20)), link, slotsOf: () => 30}).buildings[0].slots, 30);
});

test('when the floors are not drawn, the plan says why: nothing linked, a shared building, no price, lists that cannot be told apart', () => {
  const own = {how: 'size', own: true, shared: 0};
  assert.deepEqual([stackPlan({features: [], set: checkSet(), link: own}).mode, stackPlan({features: [], set: checkSet(), link: own}).why], ['median', '']);
  const shared = stackPlan({features: [part(0, 120)], set: checkSet(), link: {how: 'size', own: false, shared: 3}});
  assert.deepEqual([shared.mode, shared.why], ['median', 'shared'], 'a building several records match is never drawn by floor');
  const bare = {name: 'B', levels: [], plain: [{cls: readClass('common'), from: 1, to: 4}], units: [], unread: [], names: {}};
  assert.deepEqual([stackPlan({features: [part(0, 20)], set: setOf(bare), link: own}).why], ['no_price']);
  // Two lists that differ, one drawn building: whose floors would it be?
  assert.equal(stackPlan({features: [part(0, 100)], set: setOf(tower('A', 30), tower('B', 10)), link: own}).why, 'several');
  // Two lists of 20 and 19 floors: the floor counts do not tell the buildings apart.
  assert.equal(APART, 1.15);
  assert.equal(stackPlan({features: [part(0, 70), part(1, 66, {dx: 60})], set: setOf(tower('A', 20), tower('B', 19)), link: own}).why, 'several');
  // Floor counts apart, heights that contradict them (the lower building would need 8 m a floor).
  assert.equal(stackPlan({features: [part(0, 100), part(1, 80, {dx: 60})], set: setOf(tower('A', 30), tower('B', 10)), link: own}).why, 'several');
  // Without a real height nothing pairs a list with a building.
  assert.equal(stackPlan({features: [part(0, 100), part(1, 35, {dx: 60})], set: setOf(tower('A', 30), tower('B', 10)), link: own, heightKnown: false}).why, 'several');
});

test('several buildings: each its own floors when floor counts and heights agree; one list for all when every list is the same', () => {
  const own = {how: 'name', own: true, shared: 0};
  const plan = stackPlan({features: [part(1, 35, {dx: 60}), part(0, 100)], set: setOf(tower('B', 10), tower('A', 30)), link: own});
  assert.deepEqual([plan.mode, plan.why, Boolean(plan.same)], ['floors', '', false]);
  assert.deepEqual(plan.buildings.map(b => [b.name, b.point, b.slots, b.heightM, b.estimated]), [['A', 0, 30, 100, false], ['B', 1, 10, 35, false]], 'the tallest building takes the list with the most floors');
  const twins = stackPlan({features: [part(0, 64), part(1, 64, {dx: 60})], set: setOf(tower('1', 20), tower('2', 20)), link: own});
  assert.deepEqual([twins.mode, twins.same, twins.buildings.map(b => b.slots)], ['floors', true, [20, 20]]);
  // One tower drawn as two parts (a podium of 12 m): one floor height, the lower part stops where it ends.
  const parts = stackPlan({features: [part(0, 64), part(0, 12, {dx: 20})], set: setOf(tower('1', 20)), link: own});
  const drawn = stackFeatures(parts, {colourOf: () => '#74C4C2'});
  const floorsOf = i => drawn.features.filter(f => f.properties.role === 'floor' && f.geometry.coordinates[0][0][0] === stackFeatures(parts, {colourOf: () => '#74C4C2'}).features.filter(g => g.properties.role === 'floor')[i].geometry.coordinates[0][0][0]).length;
  assert.equal(parts.buildings.length, 1);
  assert.equal(drawn.features.filter(f => f.properties.role === 'core').length, 2);
  assert.ok(floorsOf(0) === 20 && drawn.features.filter(f => f.properties.role === 'floor').length < 40, 'the podium carries only the floors it reaches');
});

test('a tower and several low buildings of one list: the tower takes its own, the low ones a list that is the same for all of them', () => {
  const own = {how: 'checked', own: true, shared: 0}, colourOf = () => '#74C4C2';
  // The map states the tower's height and gives the five low buildings its default 5 m.
  const flat = (point, dx) => { const f = part(point, 5, {dx}); f.properties.height_status = 'basemap_render_height'; return f; };
  const high = part(0, 172); high.properties.height_status = 'basemap_render_height';
  const low = name => tower(name, 5, 59000, 0), lists = ['B1', 'B2', 'B3', 'B4', 'C'].map(low);
  const plan = stackPlan({features: [flat(1, 60), flat(2, 90), high, flat(3, 120), flat(4, 150), flat(5, 180)], set: setOf(...lists, tower('A', 48)), link: own});
  assert.deepEqual([plan.mode, plan.why, Boolean(plan.same), plan.buildings.length], ['floors', '', false, 6]);
  assert.deepEqual(plan.buildings.map(b => [b.point, b.name, b.slots, b.estimated, Math.round(b.heightM * 10) / 10]),
    [[0, 'A', 48, false, 172], [1, 'B1', 5, true, 16], [2, 'B2', 5, true, 16], [3, 'B3', 5, true, 16], [4, 'B4', 5, true, 16], [5, 'C', 5, true, 16]]);
  assert.deepEqual([plan.buildings[0].names, plan.buildings[3].names], [['A'], ['B1', 'B2', 'B3', 'B4', 'C']], 'which low building is which is not known');
  // Reading a floor of B2 lights that floor on every building it may be, and not on the tower.
  const lit = stackFeatures(plan, {colourOf, read: {levels: [3], name: 'B2'}}).features.filter(f => f.properties.role === 'rim');
  assert.deepEqual([...new Set(lit.map(f => f.properties.point))], [1, 2, 3, 4, 5]);
  // One low list with another price: nobody can say which building has it.
  const odd = [...lists.slice(0, 4), tower('C', 5, 65000, 0)];
  assert.equal(stackPlan({features: [high, flat(1, 60), flat(2, 90), flat(3, 120), flat(4, 150), flat(5, 180)], set: setOf(tower('A', 48), ...odd), link: own}).why, 'several');
  // A building fewer on the map than in the list: no floors, as before.
  assert.equal(stackPlan({features: [high, flat(1, 60)], set: setOf(tower('A', 48), ...lists), link: own}).why, 'several');
  // 35 m fits the list of 12 floors and the list of 10: the building without a height may be the taller one.
  const mid = part(0, 35), gap = flat(1, 60);
  assert.equal(stackPlan({features: [mid, gap], set: setOf(tower('A', 12), tower('B', 10)), link: own}).why, 'several');
  // The one stated height is the low building's: it does not fit the tower's list, and nothing is drawn by floor.
  assert.equal(stackPlan({features: [part(0, 15), flat(1, 60)], set: setOf(tower('A', 40), tower('B', 4)), link: own}).why, 'several');
  // A modelled height the family does not believe is no height.
  const held = part(1, 60, {dx: 60}); held.properties.height_status = 'model_height_limited';
  assert.deepEqual(stackPlan({features: [high, held], set: setOf(tower('A', 48), tower('B', 5)), link: own}).buildings.map(b => [b.name, b.estimated]), [['A', false], ['B', true]]);
});

test('where the evidence says which building is which, each takes the floors of its own list; the base they share stays grey and belongs to none', () => {
  const link = {how: 'checked', own: true, shared: 0, names: ['B', 'A']}, set = setOf(tower('A', 30, 90000), tower('B', 30, 40000));
  // Two towers of the same height and the same number of floors: no figure tells them apart, the labels do.
  const plan = stackPlan({features: [part(0, 96), part(1, 96, {dx: 60})], set, link});
  assert.deepEqual([plan.mode, plan.why, plan.base, plan.buildings.map(b => [b.point, b.name, b.names, b.slots])], ['floors', '', undefined, [[0, 'B', ['B'], 30], [1, 'A', ['A'], 30]]]);
  assert.equal(stackPlan({features: [part(0, 96), part(1, 96, {dx: 60})], set, link: {how: 'checked', own: true, shared: 0}}).mode, 'median', 'without the labels nobody can say');
  // A podium that holds the points of both towers is drawn once, grey, and no list colours it.
  const x = 100.5, y = 13.7, east = m => m / 108000, north = m => m / 110574;
  const podium = point => ({type: 'Feature', properties: {site_point: point, height_m: 20, base_m: 0}, geometry: {type: 'Polygon', coordinates: [[[x - east(10), y - north(10)], [x + east(90), y - north(10)], [x + east(90), y + north(30)], [x - east(10), y + north(30)], [x - east(10), y - north(10)]]]}});
  const points = [[x + east(10), y + north(10)], [x + east(70), y + north(10)]], on = {...link, points};
  const based = stackPlan({features: [podium(0), part(0, 96, {base: 20}), podium(1), part(1, 96, {dx: 60, base: 20})], set, link: on});
  assert.deepEqual([based.mode, based.base.length, based.buildings.map(b => [b.name, b.parts.length])], ['floors', 1, [['B', 1], ['A', 1]]]);
  const drawn = stackFeatures(based, {colourOf: () => '#123456', neutral: '#D5DAD6'}).features, base = drawn.filter(f => f.properties.role === 'base');
  assert.deepEqual(base.map(f => [f.properties.color, f.properties.base, f.properties.top, f.properties.point]), [['#D5DAD6', 0, 20.5, -1]], 'one grey base, a little above its own roof');
  assert.ok(drawn.filter(f => f.properties.role === 'floor').every(f => f.properties.top > 20), 'no floor of a list inside the base');
  // A building the list prices nothing in stays without floors; the other keeps its own.
  assert.deepEqual(stackPlan({features: [part(0, 96), part(1, 20, {dx: 60})], set: setOf(tower('B', 30)), link: {...link, names: ['B', 'Parking']}}).buildings.map(b => b.name), ['B']);
});

test('the slabs: one per floor in the colour of its price, grey without one, the floor being read between two ink rims', () => {
  const {data} = load(), colourOf = v => data.scale.fillOf(v);
  const plan = stackPlan({features: [part(0, 120)], set: checkSet(), link: {how: 'size', own: true, shared: 0}});
  const drawn = stackFeatures(plan, {colourOf});
  const floors = drawn.features.filter(f => f.properties.role === 'floor'), core = drawn.features.filter(f => f.properties.role === 'core');
  assert.deepEqual([core.length, floors.length], [1, 33]);
  const byLevel = new Map(floors.map(f => [f.properties.level, f.properties]));
  assert.equal(byLevel.get(33).color, colourOf(319100));
  assert.equal(byLevel.get(7).color, colourOf(257900));
  assert.equal(byLevel.get(1).color, colourOf(309000), 'the office floor shows the price the list gives it');
  for (const level of [2, 3, 4, 5, 6]) assert.equal(byLevel.get(level).color, '#D5DAD6', `floor ${level} is not in the list: neutral`);
  for (let i = 1; i < floors.length; i++) assert.ok(floors[i].properties.base >= floors[i - 1].properties.top - 0.01, 'floors stack upwards without overlap');
  assert.ok(Math.abs(floors.at(-1).properties.top - 120) < 0.5, 'the top floor ends at the height of the map');
  for (const f of drawn.features) assert.match(f.properties.color, /^#[0-9A-F]{6}$/i, 'a plain colour: no opacity on data');
  // Reading floor 20: the same data colour, wider, between two rims in the ink that reads on it.
  const read = stackFeatures(plan, {colourOf, inkOf: () => '#182327', read: {levels: [20], name: plan.buildings[0].name}});
  const at20 = read.features.filter(f => f.properties.level === 20);
  assert.deepEqual(at20.map(f => f.properties.role), ['rim', 'floor', 'rim']);
  assert.deepEqual([at20[0].properties.color, at20[1].properties.color, at20[2].properties.color], ['#182327', colourOf(292400), '#182327']);
  assert.equal(read.features.length, drawn.features.length + 2);
  // Nothing by floor for a plan that stays in the median colour.
  assert.equal(stackFeatures({mode: 'median', buildings: plan.buildings}, {colourOf}).features.length, 0);
  assert.equal(stackFeatures(null, {colourOf}).features.length, 0);
  // The camera frames the building from the ground to its roof.
  const points = stackPoints(plan);
  assert.equal(points.length, 10);
  assert.deepEqual([...new Set(points.map(p => p[2]))], [0, 120]);
  assert.deepEqual(stackPoints(null), []);
});

test('the building is divided into the floors the section lists: a floor only another round names is a grey slab that can be read', () => {
  const {data} = load(), colourOf = v => data.scale.fillOf(v);
  const sets = sectionsOf(readJSON(`data/floors/${shardOf(CHECK)}.json`), CHECK), link = {how: 'size', own: true, shared: 0};
  const sectionOf = b => buildSection(b, otherRounds(sets, 0, b.name));
  const plan = stackPlan({features: [part(0, 126)], set: sets[0], link, sectionOf});
  assert.deepEqual([plan.mode, plan.buildings[0].slots, plan.buildings[0].section.reach, plan.buildings[0].estimated], ['floors', 35, 35, false]);
  const floors = stackFeatures(plan, {colourOf}).features.filter(f => f.properties.role === 'floor');
  assert.equal(floors.length, 35);
  assert.deepEqual(floors.slice(-3).map(f => [f.properties.level, f.properties.color]), [[33, colourOf(319100)], [34, '#D5DAD6'], [35, '#D5DAD6']], 'floors 34–35 of the 2019 round: neutral, never a colour of the scale');
  // Reading floor 35 in the section lights the same slab on the building.
  const read = stackFeatures(plan, {colourOf, read: {levels: [35], name: plan.buildings[0].name}}).features.filter(f => f.properties.level === 35);
  assert.deepEqual(read.map(f => f.properties.role), ['rim', 'floor', 'rim']);
  assert.equal(read[1].properties.color, '#D5DAD6');
  // Without the panel's sections the building keeps as many floors (slotsOf), but the two above 33 name no floor.
  const bare = stackPlan({features: [part(0, 126)], set: sets[0], link, slotsOf: () => 35});
  const top = stackFeatures(bare, {colourOf}).features.filter(f => f.properties.role === 'floor').slice(-2);
  assert.deepEqual([bare.buildings[0].slots, top.map(f => f.properties.level)], [35, ['', '']]);
});

test('the layer: solid extrusions from the features’ own base, top and colour; a hit names the floor', () => {
  const sources = new Map(), layers = [];
  const hits = [];
  const map = {
    addSource: (id, def) => sources.set(id, {...def, setData(d) { this.data = d; }}), getSource: id => sources.get(id),
    addLayer: (def, before) => layers.push({...def, before}), getLayer: id => layers.find(l => l.id === id),
    removeLayer: id => layers.splice(layers.findIndex(l => l.id === id), 1), removeSource: id => sources.delete(id),
    queryRenderedFeatures: () => hits,
  };
  const stack = installFloorStack(map, {beforeId: 'missing-layer'});
  assert.ok(Number.isFinite(sources.get(FLOOR_LAYER).maxzoom));
  const layer = map.getLayer(FLOOR_LAYER);
  assert.equal(layer.type, 'fill-extrusion');
  assert.deepEqual([layer.paint['fill-extrusion-color'], layer.paint['fill-extrusion-base'], layer.paint['fill-extrusion-height'], layer.paint['fill-extrusion-opacity']], [['get', 'color'], ['get', 'base'], ['get', 'top'], 1]);
  assert.equal(layer.before, undefined, 'a slot that is not in the style is not asked for');
  assert.equal(stack.drawn(), false);
  assert.equal(stack.hitTest({x: 1, y: 1}), null, 'nothing drawn: nothing to hit');
  const plan = stackPlan({features: [part(0, 120)], set: checkSet(), link: {how: 'size', own: true, shared: 0}});
  stack.update(plan, {colourOf: () => '#74C4C2', id: CHECK});
  assert.equal(stack.drawn(), true);
  const data = sources.get(FLOOR_LAYER).data;
  assert.equal(data.features.length, 34);
  stack.update(plan, {colourOf: () => '#74C4C2', id: CHECK});
  assert.equal(sources.get(FLOOR_LAYER).data, data, 'the same plan is not drawn again');
  hits.push({properties: {level: 12.5, building: 'A', role: 'floor'}});
  assert.deepEqual(stack.hitTest({x: 1, y: 1}), {level: 12.5, building: 'A', role: 'floor'});
  hits[0] = {properties: {level: '', building: '', role: 'core'}};
  assert.equal(stack.hitTest({x: 1, y: 1}).level, null);
  stack.update(null);
  assert.equal(stack.drawn(), false);
  stack.dispose();
  assert.equal(layers.length, 0);
});

test('drawing order: the page puts the linked buildings and the floors before every see-through context building, so nothing in front hides the open one', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8'), massing = readFileSync(new URL('../js/massing.js', import.meta.url), 'utf8');
  assert.match(app, /installPlaceBuildings\(map, \{fetchJSON, beforeId: CITY_LAYER,/);
  assert.match(app, /installFloorStack\(map, \{beforeId: CITY_LAYER\}\)/);
  assert.ok(app.indexOf('installMassing(map') < app.indexOf('installPlaceBuildings(map'), 'the slot exists when the buildings ask for it');
  const order = [...massing.slice(massing.indexOf('export function installMassing')).matchAll(/map\.addLayer\(\{\s*id: ([A-Z_]+)/g)].map(m => m[1]).filter(id => id !== 'CM_CREDIT_LAYER');
  assert.equal(order[0], 'CITY_LAYER', 'the first building layer of the context');
  assert.ok(order.includes('OCCLUDER_LAYER'));
});
