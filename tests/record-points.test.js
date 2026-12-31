/**
 * The condominiums on the map (data/record-points.json, js/record-points.js). A record stands on a building only when the
 * study in the data tied it to one no other record matches: a solid disc there. Every other record keeps the reference
 * point the appraisal list holds for its id, shown at the owner's request although the research register has selected no
 * point for publication: a ring (open centre), a position nobody has verified. A shared point is one ring with its count,
 * never the position of each record; a record whose point is not a drawn one can carry no mark. The colour of a mark is
 * the national price scale at the record's own median, neutral without a residential price.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, ROOT} from './helpers.js';
import {decodeRecordPoints, recordsAtPoint, marksOf, markCollection, markText, installRecordPoints, RECORD_LAYERS, MARK_ZOOM, OPEN_ZOOM} from '../js/record-points.js';
import {priceOrder, isDrawn, ownBuildings} from '../js/model.js';

test('the decoder attaches a point only to a record with a drawn point, groups the records of a point and refuses another file', () => {
  const {records, points, pointsRaw} = load();
  let total = 0;
  for (const list of points.byKey.values()) {
    total += list.length;
    for (let i = 1; i < list.length; i++) assert.ok(priceOrder(list[i - 1], list[i]) <= 0, 'reading order: the highest price first');
    for (const r of list) assert.equal(r.point, 'unverified', 'the register has verified no position: no point is drawn as one');
  }
  assert.equal(total, 7774);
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

test('the marks: a disc on the building of a record tied to its own, a ring at the reference point for every other record', () => {
  const {data, records, points} = load();
  const marks = marksOf(points), tied = marks.filter(m => m.tied), loose = marks.filter(m => !m.tied);
  assert.deepEqual([marks.length, tied.length, loose.length, loose.filter(m => m.records.length > 1).length], [5634, 3010, 2624, 993]);
  assert.equal(marks.reduce((n, m) => n + m.records.length, 0), 7786, 'every record with a drawn point has one mark, and so do the 12 whose point is held back but whose building is known');
  assert.equal(new Set(marks.map(m => m.key)).size, marks.length);
  for (const m of tied) {
    assert.equal(m.records.length, 1, 'a building is one record’s own');
    assert.deepEqual(m.at, ownBuildings(m.records[0])[0], 'the disc stands on the first building of the link');
    assert.equal(m.key, `b:${m.records[0].id}`);
  }
  for (const m of loose) {
    assert.deepEqual(m.at, [m.records[0].lon, m.records[0].lat], 'the ring stays at the reference point');
    for (const r of m.records) assert.equal(ownBuildings(r), null, 'no record of a ring has a building of its own');
  }
  const all = markCollection(marks, {scale: data.scale});
  assert.equal(all.features.length, 5634);
  assert.equal(all.features.reduce((n, f) => n + f.properties.n, 0), 7786);
  assert.ok(all.features.every(f => f.properties.focus === 1), 'no focus given: every mark full size');
  // Colour = the national scale at the record's own median; a mark without a residential price is neutral and has no value.
  const without = all.features.filter(f => f.properties.v == null);
  assert.equal(without.length, 90);
  assert.ok(without.every(f => f.properties.fill === '#D5DAD6'));
  for (const f of all.features.slice(0, 400)) if (f.properties.v != null) assert.equal(f.properties.fill, data.scale.fillOf(f.properties.v));
  const one = all.features.find(f => f.properties.tied === 1), own = marks[one.id].records[0];
  assert.equal(one.properties.v, own.res.median);
  // A shared ring shows the median of the medians of its records, the same summary as an area.
  const shared = marks.find(m => m.records.length > 1);
  assert.deepEqual(markText(shared, {unit: 'บาท/ตร.ม.', lang: 'th', scale: data.scale}), {name: '4 รายการ', price: 16600, title: '4 รายการใช้จุดอ้างอิงเดียวกัน · ค่ากลาง 16,600 บาท/ตร.ม. จาก 4 แห่ง'});
  assert.equal(markText(shared, {unit: 'baht/sq m', lang: 'en', scale: data.scale}).title, '4 records at one reference point · median 16,600 baht/sq m from 4 condominiums');
  assert.match(markText(tied[0], {unit: 'บาท/ตร.ม.', lang: 'th', scale: data.scale}).title, / · ค่ากลาง [\d,]+ บาท\/ตร\.ม\. · (หลักฐานตรงกันว่าอยู่อาคารนี้|อาคารที่น่าจะใช่)$/);
  assert.match(markText(loose.find(m => m.records.length === 1 && m.records[0].res), {unit: 'baht/sq m', lang: 'en', scale: data.scale}).title, / · median [\d,]+ baht\/sq m · address only$/);
  // The filters narrow the marks to the records they keep; the focus marks the records of the open area.
  const keep = new Set(records.records.filter(r => r.province === 'NBI'));
  const some = markCollection(marks, {scale: data.scale, visible: keep});
  assert.equal(some.features.reduce((n, f) => n + f.properties.n, 0), [...keep].filter(r => r.at).length);
  assert.equal(markCollection(marks, {scale: data.scale, visible: new Set(records.records.filter(r => r.cohort === 'area_conflict'))}).features.length, 0);
  const bkk = markCollection(marks, {scale: data.scale, inFocus: r => r.province === 'BKK'});
  for (const f of bkk.features.slice(0, 600)) assert.equal(f.properties.focus, marks[f.id].records.some(r => r.province === 'BKK') ? 1 : 0);
});

/** Minimal MapLibre stand-in: sources and layers as the module adds them. */
function fakeMap() {
  const sources = new Map(), layers = [], filters = new Map(), ranges = new Map();
  return {
    sources, layers, filters, ranges,
    addSource: (id, def) => sources.set(id, {...def, setData(d) { this.data = d; }}),
    getSource: id => sources.get(id),
    addLayer: def => layers.push(def),
    getLayer: id => layers.find(l => l.id === id),
    setFilter: (id, f) => filters.set(id, f), setLayerZoomRange: (id, a, b) => ranges.set(id, [a, b]),
    setPaintProperty: () => {}, getZoom: () => 12, queryRenderedFeatures: () => [], project: () => ({x: 0, y: 0}),
    removeLayer: id => { const i = layers.findIndex(l => l.id === id); if (i >= 0) layers.splice(i, 1); }, removeSource: id => sources.delete(id),
  };
}

