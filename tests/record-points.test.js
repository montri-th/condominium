/**
 * Reference points on the map (data/record-points.json, js/record-points.js). Shown at the owner's request although the
 * research register has selected no point for publication: every mark carries the cue of a position that is not
 * verified (a ring without a centre dot, `v: 0`) and the words in the legend; a shared point is one mark with its count,
 * never the position of each record; a record whose point is not a drawn one can carry none.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, ROOT} from './helpers.js';
import {decodeRecordPoints, recordsAtPoint, pointCollection, pointLabel, installRecordPoints, RECORD_LAYERS, RECORD_MIN_ZOOM} from '../js/record-points.js';
import {recordOrder, isDrawn} from '../js/model.js';

test('the decoder attaches a point only to a record with a drawn point, groups the records of a point and refuses another file', () => {
  const {records, points, pointsRaw} = load();
  let total = 0;
  for (const list of points.byKey.values()) {
    total += list.length;
    for (let i = 1; i < list.length; i++) assert.ok(recordOrder(list[i - 1], list[i]) <= 0, 'reading order: the most floors first');
    for (const r of list) assert.equal(r.verified, false);
  }
  assert.equal(total, 7950);
  assert.equal(total, records.records.filter(r => isDrawn(r.point)).length, 'no record lost or doubled');
  const big = [...points.byKey.values()].sort((a, b) => b.length - a.length)[0];
  assert.equal(big.length, 36);
  assert.equal(recordsAtPoint(points, big[0]).length, 35, 'the others at the point, never the record itself');
  assert.deepEqual(recordsAtPoint(points, records.records.find(r => !r.at)), []);
  assert.throws(() => decodeRecordPoints({x: [1], y: [1]}, records), /Invalid record points file/);
  // A point on a record the register holds (or one outside its province) is refused, whatever the file says.
  const i = records.records.findIndex(r => r.point === 'held');
  const x = [...pointsRaw.x], y = [...pointsRaw.y];
  x[i] = 10050000; y[i] = 1375000;
  const copy = {records: records.records.map(r => ({...r}))};
  assert.throws(() => decodeRecordPoints({meta: {}, x, y}, copy), /Invalid record points file/);
});

test('the map marks: one per point, every one with the cue of a position that is not verified', () => {
  const {records, points} = load();
  const all = pointCollection(points);
  assert.equal(all.features.length, 5566);
  assert.ok(all.features.every(f => f.properties.v === 0), 'no mark carries the centre dot of a verified position');
  assert.ok(all.features.every(f => f.properties.focus === 1), 'no province chosen: every point in the focus');
  assert.equal(all.features.reduce((n, f) => n + f.properties.n, 0), 7950);
  const shared = all.features.find(f => f.properties.n > 1);
  assert.equal(shared.properties.label, `${shared.properties.n.toLocaleString('th-TH')} รายการ`, 'a shared point is labelled by its count, not by a name');
  assert.equal(pointLabel(points.byKey.get(shared.properties.key), 'en'), `${shared.properties.n.toLocaleString('en-US')} records`);
  const alone = all.features.find(f => f.properties.n === 1);
  assert.equal(alone.properties.label, points.byKey.get(alone.properties.key)[0].name.trim());
  const bkk = pointCollection(points, {focusProvince: 'BKK'});
  for (const f of bkk.features) assert.equal(f.properties.focus, points.byKey.get(f.properties.key).some(r => r.province === 'BKK') ? 1 : 0);
  // The filters narrow the marks to the records they keep; a status that draws no point leaves no mark.
  const keep = new Set(records.records.filter(r => r.province === 'NBI'));
  const some = pointCollection(points, {visible: keep});
  assert.equal(some.features.reduce((n, f) => n + f.properties.n, 0), [...keep].filter(r => r.at).length);
  assert.equal(pointCollection(points, {visible: new Set(records.records.filter(r => r.cohort === 'area_conflict'))}).features.length, 0);
});

/** Minimal MapLibre stand-in: sources and layers as the module adds them. */
function fakeMap() {
  const sources = new Map(), layers = [];
  return {
    sources, layers,
    addSource: (id, def) => sources.set(id, {...def, setData(d) { this.data = d; }}),
    getSource: id => sources.get(id),
    addLayer: def => layers.push(def),
    getLayer: id => layers.find(l => l.id === id),
    setPaintProperty: () => {}, getZoom: () => 12, queryRenderedFeatures: () => [], project: () => ({x: 0, y: 0}),
    removeLayer: id => { const i = layers.findIndex(l => l.id === id); if (i >= 0) layers.splice(i, 1); }, removeSource: id => sources.delete(id),
  };
}

test('the layers: a ring for every point, the centre dot only for a verified position (none here), the count on a shared point', () => {
  const {points} = load();
  const map = fakeMap();
  const layer = installRecordPoints(map);
  assert.deepEqual(map.layers.map(l => l.id), [RECORD_LAYERS.ring, RECORD_LAYERS.dot, RECORD_LAYERS.count, RECORD_LAYERS.label, RECORD_LAYERS.selected]);
  const ring = map.getLayer(RECORD_LAYERS.ring), dot = map.getLayer(RECORD_LAYERS.dot), count = map.getLayer(RECORD_LAYERS.count);
  assert.equal(ring.minzoom, RECORD_MIN_ZOOM);
  assert.equal(ring.filter, undefined, 'every point has its ring');
  assert.deepEqual(dot.filter, ['==', ['get', 'v'], 1], 'the dot is drawn for a verified position only');
  assert.deepEqual(count.filter, ['>', ['get', 'n'], 1]);
  assert.deepEqual(count.layout['text-field'], ['to-string', ['get', 'n']]);
  // The ring is a neutral mark: the card colour inside, a text colour round it — never a data colour.
  assert.match(String(ring.paint['circle-color']), /^#[0-9A-F]{6}$/i);
  const collection = pointCollection(points);
  layer.update({points: collection, selected: points.byKey.get(points.keys[0])[0]});
  assert.equal(map.getSource('record-points').data, collection);
  assert.equal(map.getSource('record-selected').data.features.length, 1);
  assert.equal(collection.features.filter(f => f.properties.v === 1).length, 0, 'the dot layer stays empty with this data');
});

test('the legend and the help say what a ring is, in Thai and in English', async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<span id="legend-record" class="legend-record-item" hidden><i class="legend-record is-unverified" aria-hidden="true"><\/i><span class="legend-word">จุดอ้างอิง · ตำแหน่งยังไม่ยืนยัน<\/span><\/span>/);
  assert.match(html, /<span id="legend-shared" class="legend-record-item" hidden><i class="legend-shared" aria-hidden="true">3<\/i><span class="legend-word">หลายรายการใช้จุดเดียวกัน<\/span><\/span>/);
  const {default: EN} = await import('../js/lang-en.js');
  assert.equal(EN.exact['จุดอ้างอิง · ตำแหน่งยังไม่ยืนยัน'], 'Reference point · position not verified');
  assert.equal(EN.exact['หลายรายการใช้จุดเดียวกัน'], 'Several records share one point');
  const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /\.map-panel:not\(\.has-points\) \.legend-record-item \{ display: none; \}/, 'the legend explains the rings wherever the map draws them');
  const app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(app, /classList\.toggle\('has-points', Boolean\(state\.points\) && zoom >= RECORD_MIN_ZOOM\)/);
});
