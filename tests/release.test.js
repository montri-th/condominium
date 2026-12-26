/**
 * Release consistency: one cache tag on every entry file AND every ES module (import map), one product version and one
 * product id across package.json, design-intent.json and the handoff JSON, and the hashes the handoff states for the
 * data files. A browser must never pair an entry from this release with a module cached from the previous one; the
 * optional data files (records, points) take the same tag from import.meta.url (js/app.js#RELEASE).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT, readJSON, readBytes, sha256} from './helpers.js';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const modules = () => [
  ...readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js') && f !== 'launch.js').map(f => `js/${f}`),
  ...readdirSync(join(ROOT, 'js/vendor')).filter(f => f.endsWith('.js')).map(f => `js/vendor/${f}`),
  ...readdirSync(join(ROOT, 'js/shell')).filter(f => f.endsWith('.js') && f !== 'launch.js').map(f => `js/shell/${f}`),
];

test('one cache tag on every entry file and every module in the import map', () => {
  const tags = [...html.matchAll(/\?v=([0-9A-Za-z-]+)/g)].map(m => m[1]);
  assert.ok(tags.length >= 6 + modules().length, `${tags.length} tags`);
  const tag = tags[0];
  assert.match(tag, /^\d{8}-r\d{1,2}$/);
  assert.deepEqual([...new Set(tags)], [tag], 'a single cache tag across index.html');

  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const expected = Object.fromEntries(modules().sort().map(m => [`./${m}`, `./${m}?v=${tag}`]));
  assert.deepEqual(map, expected, 'every ES module (except the classic launch.js) is mapped to its tagged URL');
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('type="module"'), 'the import map precedes every module script');

  // Every static relative import in js/ resolves to a mapped module.
  for (const m of modules()) {
    const src = readFileSync(join(ROOT, m), 'utf8');
    for (const [, spec] of src.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const resolved = new URL(spec, `https://x.test/${m}`).pathname.slice(1);
      assert.ok(map[`./${resolved}`], `${m} imports ${spec} → ${resolved} is not in the import map`);
    }
  }
  // The optional data files are versioned with the same tag, read from the module URL (not a second constant).
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /new URL\(import\.meta\.url\)\.searchParams\.get\('v'\)/);
  const brief = readJSON('handoff/product-brief.json');
  assert.equal(brief.releaseTag, tag, 'the brief names the shipped tag');
  assert.equal(brief.delivery.cacheTag, `?v=${tag}`);
  // The tag carries the release date.
  assert.equal(tag.slice(0, 8), brief.updatedOn.replace(/-/g, ''));
});

test('one product version and one product id across package.json, design intent and the handoff JSON', () => {
  const pkg = readJSON('package.json'), brief = readJSON('handoff/product-brief.json'), intent = readJSON('design-intent.json');
  assert.equal(pkg.version, '0.2.6');
  assert.equal(pkg.name, 'citymeter-condominium');
  assert.equal(intent.productVersion, pkg.version);
  assert.equal(brief.productVersion, pkg.version);
  assert.equal(brief.productId, pkg.name);
  assert.equal(brief.repository, 'https://github.com/montri-th/condominium');
  assert.equal(brief.liveUrl, 'https://montri-th.github.io/condominium/');
  assert.equal(brief.shell.version, readJSON('js/shell/manifest.json').version);
  assert.equal(brief.builtFrom.commit, 'f7e08ebf56b3a3b0732e091d70c994db0bc537c0');
  assert.match(html, /data-public="https:\/\/montri-th\.github\.io\/condominium\/"/);
  assert.match(html, /data-theme-key="citymeter-condominium-theme"/);
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /THEME_KEY = 'citymeter-condominium-theme'/);
  const manifest = readJSON('site.webmanifest');
  assert.deepEqual([manifest.name, manifest.short_name], ['Condominium · CityMETER', 'Condominium']);
  for (const f of ['scripts/build-handoff.mjs', 'scripts/verify-live.mjs']) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    assert.doesNotMatch(src, /housingestate|Housing Estate|estates\.json/, `${f}: no trace of the sibling`);
  }
});

test('the handoff states the counts and the SHA-256 of the data files as they are in the tree', () => {
  const brief = readJSON('handoff/product-brief.json'), meta = readJSON('data/condos.json').meta;
  for (const [file, hash] of Object.entries(brief.data.files)) assert.equal(sha256(readBytes(file)), hash, file);
  // Every data file of the tree is named: the six of the first release and the 64 floor files (one per shard of the record id).
  const floors = readdirSync(join(ROOT, 'data/floors')).sort();
  assert.equal(floors.length, 64);
  assert.deepEqual(floors, Array.from({length: 64}, (_, i) => `${i.toString(16).padStart(2, '0')}.json`));
  assert.deepEqual(Object.keys(brief.data.files).sort(), ['data/area-index.json', 'data/build-report.json', 'data/condos.json', ...floors.map(f => `data/floors/${f}`), 'data/provinces.geojson', 'data/record-points.json', 'data/records.json'].sort());
  // The build report states the same bytes: one hash over the lines “<file> <sha256>” of the floor files in order.
  const listing = floors.map(f => `${f} ${brief.data.files[`data/floors/${f}`]}`).join('\n');
  assert.deepEqual(readJSON('data/build-report.json').floorFiles, {files: 64, bytes: brief.data.floors.bytes, largest: brief.data.floors.largestBytes, sha256: sha256(Buffer.from(listing))});
  assert.deepEqual([brief.data.floors.files, brief.data.floors.bytes, brief.data.floors.largestBytes], [64, floors.reduce((n, f) => n + readBytes(`data/floors/${f}`).length, 0), Math.max(...floors.map(f => readBytes(`data/floors/${f}`).length))]);
  // The portal's budget for this release: at most 80 new files, 12 MB in all, 300 KB each; the records file at most 2.4 MB.
  assert.ok(brief.data.floors.bytes <= 12e6 && brief.data.floors.largestBytes <= 300e3);
  assert.ok(readBytes('data/records.json').length <= 2.4e6, `${readBytes('data/records.json').length} bytes`);
  assert.deepEqual(brief.data.price.tiers.map(t => [t.id, t.fromPercentile, t.fromBaht]), meta.price.tiers.map(t => [t.id, t.from, t.value]));
  assert.deepEqual(brief.data.building.counts, meta.counts.links);
  assert.deepEqual(brief.firstAha.fixtures.topTier, {provinces: ['BKK', 'PKT', 'NMA'], value: 776, total: meta.counts.price.tiers[4], from: 80500});
  assert.equal(brief.data.master.exportSha256, meta.master.exportSha256);
  assert.equal(brief.data.appraisal.sha256, meta.appraisal.sha256);
  assert.deepEqual(brief.data.counts, meta.counts);
  assert.deepEqual([brief.data.show.records, brief.data.show.counted, brief.data.show.waiting.area_conflict, brief.data.show.waiting.no_area], [8559, 8060, 286, 213]);
  assert.equal(brief.data.readOn, meta.readOn);
  assert.match(brief.request, /at the owner’s request/i);
  assert.deepEqual(brief.languages, ['th', 'en']);
  assert.equal(brief.registry.datasetId, 'research.TH.condominium');
  assert.equal(brief.registry.datasetGroup, 'Land');
});

test('every GeoJSON source the page adds sets GEOJSON_MAXZOOM, two levels above the building camera', async () => {
  const {GEOJSON_MAXZOOM} = await import('../js/map-layers.js');
  const {BUILDING_MAX_ZOOM} = await import('../js/shell/camera.js');
  assert.ok(GEOJSON_MAXZOOM <= 24, 'geojson-vt allows at most 24');
  assert.ok(GEOJSON_MAXZOOM - BUILDING_MAX_ZOOM >= 2, `${GEOJSON_MAXZOOM} vs building camera ${BUILDING_MAX_ZOOM}`);
  let n = 0;
  for (const m of modules()) {
    const src = readFileSync(join(ROOT, m), 'utf8');
    for (const [call] of src.matchAll(/addSource\([^;]*?type: 'geojson'[^;]*?\);/g)) { n++; assert.match(call, /maxzoom: GEOJSON_MAXZOOM/, `${m}: ${call.slice(0, 90)}`); }
  }
  assert.ok(n >= 3, `found ${n} GeoJSON sources`);
});

test('the page is this product on every machine spot: title, name, links, robots, languages', () => {
  assert.match(html, /<title>Condominium · CityMETER<\/title>/);
  assert.match(html, /<meta property="og:title" content="Condominium · CityMETER">/);
  assert.match(html, /<h1 id="dataset-title"[^>]*>Condominium<\/h1>/);
  assert.match(html, /id="help-public-site">เว็บ Condominium<\/a>/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<meta name="citymeter:languages" content="th en">/);
  const others = [...new Set([...html.matchAll(/montri-th\.github\.io\/([A-Za-z0-9_-]+)|github\.com\/montri-th\/([A-Za-z0-9_-]+)/g)].map(m => m[1] || m[2]))];
  assert.deepEqual(others, ['condominium']);
  // The first screen never states a national stock of condominiums.
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.doesNotMatch(description, /ประเทศไทยมี|ทั่วประเทศมี|\d{2,}/, 'no count in the description');
  assert.match(description, /^ราคาประเมินคอนโดสูงต่ำที่ไหน และพื้นที่ใดมีกลุ่มราคาสูงซ่อนอยู่ใต้ค่ากลาง/, 'the first screen starts from the price');
  assert.match(description, /บัญชีราคาประเมินห้องชุดของกรมธนารักษ์/);
});