test('the layers: an ink edge and the data colour for every mark, the open centre only for a ring, the count on a shared point', () => {
  const {data, points} = load();
  const map = fakeMap();
  const layer = installRecordPoints(map);
  assert.deepEqual(map.layers.map(l => l.id), [RECORD_LAYERS.edge, RECORD_LAYERS.ring, RECORD_LAYERS.hole, RECORD_LAYERS.count, RECORD_LAYERS.selected]);
  for (const def of map.sources.values()) assert.ok(Number.isFinite(def.maxzoom), 'every GeoJSON source states its maxzoom');
  const ring = map.getLayer(RECORD_LAYERS.ring), hole = map.getLayer(RECORD_LAYERS.hole), count = map.getLayer(RECORD_LAYERS.count);
  assert.equal(ring.minzoom, MARK_ZOOM);
  assert.ok(OPEN_ZOOM < MARK_ZOOM, 'an open district or record shows its marks earlier');
  assert.deepEqual(ring.paint['circle-color'], ['get', 'fill'], 'the data colour as it is: no opacity, no change by theme');
  assert.equal(ring.paint['circle-opacity'], undefined);
  assert.deepEqual(hole.filter, ['==', ['get', 'tied'], 0], 'the open centre is the cue of a position that is not verified');
  assert.deepEqual(count.filter, ['>', ['get', 'n'], 1]);
  assert.deepEqual(count.layout['text-field'], ['to-string', ['get', 'n']]);
  const marks = marksOf(points), collection = markCollection(marks, {scale: data.scale});
  layer.update({points: collection, selected: marks[0].at});
  assert.equal(map.getSource('record-points').data, collection);
  assert.deepEqual(map.getSource('record-selected').data.features[0].geometry.coordinates, marks[0].at);
  // An open record whose building is drawn floor by floor leaves its disc out; an open area shows marks from OPEN_ZOOM.
  layer.update({points: collection, minZoom: OPEN_ZOOM, without: ['b:x']});
  assert.deepEqual(map.filters.get(RECORD_LAYERS.ring), ['!', ['in', ['get', 'key'], ['literal', ['b:x']]]]);
  assert.deepEqual(map.ranges.get(RECORD_LAYERS.ring), [OPEN_ZOOM, 24]);
  assert.equal(layer.minZoom(), OPEN_ZOOM);
  layer.update({points: collection});
  assert.equal(map.filters.get(RECORD_LAYERS.ring), null);
  assert.equal(map.getSource('record-selected').data.features.length, 0);
  layer.dispose();
  assert.equal(map.layers.length, 0);
});

test('the legend and the help say what a disc and a ring are, in Thai and in English', async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8'), app = readFileSync(join(ROOT, 'js/app.js'), 'utf8');
  assert.match(html, /<div class="legend-block legend-marks" id="legend-marks"><\/div>/);
  assert.match(app, /item\('legend-mark is-tied', t\('รู้อาคาร', 'building known'\), t\('หลักฐานตรงกันว่าเป็นอาคารนี้ หรือเป็นอาคารที่น่าจะใช่/);
  assert.match(app, /item\('legend-mark is-loose', t\('รู้แค่ที่อยู่', 'address only'\)/);
  assert.match(app, /const marks = Boolean\(state\.marks\) && zoom >= \(state\.recordLayer\?\.minZoom\(\) \?\? MARK_ZOOM\)/, 'only the marks the map draws now are explained');
  assert.match(html, /จุดทึบ = รู้ว่าอยู่อาคารไหน แผงจะบอกว่าหลักฐานตรงกันอย่างน้อยสองอย่าง หรือเป็นอาคารที่น่าจะใช่ · วงกลวง = รู้แค่ที่อยู่ตามบัญชี ยังไม่รู้อาคาร · ตัวเลขในวง = หลายรายการใช้จุดเดียวกัน/);
  assert.doesNotMatch(html, /8 ใน 10|ผ่านเกณฑ์นับ/, 'no share the check of the method does not bear out, no word of the register’s own');
  const {default: EN} = await import('../js/lang-en.js');
  assert.match(Object.values(EN.exact).join(' · '), /A solid mark = the building is known; .* an open ring = the list’s address only, the building not known yet · a number in the ring = several records share the point/);
  const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
  assert.match(css, /\.legend-mark \{[^}]*border-radius: 50%/, 'the solid disc');
  assert.match(css, /\.legend-mark\.is-loose \{ background: radial-gradient\(circle, var\(--surface-card\) 0 32%/, 'the ring: an open centre');
});
