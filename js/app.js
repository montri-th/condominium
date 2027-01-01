/**
 * CityMETER · Condominium — application orchestration (the CityMETER family code base, through CityMETER · Housing
 * Estate 0.4.2, montri-th/housingestate @f7e08eb).
 *
 * One grain (DATA_METHOD.md §1): the appraisal record — one record id of a condominium in the Treasury Department's
 * appraisal price list, as CityMETER's condominium dataset holds it. The page reads the price first: the measure in use
 * (js/model.js#METRICS, `m` in the address) is the median appraisal price of an area's condominiums, its upper level, how
 * many of them hold a unit of the country's top tier, or how many records the list holds — by the province and the district
 * the page shows each record in. The district rows of data/condos.json are their totals; the records themselves load after
 * the first paint (data/records.json) for the record view, a district's list, the table and the search, their reference
 * points after them (data/record-points.json), and the prices floor by floor when a record opens (data/floors/<xx>.json).
 * At the owner's request every record is shown: the default view holds all of them, each with its status in words, and
 * every total says both numbers — the records and how many are counted in their district (the register's count rule). The สถานะ filter
 * narrows the page to one status.
 * Scopes, named the same way everywhere:
 *   unitNational — district rows after the status and use-group filters, before the province filter: the province
 *                  frames, the national Aha and every national rank.
 *   unitScope    — the same narrowed by the จังหวัด filter (when set): the panel, the chart, the table.
 * The search is a finder: it narrows the records of the table and lists what it found above the overview, never the
 * measure.
 *
 * Focus: Thailand opens on the whole country, every province in the colour of its price; the first finding's provinces (up to
 * three with the most top-tier condominiums, js/area-insight.js) carry the focus stroke; “ดูทุกจังหวัดเท่ากัน” (?areas=all)
 * drops it. A province shows its districts in the same colours and an open district its subdistricts (แขวง/ตำบล): the
 * outlines and the place of every record are the family's (js/shell/subareas.js, read from CityMETER · Administrative
 * Area), the reading one level down is js/sublevel.js, and the page's cues that are not a colour are js/area-cues.js. What
 * carries the reading goes level by level: the districts of the province, the subdistricts of the open district, then —
 * once a subdistrict or a record is open, or closer in — the condominiums: marks in the colour of their own median, on
 * their building where the data tied them to one (js/record-points.js).
 * Buildings: the ones of the marks on screen, near, in the colour of their record; the open record's by floor
 * (js/shell/venue-campus.js finds the building, js/floor-stack.js draws the floors), in step with the section drawing of
 * the panel (js/section.js); the basemap's other buildings as quiet context.
 *
 * Map clicks, in order: a floor of the open building → a coloured building → a mark → a district or a subdistrict → a
 * province. Panel modes: overview | unit (district) | sub (subdistrict) | record (with a back stack). URL state (own
 * names, inside): filters, metric, areas, view, record, district, sub, view3d — written in the shared grammar d · at · e ·
 * f.* · m · focus · view · v3d by citymeter-shell (js/shell/url.js: at=BKK, at=BKK/D/1039, at=BKK/S/103902), with a browser
 * history entry per level.
 */
import {registerDataNames, keepRecordName} from './lang.js';
import {provinces as provinceList, provinceCodeFrom, setProvinces, decodeDataset, decodeRecords, filterUnits, filterRecords, withRecordPrices, provinceRows, districtsOf,
  priceOrder, priceOf, ownBuildings, tableGroups, metricOf, isPrice, METRICS, DEFAULT_METRIC, STATUS_FILTERS} from './model.js';
import {buildAreaIndex} from './areas.js';
import {summarizeInsight} from './area-insight.js';
import {renderInsightChart, VIEWS} from './charts.js';
import {buildMeasure, figureText, areaTitle} from './measure.js';
import {loadOffers, offersOf} from './offers.js';
import {loadMapLibrary} from './shell/vendors.js';
import {installAreaLabels, firstLineLayerId, PROVINCE_VIEW_MIN_ZOOM} from './map-layers.js';
import {installProvinceLayers, buildProvinceModel, provinceLocator, PROVINCE_FILL_MAX_ZOOM, PROVINCE_LABEL_MAX_ZOOM} from './provinces.js';
import {createSubareaStore, installSubareaLayers, openedBy, registerSubareaNames, provinceOfCode, districtOfCode, areaName, areaBounds, SUBAREA_FILL_MAX_ZOOM} from './shell/subareas.js';
import {installAreaCues, shellReading} from './area-cues.js';
import {placeRecords, subdistrictLevel, subMeasure, buildSubProfile} from './sublevel.js';
import {installPlaceBuildings, PLACE_LAYER, PLACE_GROUND_LAYER} from './shell/venue-campus.js';
import {installFloorStack, stackPlan, stackPoints, shapesFor} from './floor-stack.js';
import {sectionsOf, buildSection, otherRounds, hasPrice, shardOf, keysOf, readingOf} from './section.js';
import {buildOverview, buildDistrictProfile, buildRecordProfile, buildSearch} from './profile-model.js';
import {renderOverview, renderDistrict, renderSubdistrict, renderRecord, renderFilterChips, statusLabels, statusChip, provinceName, bothNumbers} from './panel.js';
import {esc, num, pct, pick, yearText, keep, recordsText, placesText, fromText, districtText, districtWord, subdistrictWord} from './words.js';
import {buildMapStyle, basemapPalette, TILEJSON_URL, MASSING_BEFORE} from './shell/map-style.js';
import {installMassing, FOCUS_MIN_ZOOM, CITY_MIN_ZOOM, CITY_LAYER} from './massing.js';
import {squareAround, cameraSquare, SITE_CONTEXT_MIN_M} from './regions.js';
import {presetFor, applyPreset, fitPitched, fitBuilding, framePoint, projectPoint, twoPointBearing, screenBounds, BUILDING_MAX_ZOOM} from './shell/camera.js';
import {guardRetainedTiles, guardElevationFreeze, mapBudget, budgetPixelRatio, watchContext, mapTrouble} from './shell/maplibre-guard.js';
import {buildBreadcrumb, renderBreadcrumb, breadcrumbText, DATASET} from './breadcrumb.js';
import {rampLegendHTML, priceLegendHTML, inkFor, needsPlate} from './scales.js';
import {cueMarkup, seriesOf} from './cues.js';
import {createCodec, createNavigator, parseTime} from './shell/url.js';
import {LANG} from './shell/i18n.js';
import {REGISTRATIONS_FILE, REGISTRATIONS_MONTH_FILE, REGISTRATIONS_MONTH_UNITS_FILE, REGISTRATIONS_ID, REGISTRATIONS_MONTH_ID, REGISTRATIONS_MONTH_UNITS_ID, POPULATION_ID, trendAt, provinceAt as trendProvince, populationFile, populationDoc, monthlyDocs, registrationsBlock, populationBlock, trendSources, validTrend, registrationsAllZero} from './trend-view.js';
import {pageTitle} from './shell/title.js';
import {installFinder} from './shell/finder.js';
import * as FIND from './find.js';
import {createMarket} from './shell/market.js';
import {zoneOpen, watchZone, inOpenZone} from './shell/zones.js';
import {pageFreshness} from './shell/fresh-line.js';
import {LOOK} from './look.js';
import {decodeRecordPoints, installRecordPoints, marksOf, markCollection, markText, recordsAtPoint, OPEN_ZOOM, MARK_ZOOM} from './record-points.js';

const freshness = pageFreshness();        // which source waits for its next round (data/freshness.json)

const $ = id => document.getElementById(id);
const t = pick(LANG);
const FIELDS = ['search', 'status', 'type', 'province'];
const BANGKOK = {center: [100.56, 13.735], zoom: 11.5};
/** Release tag of this module (index.html import map) — also versions the data files fetched later. */
const RELEASE = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();
const THEME_KEY = 'citymeter-condominium-theme';
const COLLATOR = new Intl.Collator('th');
/** From these zooms the buildings of the marks on screen light up, and the price tags show; at most this many of each. */
const NEAR_ZOOM = 15, NEAR_MAX = 40, TAG_ZOOM = 12.5, NAME_ZOOM = 14.3, TAG_MAX = 36;
/** The districts of the chosen province are filled until this zoom (the marks carry the reading from MARK_ZOOM), their chips shown a little longer; the subdistricts of a district until the shell's own limit. */
const DISTRICT_FILL_MAX_ZOOM = 13, DISTRICT_CHIP_MAX_ZOOM = 13.5, DISTRICT_FIT_MAX_ZOOM = 12.9;
/** Where a subdistrict's chip may stand round its label point, the point first: the subdistricts of an inner district are narrow, and each should keep its chip. */
const SUB_CHIP_TRIES = [[0, 0], [0, -26], [0, 26], [-36, 0], [36, 0], [0, -52], [0, 52], [-64, -28], [64, -28], [-64, 28], [64, 28], [-96, 0], [96, 0]];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobilePortrait = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;
/** Optional files, loaded after the first paint or when a view needs them. */
const LAZY = Object.freeze({records: 'data/records.json', points: 'data/record-points.json'});
/** Containers whose text the page builds in its own language (js/words.js): the shell's translator leaves them. */
const BUILT_TEXT = ['panel-view', 'map-aha', 'filter-chips', 'legend-areas', 'legend-marks', 'measure-switch', 'chart', 'chart-scope', 'result-rows', 'page-label', 'results-title', 'map-status', 'announcement'];

const state = {
  data: null, index: null, provincesGeo: null,
  // Optional files (LAZY): the decoded file, its promise while loading, and whether it failed.
  // points: the reference point of the records that have a drawn one (data/record-points.json, read once the records are in).
  records: null, points: null, loading: {}, failed: {},
  // What listings ask in a condominium (js/offers.js): undefined until one opens, then the files the site holds.
  offers: undefined,
  // The measure of the map, the lists and the charts (js/model.js#METRICS).
  metric: DEFAULT_METRIC, districtModel: null, measure: null,
  // Districts and subdistricts (js/shell/subareas.js): the store of outlines, where the records of a read province stand
  // (province → js/sublevel.js#placeRecords), and the areas the map draws inside the chosen province (levelOnView).
  subareas: null, asked: '', placements: new Map(), level: null,
  // The marks of the records on the map.
  marks: null, markByKey: new Map(),
  // Floor prices: the shard files (name → json, or 'loading' / 'failed'), and what the open record's section shows.
  shards: new Map(), floors: {id: '', set: 0, building: 0, read: '', hover: ''},
  unitNational: [], unitScope: [], recordScope: null, insight: null, scopeKey: '',
  view: 'provinces', page: 0,
  autoFocus: true, focusIds: [],
  panel: {mode: 'overview', id: ''}, history: [],
  map: null, loaded: false, mapTheme: '', initialCameraDone: false, tileTemplate: '',
  view3d: true, showAreas: true,
  massing: null, provinceLayers: null, provinceLabels: null, districtLabels: null, provinceModel: null, recordLayer: null, subLayers: null, areaCues: null, recordTags: null,
  places: null, floorStack: null, plan: null,
  unitById: new Map(), locateProvince: null, lastPreset: '', userCamera: false,
  // The area's context over time: Administrative Area's files, loaded the first time a view shows them; the range chip
  // the reader chose for each reading; `t`, the address's period.
  trend: {docs: new Map(), loading: new Set(), failed: new Set()}, trendChips: {}, t: '',
};

/* ---------- address (citymeter-shell, js/shell/url.js) ---------- */
// The page keeps its own parameter names inside (saveURL / restoreFromURL); the shell writes them in the shared
// grammar d · at · e · f.* · focus · view · v3d: a district is an `at` level (BKK/D/1039) and so is a subdistrict
// (BKK/S/103902; the official codes, which name their province too), an appraisal record an `e` item. The `e` kind is
// provisional until the dataset registry declares it.
const nav = createNavigator(createCodec({
  dataset: DATASET, levels: ['P', 'D', 'S'], place: {D: 'district', S: 'sub'}, provinceOf: provinceOfCode,
  items: {record: 'record'}, filters: FIELDS,
}), {onPop: restoreFromHistory});

/* ---------- helpers ---------- */
const values = () => Object.fromEntries(FIELDS.map(k => [k, $(k).value]));
const groups = () => state.data?.groups || [];
/** A district row under the filters: its records' totals, or a measured-zero row for a district without a record under them. */
const unitById = id => {
  if (!id) return null;
  const f = values();
  const base = state.unitById.get(id);
  if (base) return withRecordPrices(filterUnits([base], {status: f.status, type: f.type}, groups()), state.records, state.data.scale, f)[0] || {...base, records: 0, counted: 0, waiting: 0, groups: tableGroups(base.m, f.status), price: priceOf([]), base, zero: true};
  const a = state.index?.byId.get(id);
  return a ? {id, kind: 'unit', name: a.name, nameEn: a.nameEn, province: a.province, m: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], records: 0, counted: 0, waiting: 0,
    groups: groups().map(() => 0), price: priceOf([]), count: 0, zero: true} : null;
};
const recordById = id => (id && state.records?.byId.get(id)) || null;
const provinceRecord = code => state.index.provinceById.get(code) || null;
const nameOf = code => provinceName(code, LANG);
// Null-safe: an embedding page or extension may detach the tray while map callbacks are still queued.
const bottomSpace = () => ($('insights')?.getBoundingClientRect().height ?? 0) + 12;
/** Area/province labels also keep clear of the map attribution (its live height is --attrib-height on .map-panel). */
const labelBottomSpace = () => { const panel = document.querySelector('.map-panel'); return bottomSpace() + (panel ? parseFloat(getComputedStyle(panel).getPropertyValue('--attrib-height')) || 0 : 0); };
const activeFilterCount = f => FIELDS.filter(k => f[k]).length;
const overviewPanel = () => ({mode: 'overview', id: ''});
const announce = text => { $('announcement').textContent = text; };
const theme = () => document.documentElement.dataset.theme;
const focusMode = () => (state.autoFocus ? 'auto' : 'none');
const sheetOpen = () => mobilePortrait() && $('panel').classList.contains('is-open');
const animate = () => !reduced();
const cssVar = (name, fallback = '') => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
/** The open record (record mode), once the records are in. */
const openRecord = () => (state.panel.mode === 'record' ? recordById(state.panel.id) : null);
/** Where the open record stands on the map: its own building, else the list's reference point, else null. */
const openPoint = () => { const r = openRecord(), own = ownBuildings(r); return own ? own[0] : r && Number.isFinite(r.lon) && Number.isFinite(r.lat) ? [r.lon, r.lat] : null; };
/** Where the records of a read province stand among its subdistricts (js/sublevel.js#placeRecords), worked out once the outlines and the records are in. */
function placementOf(code) {
  if (!code || !state.records || state.subareas?.stateOf(code) !== 'ready') return null;
  if (!state.placements.has(code)) state.placements.set(code, placeRecords(state.records.records, state.subareas, code));
  return state.placements.get(code);
}
/** The open district: the one the panel shows, the district of the open subdistrict, or the open record's. */
const openDistrict = () => { const {mode, id} = state.panel; return mode === 'unit' ? id : mode === 'sub' ? districtOfCode(id) : openRecord()?.district || ''; };
/** The open subdistrict: the one the panel shows, or the one the open record stands in ('' while none is known for it). */
const openSub = () => { const {mode, id} = state.panel, r = openRecord(); return mode === 'sub' ? id : r ? placementOf(r.province)?.placeOf.get(r)?.code || '' : ''; };
const unitText = () => { const u = state.data?.meta?.price?.unit; return (LANG === 'en' ? u?.shortEn : u?.short) || t('บาท/ตร.ม.', 'baht/sq m'); };
const cameraPreset = () => presetFor({view3d: state.view3d, mode: state.panel.mode === 'record' && openPoint() ? 'detail' : 'overview'});

function saveURL() {
  const f = values(), p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  if (state.t) p.set('t', state.t);
  if (state.metric !== DEFAULT_METRIC) p.set('metric', state.metric);
  if (!state.autoFocus) p.set('areas', 'all');
  if (state.view !== 'provinces') p.set('view', state.view);
  const {mode, id} = state.panel;
  if (mode === 'record' && id) p.set('record', id);
  // The code of the open district or subdistrict names its province too.
  if ((mode === 'unit' || mode === 'sub') && id) { p.delete('province'); p.set(mode === 'sub' ? 'sub' : 'district', id); }
  if (!state.view3d) p.set('view3d', '0');
  nav.commit(p);
}

/* ---------- theme ---------- */
function applyTheme() {
  const value = $('theme').value;
  const next = value === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, value); } catch {}
  if (state.map && next !== state.mapTheme) {
    state.loaded = false;
    disposeSpatial();
    state.mapTheme = next;
    state.map.setStyle(buildMapStyle(next), {diff: false});
  }
  if (state.data) drawChart();
}

function disposeSpatial() {
  for (const k of ['places', 'floorStack', 'massing', 'recordLayer', 'areaCues', 'subLayers']) { try { state[k]?.dispose(); } catch (e) { console.warn('dispose', k, e); } state[k] = null; }
  state.provinceLayers = null; syncRecordPoints.key = '';
}

/* ---------- selection ---------- */
function refreshScope() {
  const f = values();
  const key = `${JSON.stringify(f)}|${state.records ? 'r' : ''}`;
  if (key === state.scopeKey) return;
  state.scopeKey = key;
  // The measure: the status and the use group (and the province below) — never the search, a finder of records.
  state.unitNational = withRecordPrices(filterUnits(state.data.units, {status: f.status, type: f.type}, groups()), state.records, state.data.scale, f);
  state.unitScope = f.province ? state.unitNational.filter(u => u.province === f.province) : state.unitNational;
  state.recordScope = state.records ? filterRecords(state.records.records, f) : null;
}

/* ---------- province → district → subdistrict (js/shell/subareas.js, js/sublevel.js) ---------- */
/** The subdistricts of a district under the filters (js/sublevel.js#subdistrictLevel); null until the outlines and the records are in. */
function subLevelOf(district) {
  const f = values();
  return subdistrictLevel(district, {store: state.subareas, placement: placementOf(provinceOfCode(district)), records: state.records, scale: state.data.scale, status: f.status, type: f.type});
}
/** The subdistricts of the open district as the level on view holds them, or null. */
const levelSub = (district = openDistrict()) => (state.level?.kind === 'S' && state.level.district === district ? state.level.sub : null);
/**
 * The areas the map draws inside the chosen province: its districts, or the subdistricts of the open district (`sub` and
 * its `measure` once the records are in). Null without a province or until its outlines are read: a site that does not
 * carry them keeps the chips and the lists.
 */
function levelOnView(measure) {
  const code = $('province').value;
  if (!code || state.subareas?.stateOf(code) !== 'ready') return null;
  const district = openDistrict();
  if (!district || provinceOfCode(district) !== code || !state.subareas.find(district)) return {kind: 'D', province: code, district: '', areas: state.subareas.districtsOf(code), measure: state.districtModel, sub: null};
  const sub = subLevelOf(district);
  return {kind: 'S', province: code, district, areas: state.subareas.unitsOf(district), measure: sub ? subMeasure(sub, measure) : null, sub};
}
/**
 * The open subdistrict as the outlines know it (js/shell/subareas.js#openedBy): a code they do not hold opens its
 * district, and a district the page does not know opens its province. Without the outlines the subdistrict level cannot
 * be read, so the district opens; while they load the panel waits.
 */
function settleArea() {
  const {mode, id} = state.panel;
  if (mode !== 'sub') return;
  const province = provinceOfCode(id), district = districtOfCode(id), read = state.subareas?.stateOf(province);
  const up = () => { state.panel = province && unitById(district)?.province === province ? {mode: 'unit', id: district} : overviewPanel(); };
  if (!province || read === 'failed') up();
  else if (read === 'ready' && !openedBy({province, kind: 'S', code: id}, state.subareas).sub) up();
}
/** The outlines of a province arrived: the areas are drawn, and a subdistrict the address names is framed. */
function onOutlines(code, province) {
  if (LANG === 'en') registerSubareaNames(province);
  if (!state.data || code !== $('province').value) return;
  update();
  if (state.loaded && state.panel.mode === 'sub' && !state.userCamera) fitMap();
}
/**
 * A site that does not carry the outlines keeps the province's own colour, the district chips and every list; it says so
 * once. The page reads again a moment later: the store names the file as failed only after this call returns.
 */
function onOutlinesFailed(code, error) {
  partial('subareas');
  console.warn('District and subdistrict outlines unavailable', error);
  setTimeout(() => { if (state.data && code === $('province').value) update({fit: state.loaded && state.panel.mode === 'sub'}); }, 0);
}

function update({fit = false} = {}) {
  refreshScope();
  const f = values();
  // A waiting status has no price summary in the file: it is read from the records.
  if ((f.search || (f.status && f.status !== 'counted')) && !state.records) ensureRecords();
  const scope = {data: state.data, records: state.records, status: f.status, type: f.type}, measure = {metric: state.metric, scale: state.data.scale, unit: t('แห่ง', 'condominiums')};
  state.insight = summarizeInsight(state.unitNational, {...scope, province: f.province, provinces: provinceList(), nameOf});
  state.focusIds = state.autoFocus && !zoneOpen() && !f.province ? state.insight.ids : [];
  state.provinceModel = buildProvinceModel(provinceRows(state.unitNational, scope), state.provincesGeo, measure);
  state.districtModel = f.province ? buildMeasure(districtsOf(state.unitScope, 'records'), measure) : null;
  // The outlines of the province on view are asked for once each time it is chosen: a file that failed is asked for again on the next visit.
  if (f.province !== state.asked) { state.asked = f.province; if (f.province) state.subareas.ensure(f.province); }
  state.page = 0;

  // Keep the panel honest: a district, a subdistrict or a record that is not known closes (a subdistrict to its district).
  if (state.panel.mode === 'unit' && !unitById(state.panel.id)) state.panel = overviewPanel();
  settleArea();
  if (state.panel.mode === 'record' && state.records && !recordById(state.panel.id)) state.panel = overviewPanel();
  // The areas the map draws inside the province, and the measure the legend explains: the level's own once a district is open.
  state.level = levelOnView(measure);
  state.measure = (state.panel.mode !== 'overview' && state.level?.kind === 'S' && state.level.measure) || state.districtModel || state.provinceModel;

  $('filter-count').textContent = activeFilterCount(f) ? String(activeFilterCount(f)) : '';
  $('filter-chips').innerHTML = renderFilterChips(f, {
    status: statusLabels(state.data.meta, LANG),
    type: Object.fromEntries(groups().map(g => [g.id, LANG === 'en' ? g.en : g.th])),
    province: Object.fromEntries(provinceList().map(p => [p.code, LANG === 'en' ? p.en : p.th]))}, LANG);
  renderPanel();
  renderLegend();
  if (state.loaded) {
    updateSpatialLayers();
    if (fit) fitMap();
    else if (state.lastPreset && cameraPreset() !== state.lastPreset) applyPreset(state.map, cameraPreset(), {animate: animate()});
    state.lastPreset = cameraPreset();
  }
  drawChart();
  syncList();
  saveURL();
  const records = state.unitScope.reduce((n, u) => n + u.records, 0), counted = state.unitScope.reduce((n, u) => n + u.counted, 0);
  announce(t(`${metricOf(state.metric).title} · ${num(records, LANG)} รายการในบัญชีราคาประเมิน · ${num(counted, LANG)} นับเข้าเขตหรืออำเภอแล้ว`,
    `${metricOf(state.metric).titleEn} · ${recordsText(records, LANG)} in the appraisal list · ${num(counted, LANG)} counted in their district`));
}

/** Another measure for the map, the lists and the charts; the place, the filters and the camera stay. */
function setMetric(id) {
  if (!METRICS[id] || id === state.metric) return;
  state.metric = id;
  update();
}

/** The records of the table: the open subdistrict's or district's, else those of the filters (null while they load). */
function tableRecords() {
  if (!state.records) return null;
  const {mode, id} = state.panel;
  if (mode === 'sub') { const sub = levelSub(); return sub ? sub.byId.get(id)?.list || [] : null; }
  if (mode === 'unit') {
    const f = values();
    return filterRecords(state.records.byDistrict.get(id) || [], {status: f.status, type: f.type});
  }
  return state.recordScope;
}

/** Counter + table: the records of the scope (the grain of the measure). */
function syncList() {
  const list = tableRecords();
  $('result-count').textContent = list ? num(list.length, LANG) : '…';
  const {mode, id} = state.panel, u = mode === 'unit' ? unitById(id) : null, s = mode === 'sub' ? state.subareas?.find(id) : null;
  const where = s ? areaName(s, LANG) : u ? districtText(state.index.byId.get(u.id) || u, u.province, LANG) : '';
  $('results-title').innerHTML = where ? t(`รายการใน${esc(where)}`, `Records in ${keep(where, LANG)}`) : t('รายการตามตัวกรอง', 'Records under the filters');
  const sig = `${list ? list.length : '-'}|${state.scopeKey}|${mode === 'unit' || mode === 'sub' ? id : ''}`;
  if (syncList.sig !== sig) state.page = 0;
  syncList.sig = sig;
  renderTable();
}

/* ---------- optional files (on demand) ---------- */
/**
 * Load one of the optional files (LAZY) once: after the first paint, or at once when a view needs it. A failure is said
 * on the page (PARTIAL) and leaves the rest working; the views that wait for it say so instead of staying empty.
 */
function ensureFile(name) {
  if (state[name] || state.loading[name]) return state.loading[name] || Promise.resolve(state[name]);
  if (state.failed[name]) return Promise.resolve(null);
  const resource = LAZY[name];
  state.loading[name] = fetchJSON(`${resource}${RELEASE ? `?v=${RELEASE}` : ''}`, {timeout: 60000})
    .then(json => {
      if (name === 'points') {
        if (!state.records) throw new Error('Records not loaded');
        state.points = decodeRecordPoints(json, state.records);
        state.marks = marksOf(state.points);
        state.markByKey = new Map(state.marks.map(m => [m.key, m]));
      } else state.records = decodeRecords(json, state.data);
      state.loading[name] = null;
      onFileLoaded(name);
      return state[name];
    })
    .catch(e => { state.loading[name] = null; state.failed[name] = true; partial(resource); console.warn(`${resource} unavailable`, e); renderPanel(); return null; });
  return state.loading[name];
}
const ensureRecords = () => ensureFile('records');
/** The records' reference points: read once the records are in (they attach to the records). */
const ensurePoints = () => (state.records ? ensureFile('points') : ensureRecords().then(r => (r ? ensureFile('points') : null)));

/** What a file that arrived changes: the views that wait for it, the table, the points on the map. */
function onFileLoaded(name) {
  const {mode} = state.panel;
  if (name === 'records') {
    ensurePoints();
    state.scopeKey = '';
    refreshScope();
    if (mode === 'record') { const r = recordById(state.panel.id); if (r) alignProvince(r.province); update(); ensureFloors(r); if (state.loaded && !state.userCamera) fitMap(); return; }
    // The subdistricts of an open district are read from the records: the level, the map and the panel again.
    if (mode === 'unit' || mode === 'sub') { update(); return; }
    // The prices of a waiting status are read from the records: the whole reading again.
    const {status} = values();
    if (status && status !== 'counted') { update(); return; }
    syncList();
    renderPanel();
    return;
  }
  if (name === 'points') {
    if (state.loaded) { updateSpatialLayers(); if (mode === 'record' && !state.userCamera) fitMap(); }
    renderLegend();
    renderPanel();
  }
}


/* ---------- the prices floor by floor (data/floors/<xx>.json) ---------- */
/** The shard of a record, loaded when it opens; a failure is said on the page and leaves the range of the record. */
function ensureFloors(record) {
  if (!record) return;
  const name = shardOf(record.id), held = state.shards.get(name);
  if (held && held !== 'failed') return;
  state.shards.set(name, 'loading');
  const file = `data/floors/${name}.json`;
  fetchJSON(`${file}${RELEASE ? `?v=${RELEASE}` : ''}`, {timeout: 60000})
    .then(json => { if (!json?.records || !Array.isArray(json.classes)) throw new Error('Invalid floors file'); state.shards.set(name, json); })
    .catch(e => { state.shards.set(name, 'failed'); partial('floors'); console.warn(`${file} unavailable`, e); })
    .finally(() => { if (state.panel.mode === 'record' && state.panel.id === record.id) { renderPanel(); if (state.loaded) updateSpatialLayers(); } });
}

/**
 * What the section of the open record shows: its price sets, the chosen set and building, and that building's drawing
 * ({status, sets, set, buildings, unpriced, building, section, read}). The record's own state (set, building, the slab being
 * read) starts again with every record. Null without an open record.
 */
function floorsView(record = openRecord()) {
  if (!record) return null;
  if (state.floors.id !== record.id) state.floors = {id: record.id, set: 0, building: 0, read: '', hover: ''};
  const view = state.floors, shard = state.shards.get(shardOf(record.id));
  if (!shard || typeof shard === 'string') return {status: shard === 'failed' ? 'failed' : 'loading'};
  const key = `${record.id}:${view.set}:${view.building}`;
  if (floorsView.key !== key) {
    const sets = sectionsOf(shard, record.id) || [], set = sets[Math.min(view.set, sets.length - 1)], priced = (set?.buildings || []).filter(hasPrice);
    // A floor another round names and this one does not is drawn all the same (“ไม่มีในบัญชีรอบนี้”): the section lists
    // every floor the building on the map is divided into.
    const at = Math.max(0, sets.indexOf(set)), drawn = new Map();
    const sectionOf = b => { if (!drawn.has(b)) drawn.set(b, buildSection(b, otherRounds(sets, at, b.name))); return drawn.get(b); };
    const buildings = priced.map(b => { const s = sectionOf(b); return {name: b.name, section: s, high: s.facts.high?.price ?? null, low: s.facts.low?.price ?? null}; });
    const slots = new Map();
    for (const x of sets) for (const b of x.buildings) slots.set(b.name, Math.max(slots.get(b.name) || 0, buildSection(b).slots));
    floorsView.key = key;
    floorsView.held = {status: 'ready', sets, set: Math.max(0, sets.indexOf(set)), buildings, unpriced: (set?.buildings || []).filter(b => !hasPrice(b)).map(b => b.name), building: Math.min(view.building, Math.max(0, buildings.length - 1)),
      section: buildings[Math.min(view.building, buildings.length - 1)]?.section || null, slotsOf: name => slots.get(name) || 0, sectionOf};
  }
  return {...floorsView.held, read: view.read};
}

/** Another round or another building of the section; the slab being read is let go. */
function setSection(field, value) {
  Object.assign(state.floors, {[field]: Number(value) || 0, read: '', hover: ''}, field === 'set' ? {building: 0} : {});
  renderPanel();
  if (state.loaded) updateSpatialLayers();
  document.querySelector(`#floor-section [data-action="section-${field}"]${field === 'building' && document.querySelector('#floor-section select') ? '' : `[data-value="${CSS.escape(String(value))}"]`}`)?.focus({preventScroll: true});
}

/**
 * Read one slab (a key of js/section.js#keysOf, '' for none): its words beside it, its floor on the building on the map.
 * `scroll`: bring the slab into the panel (a floor pressed on the map). `soft`: under the pointer only, never announced.
 */
function readSlab(key, {scroll = false, soft = false} = {}) {
  const view = floorsView(), section = view?.section, box = $('section-drawing');
  if (!section) return;
  if (soft) { if (state.floors.hover === key) return; state.floors.hover = key; } else Object.assign(state.floors, {read: key, hover: ''});
  const shown = soft ? key || state.floors.read : key, tip = $('slab-tip');
  if (box) {
    for (const el of box.querySelectorAll('.slab.is-read')) { el.classList.remove('is-read'); el.setAttribute('aria-selected', 'false'); }
    const el = shown ? box.querySelector(`[data-slab="${CSS.escape(shown)}"]`) : null;
    if (el) {
      el.classList.add('is-read'); el.setAttribute('aria-selected', 'true');
      if (!soft) box.setAttribute('aria-activedescendant', el.id);
      const words = readingOf(section, shown, {words: state.data.meta.section, unit: unitText(), effective: view.sets[view.set]?.effective, lang: LANG});
      tip.innerHTML = `<strong>${esc(words.floor)}</strong> <span>${esc(words.what)}</span><br><b class="data-number">${esc(words.price)}</b>${words.date ? ` <small>${esc(words.date)}</small>` : ''}`;
      tip.hidden = false;
      // Under the slab, over it when it is near the foot of the drawing.
      const row = el.getBoundingClientRect(), frame = box.getBoundingClientRect(), below = row.bottom - frame.top + 4;
      tip.style.top = `${below + tip.offsetHeight > frame.height ? Math.max(0, row.top - frame.top - tip.offsetHeight - 4) : below}px`;
      if (scroll) el.scrollIntoView({block: 'center', behavior: reduced() ? 'auto' : 'smooth'});
    } else { box.removeAttribute('aria-activedescendant'); if (tip) tip.hidden = true; }
  }
  drawFloors();
}
/** The levels a slab stands for, on the building it belongs to: what lights up on the map. */
function slabOnMap() {
  const view = floorsView(), key = state.floors.hover || state.floors.read;
  if (!view?.section || !key) return null;
  const words = readingOf(view.section, key, {words: state.data.meta.section, lang: LANG});
  return words ? {levels: words.levels, name: view.section.name} : null;
}
/** A floor pressed on the building: the same floor in the section (its building first, when the record has several). */
function readFloor({level, building}) {
  const view = floorsView();
  if (view?.status !== 'ready') return;
  // Buildings whose lists are the same answer for each other: the one the panel shows stays.
  const names = state.plan?.buildings.find(b => b.name === building)?.names || [building];
  const i = view.buildings.findIndex(b => names.includes(b.name)), same = names.includes(view.buildings[view.building]?.name);
  if (i >= 0 && !same && !state.plan?.same) { Object.assign(state.floors, {building: i, read: '', hover: ''}); renderPanel(); }
  const section = floorsView().section;
  const key = level === null ? '' : keysOf(section).find(k => { const words = readingOf(section, k, {words: state.data.meta.section, lang: LANG}); return words?.levels.includes(level); }) || '';
  openMobilePanel();
  if (mobilePortrait()) setSheet('full');
  readSlab(key, {scroll: true});
}
/** Pointer, tap and arrow keys on the drawing (it is made again with every panel: the events are delegated). */
function wireSection(view) {
  const slab = e => e.target.closest?.('#section-drawing [data-slab]');
  view.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const el = slab(e); if (el) readSlab(el.dataset.slab, {soft: true}); else if (state.floors.hover) readSlab('', {soft: true}); } });
  view.addEventListener('pointerleave', () => { if (state.floors.hover) readSlab('', {soft: true}); });
  view.addEventListener('click', e => { const el = slab(e); if (el) { readSlab(state.floors.read === el.dataset.slab ? '' : el.dataset.slab); $('section-drawing').focus({preventScroll: true}); } });
  view.addEventListener('change', e => { if (e.target.matches('select[data-action="section-building"]')) setSection('building', e.target.value); });
  view.addEventListener('keydown', e => {
    if (e.target.id !== 'section-drawing') return;
    const section = floorsView()?.section, keys = section ? keysOf(section) : [];
    if (e.key === 'Escape' && state.floors.read) { e.preventDefault(); readSlab(''); return; }
    if (!keys.length || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const i = keys.indexOf(state.floors.read), rowOf = k => (k?.startsWith('u:') ? `u${k}` : k?.split(':')[0]);
    let j = e.key === 'Home' ? 0 : e.key === 'End' ? keys.length - 1 : i < 0 ? 0 : i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1);
    // Up and down move a whole floor: past the other prices of the same floor.
    if (i >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const step = e.key === 'ArrowDown' ? 1 : -1; while (keys[j] && rowOf(keys[j]) === rowOf(keys[i])) j += step; }
    const key = keys[Math.max(0, Math.min(keys.length - 1, j))];
    readSlab(key);
    document.querySelector(`#section-drawing [data-slab="${CSS.escape(key)}"]`)?.scrollIntoView({block: 'nearest'});
  });
}

/* ---------- breadcrumb ---------- */
function renderCrumbs() {
  const {mode, id} = state.panel;
  const record = mode === 'record' ? recordById(id) : null;
  const districtId = openDistrict();
  const area = districtId ? state.index.byId.get(districtId) || null : null;
  const sub = mode === 'sub' ? state.subareas?.find(id) || null : null;
  const province = area?.province || record?.province || $('province').value;
  const crumbs = buildBreadcrumb({province, area: area && area.province === province ? {id: area.id, name: area.name, province: area.province} : null,
    sub: sub && sub.province === province ? {id: sub.code, name: sub.name, province: sub.province} : null});
  $('crumbs').innerHTML = renderBreadcrumb(crumbs);
  // Tab title: what the view shows, then the product, ≤ 60 characters (LDS FAVICON-01, js/shell/title.js).
  const place = sub ? areaName(sub, LANG) : area ? districtText(area, province, LANG) : province ? nameOf(province) : t('ประเทศไทย', 'Thailand');
  if (mode === 'record' && record) keepRecordName(record.name);
  document.title = pageTitle(mode === 'record' && record ? record.name : t(`ราคาประเมินคอนโด ${place}`, `Condominium appraisal prices, ${place}`));
  return crumbs;
}

/* ---------- panel ---------- */
/** A price as paint: its colour on the national scale, the ink that reads on it, and whether the figure needs a plate. */
const paint = price => { const fill = state.data.scale.fillOf(price); return {fill, ink: inkFor(fill), plate: needsPlate(fill)}; };
const panelCtx = () => ({meta: state.data.meta || {}, scale: state.data.scale, paint, index: state.index, lang: LANG, recordsLoaded: Boolean(state.records)});

/** A view that waits for an optional file: its back button and a loading line (never an empty panel). */
const waitingView = (text, failed) => `<section class="detail-head"><button type="button" class="btn quiet back" data-action="back">${t('กลับ', 'Back')}</button>
  <p class="hint">${esc(failed ? t('โหลดรายการไม่สำเร็จ ลองโหลดหน้าใหม่', 'The records did not load. Reload the page.') : text)}</p></section>`;

/* ---------- the area's context over time ---------- */
/** The name a reading's area reads under: ประเทศไทย, the province, เขต/อำเภอ and the district (English where it exists). */
function trendName(at, lang = LANG) {
  if (at === 'TH') return lang === 'en' ? 'Thailand' : 'ประเทศไทย';
  const [code, , district] = at.split('/');
  if (!district) return provinceName(code, lang) || code;
  const a = state.index?.byId.get(district);
  return a ? districtText(a, a.province, lang) : at;
}
/**
 * The readings for the overview (the country, or the province of the filter) or a district, with the sources for the
 * provenance line: condominiums registered by year (the province's line) and the area's people by month. Starts the
 * load of the files it still needs.
 */
function trendCtx(area) {
  const at = trendAt({province: area ? '' : values().province, area});
  const popFile = populationFile(at);
  const registrations = state.trend.docs.get(REGISTRATIONS_FILE) || null;
  const population = state.trend.docs.get(popFile) || null;
  if (!registrations) loadTrend(REGISTRATIONS_FILE, REGISTRATIONS_ID);
  if (!population) loadTrend(popFile, POPULATION_ID);
  // The department's monthly reports, counts and units: what the year that is not over is read by. A site without them keeps the yearly reading.
  const monthCount = state.trend.docs.get(REGISTRATIONS_MONTH_FILE) || null, monthUnits = state.trend.docs.get(REGISTRATIONS_MONTH_UNITS_FILE) || null;
  if (!monthCount) loadTrend(REGISTRATIONS_MONTH_FILE, REGISTRATIONS_MONTH_ID);
  if (!monthUnits) loadTrend(REGISTRATIONS_MONTH_UNITS_FILE, REGISTRATIONS_MONTH_UNITS_ID);
  const months = monthlyDocs(monthCount, monthUnits);
  const opts = {t: state.t, nameOf: trendName, lang: LANG};
  const reg = registrations ? registrationsBlock(registrations, at, {...opts, months, chip: state.trendChips[REGISTRATIONS_ID] || ''}) : '';
  const people = population ? populationBlock(population, at, {...opts, chip: state.trendChips[POPULATION_ID] || ''}) : '';
  if (!reg && !people) return null;
  // The two sources disagree where the registrations file shows none in a province this list holds records in.
  const code = trendProvince(at);
  const here = code === 'TH' ? 0 : state.data.areaTotals.get(code)?.records || 0;
  const disagree = reg && here && registrationsAllZero(registrations, at) ? {records: here, province: code} : null;
  return {registrations: reg, people, disagree, source: trendSources({registrations: reg ? registrations : null, months: reg ? months : null, population: people ? population : null}, LANG)};
}
/** Fetch one file once; a failure is said once (`trend`) and the views go on without that reading. */
function loadTrend(file, id) {
  const tr = state.trend;
  if (tr.docs.has(file) || tr.loading.has(file) || tr.failed.has(file)) return;
  tr.loading.add(file);
  fetchJSON(file, {timeout: 90000})
    .then(json => {
      const doc = id === POPULATION_ID ? populationDoc(json) : json;   // the population pack of the place holds five measures
      if (!validTrend(doc, id)) throw new Error(`Invalid trend file ${file}`);
      tr.docs.set(file, doc);
      if (state.data) renderPanel();
    })
    // A 404 is a site that does not carry the shared file (a site that publishes only some of the demos): the section is
    // not offered there, nothing is missing. Any other failure is said once.
    .catch(e => { tr.failed.add(file); if (e?.status !== 404) partial('trend'); console.warn('trend', e); })
    .finally(() => tr.loading.delete(file));
}
/** A range chip: redraw that reading with that range and keep the keyboard on the chip pressed. */
function setTrendChip(measure, chip) {
  state.trendChips[measure] = chip;
  renderPanel();
  document.querySelector(`#panel-view .trend[data-measure="${CSS.escape(measure)}"] [data-trend-chip="${CSS.escape(chip)}"]`)?.focus({preventScroll: true});
}

// Reading the market (shared shell, js/shell/market.js): the area on screen, or the whole country without one, or the condominium that is open.
const market = createMarket({fetchJSON, dataset: 'condominium'});
function marketView() {
  const {mode, id} = state.panel, u = mode === 'unit' && unitById(id), s = mode === 'sub' && state.subareas?.find(id), r = mode === 'record' && recordById(id);
  if (r) return Number.isFinite(r.lon) && Number.isFinite(r.lat) ? {lon: r.lon, lat: r.lat, province: r.province, district: r.district || '', subdistrict: r.sub?.code || ''} : {code: r.sub?.code ? `${r.province}/S/${r.sub.code}` : r.district ? `${r.province}/D/${r.district}` : r.province};
  return u ? {code: `${u.province}/D/${u.id}`} : s ? {code: `${s.province}/S/${s.code}`} : mode === 'overview' ? {code: values().province || 'TH'} : null;
}

function renderPanel() {
  const view = $('panel-view');
  const {mode, id} = state.panel;
  renderCrumbs();
  const ctx = panelCtx(), data = state.data, f = values();
  if (mode === 'unit' || mode === 'overview') ctx.trend = trendCtx(mode === 'unit' ? unitById(id) : null);
  let html = '';
  if (mode === 'unit') {
    const u = unitById(id);
    html = u ? renderDistrict(buildDistrictProfile(u, {data, records: state.records, status: f.status, type: f.type, units: state.unitNational, level: levelSub(id)}), ctx) : '';
  } else if (mode === 'sub') {
    // The subdistrict of the outlines: it waits for the outlines of its province and for the records (never an empty panel).
    const profile = buildSubProfile(id, levelSub(), {scale: data.scale}), area = state.subareas?.find(id);
    html = profile ? renderSubdistrict(profile, {...ctx, districtArea: state.subareas.find(profile.district)})
      : waitingView(area ? t(`กำลังโหลดรายการของ${areaName(area)}`, `Loading the records of ${areaName(area, 'en')}`) : t('กำลังโหลดขอบเขตแขวงและตำบล', 'Loading the subdistrict outlines'), state.failed.records);
  } else if (mode === 'record') {
    const r = recordById(id);
    ctx.floors = r ? floorsView(r) : null;
    ctx.building = r ? {state: state.places?.stateOf(r.id), plan: state.plan} : null;
    ctx.offers = r ? offersOf(state.offers, r.id) : [];
    if (state.offers === undefined) { state.offers = []; loadOffers().then(files => { state.offers = files; if (files.length && state.panel.mode === 'record') renderPanel(); }); }
    html = r ? renderRecord(buildRecordProfile(r, {data, records: state.records, atPoint: recordsAtPoint(state.points, r), pointsLoaded: Boolean(state.points)}), ctx)
      : state.records ? '' : waitingView(t('กำลังโหลดรายการ', 'Loading the records'), state.failed.records);
  }
  if (!html) {
    const overview = buildOverview(state.unitScope, {data, metric: state.metric, province: f.province, status: f.status, type: f.type, allUnits: state.unitNational, nameOf, records: state.records, points: state.points});
    const search = f.search ? buildSearch(f.search, {data, records: state.records, index: state.index, provinces: provinceList()}) : null;
    html = renderOverview({insight: state.insight, overview, focusMode: focusMode(), measure: state.measure, ctx, search});
    renderMapAha(state.insight, overview);
  } else {
    $('map-aha').hidden = true;
  }
  view.innerHTML = html;
  market.mount(view, marketView(), {fold: '[data-trend="people"]'});
  view.dataset.mode = mode;
  $('panel').dataset.mode = mode;
  const key = `${mode}:${id}:${f.province}:${f.type}:${f.status}`;
  $('sheet-back').hidden = state.panel.mode === 'overview';
  // A new subject opens the phone sheet at its resting height (short for an item).
  if (key !== renderPanel.lastKey) { $('panel').scrollTop = 0; setSheet(restSheet()); state.readerPitch = false; state.readerMovedAt = 0; }
  renderPanel.lastKey = key;
}

/** The finding on the map itself (the phone's dock): the price first, then what it hides, and the focus toggle. */
function renderMapAha(insight, overview) {
  const el = $('map-aha'), s = overview?.summary, price = overview?.price, unit = unitText();
  if (!s?.records) { el.hidden = true; return; }
  el.hidden = $('panel').classList.contains('is-open');
  const items = insight?.items || [], province = insight.mode === 'province' ? insight.home : '';
  const crumb = `<p class="map-aha-crumb">${esc(province ? `${t('ประเทศไทย', 'Thailand')} › ${nameOf(province)}` : t('ประเทศไทย', 'Thailand'))}</p>`;
  const compare = `<button type="button" class="btn" data-action="open-charts" data-value="${province ? 'districts' : 'provinces'}">${t('เปรียบเทียบ', 'Compare')}</button>`;
  if (insight.by !== 'price' || !price?.n) { el.innerHTML = `<div>${crumb}<h2>${bothNumbers(s, panelCtx(), {short: true})}</h2></div>${compare}`; return; }
  const b = v => `<b class="data-number">${v}</b>`;
  const names = items.map(x => esc(province ? districtText(state.index.byId.get(x.id) || x, province, LANG) : nameOf(x.code))).join(' · ');
  const line = !province && items.length ? t(`${b(pct(insight.value, insight.total))} ของคอนโดระดับบนสุดอยู่ใน ${names}`, `${b(pct(insight.value, insight.total))} of top-tier condominiums are in ${names}`)
    : t(`ค่ากลาง ${b(num(price.median, LANG))} ${unit} ${fromText(price.n, LANG)}${price.tiers[4] ? ` · ระดับบนสุด ${b(num(price.tiers[4], LANG))} แห่ง` : ''}`, `Median ${b(num(price.median, LANG))} ${unit} ${fromText(price.n, LANG)}${price.tiers[4] ? ` · ${b(num(price.tiers[4], LANG))} in the top tier` : ''}`);
  el.innerHTML = `<div>${crumb}<h2>${line}</h2></div>${province || !items.length ? compare : focusMode() === 'auto'
    ? `<button type="button" class="btn" data-action="clear-focus">${t('ทุกจังหวัดเท่ากัน', 'All alike')}</button>`
    : `<button type="button" class="btn primary" data-action="explore-top">${t('เน้น', 'Mark')}</button>`}`;
}

function pushHistory() {
  state.history.push({...state.panel, province: $('province').value});
  if (state.history.length > 20) state.history.shift();
}

function goBack() {
  // Every level change is a browser history entry (citymeter-shell): go up the way the browser's button does.
  if (nav.canGoBack()) { nav.back(); return; }
  const previous = state.history.pop();
  if (!previous) { state.panel = overviewPanel(); update({fit: true}); return; }
  if (previous.province !== $('province').value) $('province').value = previous.province || '';
  state.panel = {mode: previous.mode, id: previous.id};
  update({fit: true});
  ensureFor(previous.mode);
}

/** The optional files a view needs. */
function ensureFor(mode) {
  if (mode === 'unit' || mode === 'sub') ensureRecords();
  if (mode === 'record') { ensurePoints(); ensureFloors(openRecord()); }
}

/** A selection in another province moves the จังหวัด filter with it (the scope stays one coherent province). */
function alignProvince(code) {
  const current = $('province').value;
  if (current && code && current !== code) $('province').value = code;
}

/**
 * A district (เขต/อำเภอ): its records by status and use group, its subdistricts and its records list. The จังหวัด
 * filter moves to its province; the map frames the district.
 */
function selectUnit(id) {
  const u = unitById(id);
  if (!u) return;
  if (state.panel.mode !== 'unit' || state.panel.id !== id) pushHistory();
  $('province').value = u.province;
  state.panel = {mode: 'unit', id};
  update();
  ensureFor('unit');
  openMobilePanel();
  if (state.loaded) fitDistrict(u);
  announce(areaTitle(districtText(state.index.byId.get(u.id) || u, u.province, LANG), u, state.metric, unitText(), LANG));
}

/**
 * A subdistrict (แขวง/ตำบล) of the outlines: the same reading as its district, one level down. The จังหวัด filter moves
 * to its province; the map frames it and its condominiums carry the reading.
 */
function selectSub(code) {
  const area = state.subareas?.find(code);
  if (!area || area.level !== 'S') return;
  if (state.panel.mode !== 'sub' || state.panel.id !== code) pushHistory();
  $('province').value = area.province;
  state.panel = {mode: 'sub', id: code};
  update();
  ensureFor('sub');
  openMobilePanel();
  if (state.loaded) { state.userCamera = false; fitMap(); }
  announce(areaName(area, LANG));
}

/**
 * An appraisal record: its price and its floors, its building on the map, the condominiums round it, its status and area
 * statements. The records file (then the points and its floor file) loads first when needed; the map frames its building,
 * else the list's reference point, else its district.
 */
function selectRecord(id) {
  if (!id) return;
  if (state.panel.mode !== 'record' || state.panel.id !== id) pushHistory();
  const r = recordById(id);
  // A record outside the filters (a neighbour at the same point) clears the filters that hide it.
  if (r && state.recordScope && !state.recordScope.includes(r)) { $('search').value = ''; $('status').value = ''; $('type').value = ''; }
  if (r) alignProvince(r.province);
  state.panel = {mode: 'record', id};
  update();
  ensureFor('record');
  openMobilePanel();
  if (state.loaded && r) { state.userCamera = false; fitMap(); state.lastPreset = cameraPreset(); }
  if (r) announce(t(`เลือก ${r.name}${r.res ? ` ค่ากลาง ${num(r.res.median, LANG)} ${unitText()}` : ''}`, `Selected ${r.name}${r.res ? `, median ${num(r.res.median, LANG)} ${unitText()}` : ''}`));
}

/** Show the Aha's provinces under the focus stroke (auto mode; the address stays clean). */
function exploreTop() { state.autoFocus = true; update({fit: true}); closeMobilePanel(); }
/** Every province alike (?areas=all). */
function clearFocus() { state.autoFocus = false; update({fit: true}); }

function selectProvince(code) {
  const c = provinceCodeFrom(code);
  if (!c) return;
  if ($('province').value !== c || state.panel.mode !== 'overview') pushHistory();
  $('province').value = c;
  state.panel = overviewPanel();
  update({fit: true});
  openMobilePanel();
  announce(nameOf(c));
}

function resetToOverview({fit = true} = {}) {
  state.panel = overviewPanel();
  state.history = [];
  update({fit});
}

function clearFilter(key) {
  if (key === 'all') { $('filters').reset(); resetToOverview(); return; }
  if (FIELDS.includes(key)) $(key).value = '';
  update({fit: key !== 'search'});
}

/** A bar of a panel: the page narrows to that use group or status (pressed again: the filter is lifted), staying on the open district. */
function setFilter(field, value) {
  if (![...$(field).options].some(o => o.value === value)) return;
  $(field).value = $(field).value === value ? '' : value;
  state.history = [];
  const stay = ['unit', 'sub'].includes(state.panel.mode);
  if (!stay) state.panel = overviewPanel();
  update({fit: !stay});
}

function onPanelAction(event) {
  const chip = event.target.closest('[data-trend-chip]');
  if (chip) { setTrendChip(chip.closest('.trend')?.dataset.measure || POPULATION_ID, chip.dataset.trendChip); return; }
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const {action, id, value} = target.dataset;
  switch (action) {
    case 'select-unit': selectUnit(id); break;
    case 'select-sub': selectSub(id); break;
    case 'select-record': selectRecord(id); break;
    case 'select-province': selectProvince(id); break;
    case 'see-hidden': { openMobilePanel(); if (mobilePortrait()) setSheet('full'); const el = $('hidden-top'); el?.scrollIntoView({block: 'start', behavior: reduced() ? 'auto' : 'smooth'}); el?.focus({preventScroll: true}); break; }
    case 'section-set': setSection('set', value); break;
    case 'section-building': if (value !== undefined) setSection('building', value); break;
    case 'frame-building': state.userCamera = false; fitMap(); if (mobilePortrait()) setSheet('peek'); break;
    case 'filter-type': setFilter('type', value); break;
    case 'filter-status': setFilter('status', value); break;
    case 'back': goBack(); break;
    case 'explore-top': exploreTop(); break;
    case 'clear-focus': clearFocus(); break;
    case 'leave-province': $('province').value = ''; resetToOverview(); break;
    case 'open-charts': if (value) { state.view = value; saveURL(); } openInsights(true); closeMobilePanel(); break;
    case 'open-table': openTable(); $('toggle-table').focus({preventScroll: true}); break;
    case 'clear-filter': clearFilter(id); break;
    case 'crumb-country': $('province').value = ''; resetToOverview(); break;
    case 'crumb-province': { const c = provinceCodeFrom(id); if (c) $('province').value = c; resetToOverview(); break; }
    case 'crumb-area': selectUnit(id); break;
    case 'crumb-sub': selectSub(id); break;
    case 'crumb-expand': { const ol = target.closest('.crumbs'); ol.classList.add('is-expanded'); target.setAttribute('aria-expanded', 'true'); ol.querySelector('.crumb:not(.crumb-more)')?.focus({preventScroll: true}); break; }
    default: break;
  }
}

/* ---------- legend ---------- */
/** Map status: how many condominiums the map shows now and how many of them stand on a building of their own. */
function renderMapStatus() {
  const el = $('map-status'), map = state.map;
  if (!map || !state.loaded || !state.marks || !state.recordLayer || map.getZoom() < state.recordLayer.minZoom()) { el.textContent = ''; el.removeAttribute('title'); el.removeAttribute('aria-label'); return; }
  let n = 0, tied = 0;
  const seen = new Set();
  for (const f of map.queryRenderedFeatures({layers: ['record-ring']})) if (!seen.has(f.properties.key)) { seen.add(f.properties.key); n += Number(f.properties.n) || 1; if (Number(f.properties.tied)) tied++; }
  // A record whose building is drawn has no mark at its foot: it is counted by its building.
  const box = map.getCanvas().getBoundingClientRect();
  for (const key of state.built || []) {
    const at = state.places?.anchorOf(key.slice(2)), p = at && !seen.has(key) ? map.project([at[0], at[1]]) : null;
    if (p && p.x >= 0 && p.y >= 0 && p.x <= box.width && p.y <= box.height) { seen.add(key); n++; tied++; }
  }
  const text = t(`ในจอ ${placesText(n, LANG)} · รู้อาคาร ${num(tied, LANG)} · ที่เหลือรู้แค่ที่อยู่ตามบัญชี`, `${placesText(n, LANG)} on screen · building known for ${num(tied, LANG)} · the others at the list's address only`);
  el.innerHTML = `<span class="data-number">${num(n, LANG)}</span> ${t('แห่งในจอ', 'on screen')} · <i class="legend-mark is-tied" aria-hidden="true"></i><span class="data-number">${num(tied, LANG)}</span> ${t('รู้อาคาร', 'building known')}`;
  el.title = text;
  el.setAttribute('aria-label', text);
}

/** The switch of what an area shows (one choice of four, arrow keys as in any radio group). */
function renderSwitch() {
  const el = $('measure-switch');
  if (!el.childElementCount) {
    el.innerHTML = Object.values(METRICS).map(m => `<button type="button" role="radio" data-metric="${m.id}">${esc(LANG === 'en' ? m.labelEn : m.label)}</button>`).join('');
    el.setAttribute('aria-label', t('สิ่งที่แผนที่แสดงต่อพื้นที่', 'What the map shows for each area'));
    el.addEventListener('click', e => { const b = e.target.closest('[data-metric]'); if (b) setMetric(b.dataset.metric); });
    el.addEventListener('keydown', e => {
      const list = [...el.querySelectorAll('[data-metric]')], i = list.indexOf(document.activeElement);
      const j = {ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: list.length - 1}[e.key];
      if (i < 0 || j === undefined) return;
      e.preventDefault();
      const next = list[(j + list.length) % list.length];
      setMetric(next.dataset.metric); next.focus();
    });
  }
  for (const b of el.children) { const on = b.dataset.metric === state.metric; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.title = LANG === 'en' ? METRICS[b.dataset.metric].titleEn : METRICS[b.dataset.metric].title; }
}

function renderLegend() {
  const steps = $('legend-steps'), m = state.measure, scale = state.data.scale, code = $('province').value, unit = unitText();
  const zoom = state.map?.getZoom?.() ?? 6, lv = state.level, subs = state.panel.mode !== 'overview' && lv?.kind === 'S';
  // A price has one scale at every zoom; a count is ranked among the areas on view, and has no legend once the areas are gone.
  const areas = fillsOn(zoom), price = isPrice(state.metric) || !areas;
  renderSwitch();
  $('legend-title').textContent = price ? t(`ราคาประเมิน ${unit} · สีเดียวกันทั้งประเทศ`, `Appraisal price, ${unit} · one scale for the country`)
    : `${metricOf(state.metric)[LANG === 'en' ? 'titleEn' : 'title']} · ${subs ? t(`ราย${subdistrictWord(code)}`, 'by subdistrict') : code ? t(`ราย${districtWord(code)}`, 'by district') : t('รายจังหวัด', 'by province')}`;
  steps.innerHTML = price ? priceLegendHTML(scale, {lang: LANG, unit})
    : m?.ramp?.levels.length ? rampLegendHTML({...m.ramp, unit: state.metric === 'records' ? t('รายการ', 'records') : t('แห่ง', 'condominiums')}, {zero: m.zeroCount > 0, zeroTitle: state.metric === 'records' ? t('0 รายการ · บัญชีไม่มีรายการในพื้นที่นี้ตามตัวกรอง', '0 records · the list holds no record here under the filters') : t('0 แห่ง · มีราคา แต่ไม่มีห้องระดับบนสุดของประเทศ', '0 · priced condominiums, none with a top-tier unit'), lang: LANG})
      : `<span class="hint">${t('ไม่มีค่าในตัวกรองนี้', 'No value under these filters')}</span>`;
  if (!price) spaceTicks(steps);
  $('legend-areas').title = price ? t(`ครึ่งหนึ่งของคอนโดทั้งประเทศมีราคาไม่เกิน ${num(scale.median, LANG)} · 10% บนสุดเริ่มที่ ${num(scale.topFrom, LANG)} · สีเข้มสุดเริ่มที่ ${num(scale.cuts.at(-1), LANG)}`, `Half of the country's condominiums are at or below ${num(scale.median, LANG)} · the top 10% starts at ${num(scale.topFrom, LANG)} · the darkest colour starts at ${num(scale.cuts.at(-1), LANG)}`) : '';
  // Only the marks the map draws now are explained.
  const marks = Boolean(state.marks) && zoom >= (state.recordLayer?.minZoom() ?? MARK_ZOOM), hidden = areas && lv && state.metric === 'median' && (state.hiddenIds?.size || 0);
  // An area the list holds no record in stays bare: said where one is on view (a province of the country, a district or a subdistrict of the outlines).
  const bare = areas && price && (code ? Boolean(lv) && lv.areas.some(a => (m?.byId.get(a.code)?.state || 'no_record') === 'no_record') : state.provinceModel?.provinces.some(p => p.state === 'no_record'));
  const item = (cls, text, title = '') => `<span${title ? ` title="${esc(title)}"` : ''}><i class="${cls}" aria-hidden="true"></i>${esc(text)}</span>`;
  $('legend-marks').innerHTML = [
    areas && m?.fewCount ? item('legend-few', t('น้อยกว่า 5 แห่ง', 'fewer than 5')) : '',
    areas && subs && m?.unknownCount ? item('legend-nodata', t('ยังไม่ทราบ', 'not known'), t(`ไม่มีรายการที่ระบุ${subdistrictWord(code)}นี้ แต่ยังมีรายการของ${districtWord(code)}ที่ระบุ${subdistrictWord(code)}ไม่ได้`, 'No record is placed here, yet some records of the district have no subdistrict')) : '',
    areas && m?.noDataCount && isPrice(state.metric) ? item('legend-nodata', t('ไม่มีราคา', 'no price'), t('มีรายการ แต่ไม่มีราคาห้องพักอาศัย', 'records without a residential price')) : '',
    bare ? item('legend-bare', t('ไม่มีรายการในบัญชี', 'no record in the list')) : '',
    hidden ? item('legend-hidden', t('ค่ากลางต่ำ แต่มีห้องระดับบนสุด', 'low median, yet top-tier units')) : '',
    marks ? item('legend-mark is-tied', t('รู้อาคาร', 'building known'), t('หลักฐานตรงกันว่าเป็นอาคารนี้ หรือเป็นอาคารที่น่าจะใช่ กดหมุดเพื่อดูว่าเป็นแบบไหน', 'the evidence agrees on the building, or it is the probable one; open a mark to see which')) : '',
    marks ? item('legend-mark is-loose', t('รู้แค่ที่อยู่', 'address only'), t('จุดที่บัญชีเก็บไว้กับรหัสรายการ · ตัวเลขในวง = หลายรายการใช้จุดเดียวกัน', 'the point the list holds for the record · a number in the ring = records that share it')) : ''].filter(Boolean).join('');
  const panel = document.querySelector('.map-panel');
  panel.dataset.metric = state.metric;
  panel.classList.toggle('is-3d', state.view3d);
  panel.classList.toggle('has-estate', Boolean(openPoint()));
  panel.classList.toggle('is-province-zoom', zoom < PROVINCE_FILL_MAX_ZOOM);
}

/* ---------- charts ---------- */
let chartDispose = null;
function drawChart() {
  if (!state.data) return;
  chartDispose?.(); chartDispose = null;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === state.view));
  $('chart').setAttribute('aria-labelledby', 'tab-' + state.view);
  const f = values(), records = state.unitScope.reduce((n, x) => n + x.records, 0), counted = state.unitScope.reduce((n, x) => n + x.counted, 0);
  $('chart-scope').textContent = t(`${num(records, LANG)} รายการ · ${num(counted, LANG)} นับเข้าพื้นที่แล้ว`, `${recordsText(records, LANG)} · ${num(counted, LANG)} counted in their district`);
  if ($('insight-content').hidden) return;
  chartDispose = renderInsightChart({elementId: 'chart', view: state.view, metric: state.metric, units: state.unitScope, allUnits: state.unitNational, data: state.data, records: state.records, index: state.index,
    province: f.province, status: f.status, type: f.type, selectedDistrict: ['unit', 'sub'].includes(state.panel.mode) ? openDistrict() : '', lang: LANG, unit: unitText()},
  selection => { if (selection.type === 'province') selectProvince(selection.id); else if (selection.type === 'type') setFilter('type', selection.id); else if (selection.type === 'district') selectUnit(selection.id); });
}

function openInsights(open) {
  $('insight-content').hidden = !open;
  $('insights').classList.toggle('is-collapsed', !open);
  $('toggle-insights').setAttribute('aria-expanded', String(open));
  $('toggle-insights').textContent = open ? t('ย่อกราฟ', 'Close charts') : t('เปิดกราฟ', 'Open charts');
  requestAnimationFrame(() => { syncBottomPanel(); drawChart(); });
}

function syncBottomPanel() {
  const tray = $('insights');
  if (!tray) return;
  document.documentElement.style.setProperty('--bottom-panel-height', `${tray.getBoundingClientRect().height}px`);
  state.districtLabels?.layout();
  state.provinceLabels?.layout();
  state.recordTags?.layout();
}

/* ---------- table ---------- */
/** Open the table (the records load first when they are not in yet). */
function openTable() {
  $('results').hidden = false;
  if (!state.records) ensureRecords();
  if (renderTable.stale) renderTable();
  closeMobilePanel();
}

/** The records of the scope, the highest price first: name and status, median, lowest to highest, round, top floor, units, use, place. */
function renderTable() {
  if ($('results').hidden && renderTable.done) { renderTable.stale = true; return; }
  renderTable.done = true; renderTable.stale = false;
  const pageSize = 25, start = state.page * pageSize;
  const list = tableRecords();
  if (!list) {
    $('result-rows').innerHTML = `<tr><td colspan="8">${state.failed.records ? t('โหลดรายการไม่สำเร็จ', 'The records did not load') : t('กำลังโหลดรายการ', 'Loading the records')}</td></tr>`;
    $('page-label').textContent = '';
    $('prev-page').disabled = true; $('next-page').disabled = true;
    return;
  }
  if (!renderTable.sorted || renderTable.source !== list) { renderTable.sorted = [...list].sort(priceOrder); renderTable.source = list; }
  const rs = renderTable.sorted.slice(start, start + pageSize);
  const meta = state.data.meta;
  const dash = '<span class="hint">—</span>';
  $('result-rows').innerHTML = rs.map(r => {
    const area = r.district ? state.index.byId.get(r.district) : null;
    const g = r.group;
    const top = r.topFloor ?? r.floors;
    return `<tr>
      <td><button type="button" class="row-name brand-row" data-record="${esc(r.id)}"><span>${keep(r.name, LANG)}</span></button><small>${statusChip(meta, r.cohort, LANG)}</small></td>
      <td class="num">${r.res ? `<span class="price-mark"><i class="price-swatch" style="background:${state.data.scale.fillOf(r.res.median)}" aria-hidden="true"></i><span class="data-number">${num(r.res.median, LANG)}</span></span>` : dash}</td>
      <td class="num">${r.res ? `<span class="data-number">${num(r.res.min, LANG)}–${num(r.res.max, LANG)}</span>` : dash}</td>
      <td>${r.effective ? esc(yearText(r.effective, LANG)) : dash}</td>
      <td class="num"><span class="data-number">${top == null ? '—' : num(top, LANG)}</span></td>
      <td class="num"><span class="data-number">${r.units ? `${r.unitsAtLeast ? '≥ ' : ''}${num(r.units, LANG)}` : '—'}</span></td>
      <td>${g ? `${cueMarkup(seriesOf(g.id))}${esc(LANG === 'en' ? g.shortEn : g.short)}` : dash}</td>
      <td>${area ? `<button type="button" class="link-button" data-district="${esc(area.id)}">${keep(districtText(area, r.province, LANG), LANG)}</button>` : ''}<small>${r.sub ? `${keep(r.sub.name, LANG)} · ` : ''}${esc(nameOf(r.province))}</small></td></tr>`;
  }).join('') || `<tr><td colspan="8">${t('ไม่พบรายการตามตัวกรอง', 'No record under the filters')}</td></tr>`;
  $('page-label').textContent = list.length ? `${num(start + 1, LANG)}–${num(Math.min(start + pageSize, list.length), LANG)} / ${num(list.length, LANG)}` : t('0 รายการ', '0 records');
  $('prev-page').disabled = state.page === 0;
  $('next-page').disabled = start + pageSize >= list.length;
  for (const b of $('result-rows').querySelectorAll('[data-record]')) b.onclick = () => { selectRecord(b.dataset.record); $('panel').scrollTop = 0; };
  for (const b of $('result-rows').querySelectorAll('[data-district]')) b.onclick = () => { selectUnit(b.dataset.district); $('panel').scrollTop = 0; };
}

/* ---------- map ---------- */
function cameraPadding() {
  const height = $('map').clientHeight, panel = $('insights').getBoundingClientRect().height;
  const edge = Math.min(48, Math.max(12, (height - panel) / 6));
  const mapTop = $('map').getBoundingClientRect().top, toolbar = document.querySelector('.map-toolbar').getBoundingClientRect();
  const aha = $('map-aha'), legend = $('map-legend');
  // On a wide map the legend stands in a corner: the areas use the height beside it. On a phone the dock spans the map.
  const chromeTop = !mobilePortrait() ? null : !aha.hidden && aha.offsetHeight ? aha.getBoundingClientRect().top : legend.offsetHeight ? legend.getBoundingClientRect().top : null;
  let bottom = chromeTop != null ? height - (chromeTop - mapTop) + 12 : panel + edge;
  if (mobilePortrait() && $('panel').classList.contains('is-open')) bottom = Math.max(bottom, Math.round($('panel').getBoundingClientRect().height) - (window.innerHeight - height - mapTop) + 8);
  return {top: Math.max(edge, toolbar.bottom - mapTop + 12), left: edge, right: edge, bottom: Math.min(height * 0.7, bottom)};
}

/** LngLatBounds around [[w, s], [e, n]] boxes, or null. */
function boundsOf(boxes) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const b of boxes) if (b) { w = Math.min(w, b[0][0]); s = Math.min(s, b[0][1]); e = Math.max(e, b[1][0]); n = Math.max(n, b[1][1]); }
  return Number.isFinite(w) ? new maplibregl.LngLatBounds([w, s], [e, n]) : null;
}
const recordBox = r => (Array.isArray(r?.bbox) ? [[r.bbox[0], r.bbox[1]], [r.bbox[2], r.bbox[3]]] : null);
const countryBox = () => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of state.index.provinces) if (p.bbox) { w = Math.min(w, p.bbox[0]); s = Math.min(s, p.bbox[1]); e = Math.max(e, p.bbox[2]); n = Math.max(n, p.bbox[3]); }
  return Number.isFinite(w) ? [[w, s], [e, n]] : [[97.34, 5.61], [105.64, 20.47]];
};

/**
 * The padding that shows a box largest without the legend over it (a wide map: the legend stands at its lower left): the
 * whole height when the box stays clear of the legend, else the room over it or beside it.
 */
function clearPadding(b) {
  const pad = cameraPadding(), legend = $('map-legend').getBoundingClientRect(), map = $('map').getBoundingClientRect();
  if (mobilePortrait() || !legend.width) return pad;
  const y = lat => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)), w = ((b.getEast() - b.getWest()) * Math.PI) / 180, h = y(b.getNorth()) - y(b.getSouth());
  const over = Math.max(pad.bottom, map.bottom - legend.top + 10), beside = legend.right - map.left + 10;
  const tries = [pad, {...pad, bottom: over}, {...pad, left: beside}].map((p, i) => {
    const width = map.width - p.left - p.right, height = map.height - p.top - p.bottom, scale = Math.min(width / w, height / h);
    const left = p.left + (width - w * scale) / 2, bottom = p.bottom + (height - h * scale) / 2;
    return {p, scale: i === 0 && left < beside && bottom < over ? 0 : scale};
  });
  return tries.reduce((best, x) => (x.scale > best.scale ? x : best)).p;
}

/** Frame provinces or a district (plan: an area is wider than a pitched view can hold). */
function fitAreas(areas, {instant = false, maxZoom = 11} = {}) {
  const b = boundsOf(areas.map(recordBox));
  if (!b || !state.map) return;
  fitPitched(state.map, b, {preset: 'plan', padding: clearPadding(b), maxZoom, minZoom: 4.5, animate: animate() && !instant, shift: mobilePortrait() ? -0.08 : null});
}

function fitCountry({instant = false} = {}) {
  const b = boundsOf([countryBox()]);
  fitPitched(state.map, b, {preset: 'plan', padding: clearPadding(b), maxZoom: 7, minZoom: 4, animate: animate() && !instant});
}

/**
 * Frame a district (its bbox in the area index; its province when the index has none): at most just under the zoom
 * where the base map's buildings appear, so that its subdistricts read as areas of colour.
 */
function fitDistrict(u, {instant = false} = {}) {
  const a = u ? state.index.byId.get(u.id) : null;
  if (a?.bbox) fitAreas([a], {instant, maxZoom: DISTRICT_FIT_MAX_ZOOM});
  else if (u) fitAreas([provinceRecord(u.province)], {instant});
}

/** Frame a subdistrict by its outline (js/shell/subareas.js#areaBounds); false until the outlines of its province are read. */
function fitSub(code, {instant = false} = {}) {
  const area = state.subareas?.find(code), b = area && state.map ? boundsOf([areaBounds(area)]) : null;
  if (!b) return false;
  fitPitched(state.map, b, {preset: 'plan', padding: clearPadding(b), maxZoom: 15, minZoom: 4.5, animate: animate() && !instant, shift: mobilePortrait() ? -0.08 : null});
  return true;
}

/** The free part of the map (px in its container): clear of the toolbar, the charts tray and the phone sheet; `beside` also keeps clear of the legend at its lower left. */
function freeBox({beside = false} = {}) {
  const pad = cameraPadding(), map = $('map'), wide = !mobilePortrait();
  const legend = $('map-legend').getBoundingClientRect(), left = wide && legend.width ? (beside ? Math.round(legend.right - map.getBoundingClientRect().left) + 10 : 16) : pad.left;
  return {left, right: map.clientWidth - (wide ? 56 : 12), top: pad.top, bottom: Math.max(pad.top + 160, map.clientHeight - (wide ? $('insights').getBoundingClientRect().height + 24 : pad.bottom))};
}

const planRings = () => (state.plan?.buildings || []).flatMap(b => b.parts.map(p => p.geometry.coordinates[0]));
/** The coloured buildings of the other records on screen. */
const othersBuilt = () => { const open = openRecord()?.id; return state.places ? state.places.features().filter(f => !f.properties.place_ids.includes(open)) : []; };
/** Frame the open record's building whole, corner-on in two-point perspective, so that its floors read; false when it is not on the map yet. */
function fitRecordBuilding({instant = false} = {}) {
  const points = state.view3d ? stackPoints(state.plan) : [];
  if (!points.length) return false;
  const rings = planRings(), here = openPoint();
  // The corner with the least in front of it, among the grey buildings and the coloured ones.
  const obstacles = [...(state.massing?.obstaclesNear(here, 400) || []), ...othersBuilt().map(f => ({ring: f.geometry.coordinates[0], height: f.properties.display_height_m}))];
  // Several buildings of the record are seen side by side, not one behind the other.
  const own = state.plan.buildings.map(b => ({ring: b.parts.reduce((most, p) => ((p.properties.height_m || 0) > (most.properties.height_m || 0) ? p : most)).geometry.coordinates[0], height: b.heightM}));
  const view = {bearing: twoPointBearing(rings, state.map.getBearing(), obstacles, own), minZoom: 14, maxZoom: Math.min(BUILDING_MAX_ZOOM, 19.5), fill: 0.86}, whole = freeBox(), beside = freeBox({beside: true});
  // Beside the legend when the building stays about as large there, so that nothing covers its lower floors; a wide one takes the whole map.
  const zoomIn = box => fitBuilding(state.map, points, {...view, box, apply: false})?.zoom ?? -Infinity;
  const box = beside.left > whole.left && zoomIn(beside) >= zoomIn(whole) - 0.25 ? beside : whole;
  fitBuilding(state.map, points, {...view, box, animate: animate() && !instant});
  return true;
}

/** Frame the open record's place: the model preset in 3D, plan with 3D off or while the phone sheet covers the map. */
function fitPoint(point, {instant = false} = {}) {
  const preset = !state.view3d ? 'plan' : 'model';
  const offset = sheetOpen() ? [0, -Math.round($('panel').offsetHeight / 3)] : [0, 0];
  framePoint(state.map, point, {preset, zoom: 15.5, offset, animate: animate() && !instant});
}

function fitMap({instant = false} = {}) {
  if (!state.loaded) return;
  const {mode, id} = state.panel;
  if (mode === 'unit') { fitDistrict(unitById(id), {instant}); return; }
  if (mode === 'sub') { if (!fitSub(id, {instant})) fitDistrict(unitById(districtOfCode(id)), {instant}); return; }
  if (mode === 'record') {
    const point = openPoint();
    // The building first; until its tiles are read the camera waits over its point (onPlaces frames it when it arrives).
    if (point) { if (!fitRecordBuilding({instant})) fitPoint(point, {instant}); return; }
    const r = recordById(id);
    if (r) fitDistrict({id: r.district, province: r.province}, {instant});
    return;
  }
  const province = $('province').value ? provinceRecord($('province').value) : null;
  if (province) { fitAreas([province], {instant}); return; }
  fitCountry({instant});
}

/** An area's chip: its name over the figure of the measure and the n behind it. */
function areaChip(x, name, m, more) {
  const f = figureText(x, state.metric, LANG, {short: true, fewBelow: state.data.scale.fewBelow});
  return {id: x.id, name, value: f.value, note: f.note, state: m?.state || 'measured', few: Boolean(m?.few), swatch: m?.fill || '', title: areaTitle(name, x, state.metric, unitText(), LANG), ...more};
}

/** Province chips: every province with a figure (the chosen one first, the others quiet; the first finding's, then the most condominiums). */
function provinceLabelItems() {
  const pm = state.provinceModel, code = $('province').value;
  if (!pm) return [];
  const focus = new Set(state.focusIds), n = p => p.price?.n || 0;
  return pm.provinces.filter(p => p.records > 0 || p.code === code)
    .sort((a, b) => (b.code === code) - (a.code === code) || focus.has(b.code) - focus.has(a.code) || n(b) - n(a) || b.records - a.records)
    .map(p => areaChip(p, nameOf(p.code), pm.byId.get(p.code), {quiet: Boolean(code) && p.code !== code, selected: p.code === code, center: p.label}));
}

/** The figure of a subdistrict under the measure in use, as {value, note}: as a district's (“จาก N แห่ง” below five), or “not known”. */
function subFigure(x, m) {
  if (m?.state === 'unknown') return {value: '—', note: t('ยังไม่ทราบ', 'not known')};
  return figureText(x, state.metric, LANG, {short: true, fewBelow: state.data.scale.fewBelow});
}
/** The whole reading of a subdistrict in one line (titles and labels for screen readers). */
function subTitle(name, x, m, lost = 0) {
  const p = x.area.province;
  if (m?.state === 'unknown') return t(`${name} · ยังไม่ทราบ: ไม่มีรายการที่ระบุ${subdistrictWord(p)}นี้ แต่ยังระบุ${subdistrictWord(p)}ไม่ได้ ${placesText(lost, LANG)}ใน${districtWord(p)}เดียวกัน`, `${name} · not known: no record is placed here, yet ${num(lost, LANG)} of the same district have no subdistrict`);
  return areaTitle(name, x, state.metric, unitText(), LANG);
}
/** A subdistrict's chip at its label point (js/shell/subareas.js gives the point): the name, the figure and the n behind it; dashed below five prices, as a district's. */
function subChip(x, m, more) {
  const name = areaName(x.area, LANG), f = subFigure(x, m);
  return {id: x.id, name, value: f.value, note: f.note, state: m?.state === 'unknown' ? 'no_data' : m?.state || 'measured', few: Boolean(m?.few), swatch: m?.fill || '', title: subTitle(name, x, m, state.level?.sub?.lost.length || 0), center: x.area.label, tries: SUB_CHIP_TRIES, ...more};
}

/**
 * Chips of the areas inside the chosen province. The subdistricts of the open district first (the open one, then the most
 * condominiums); then the districts at their label points (the open one first, then the most condominiums) — quiet once a
 * district is open, and the open district itself is told by its subdistricts.
 */
function areaLabelItems() {
  const code = $('province').value;
  if (!code || !state.showAreas) return [];
  const open = openDistrict(), sub = openSub(), lv = state.level, n = x => x.price?.n || 0;
  const subs = lv?.kind === 'S' && lv.sub ? lv.sub.rows.filter(x => x.records > 0 || x.id === sub)
    .sort((a, b) => (b.id === sub) - (a.id === sub) || n(b) - n(a) || b.records - a.records)
    .map(x => subChip(x, lv.measure.byId.get(x.id), {quiet: Boolean(sub) && x.id !== sub, selected: x.id === sub})) : [];
  const districts = state.unitScope.filter(x => x.province === code && x.records > 0 && !(subs.length && x.id === open))
    .sort((a, b) => (b.id === open) - (a.id === open) || n(b) - n(a) || b.records - a.records)
    .map(x => { const a = state.index.byId.get(x.id); return areaChip(x, districtText(a || x, x.province, LANG), state.districtModel?.byId.get(x.id), {quiet: Boolean(open) && x.id !== open, selected: x.id === open, center: a?.label || null, maxZoom: DISTRICT_CHIP_MAX_ZOOM}); });
  return [...subs, ...districts];
}

/** [lon, lat, roof in metres] of a record's drawn building (the open one as high as its floors are drawn; of several, the tallest), or null. */
function roofOf(record) {
  const at = state.places?.anchorOf(record.id);
  if (!at || record !== openRecord() || state.plan?.mode !== 'floors') return at;
  const top = state.plan.buildings.reduce((a, b) => (b.heightM > a.heightM ? b : a)), spot = state.plan.buildings.length > 1 && record.link?.points?.[top.point];
  return spot ? [spot[0], spot[1], top.heightM] : [at[0], at[1], top.heightM];
}
/** Where the open record's buildings stand on the screen ([] when none is drawn): the tags of other records keep off them. */
function openBuildingBoxes() {
  if (!state.view3d || !state.plan?.buildings.length || !state.map) return [];
  return state.plan.buildings.map(b => screenBounds(state.map, stackPoints({mode: state.plan.mode, buildings: [b]}))).filter(Boolean).map(b => ({left: b.minX, right: b.maxX, top: b.minY, bottom: b.maxY}));
}

/** Price tags over the marks on screen: the open record first, then the nearest to the middle of the view; the name joins the price close in. */
function recordTagItems() {
  const map = state.map;
  if (!state.marks || !map || map.getZoom() < Math.max(TAG_ZOOM, marksFrom()) || !state.recordLayer) return [];
  const bounds = map.getBounds(), c = map.getCenter(), open = openRecord(), names = map.getZoom() >= NAME_ZOOM, shown = shownRecords(), focus = markFocus();
  return state.marks.filter(m => bounds.contains(m.at) && (!shown || m.records.some(r => shown.has(r))) && (!focus || m.records.some(focus)) && inOpenZone(m.at[0], m.at[1]))
    .map(m => ({m, d: open && m.records.includes(open) ? -1 : (m.at[0] - c.lng) ** 2 + (m.at[1] - c.lat) ** 2})).sort((a, b) => a.d - b.d).slice(0, TAG_MAX * 2)
    // A tag stands on the roof of a building that is drawn, else over its mark.
    .map(({m, d}) => { const w = markText(m, {unit: unitText(), lang: LANG, scale: state.data.scale}), roof = m.tied && state.view3d ? roofOf(m.records[0]) : null; return {id: m.key, name: names || d < 0 ? w.name : '', value: w.price == null ? t('ไม่มีราคา', 'no price') : num(w.price, LANG), title: w.title, center: roof || m.at, swatch: w.price == null ? '' : state.data.scale.fillOf(w.price), selected: d < 0, state: w.price == null ? 'no_data' : 'measured'}; });
}

function scheduleLabelView() {
  clearTimeout(scheduleLabelView.timer);
  scheduleLabelView.timer = setTimeout(() => { if (state.loaded) { state.districtLabels?.layout(); state.provinceLabels?.layout(); state.recordTags?.update(recordTagItems()); syncPlaces(); renderLegend(); renderMapStatus(); } }, 60);
}

/** The subject's own focus for the buildings in detail: a square round the open record's place. */
function subjectRegions() {
  const point = openPoint();
  return point ? [squareAround(point[0], point[1], SITE_CONTEXT_MIN_M)] : [];
}

/**
 * The camera's square while it looks outside the subject's own focus, from FOCUS_MIN_ZOOM in (js/regions.js). While areas
 * carry the measure the camera calls for no buildings of its own: below the zoom where the base map draws its buildings
 * a filled district or subdistrict reads as one colour.
 */
function cameraContext(base = subjectRegions()) {
  const map = state.map;
  if (state.cameraHeld || !map || typeof map.getZoom !== 'function') return null;
  if (map.getZoom() < CITY_MIN_ZOOM && fillsOn(map.getZoom())) return null;
  return cameraSquare(map.getCenter().toArray(), map.getZoom(), {base, minZoom: FOCUS_MIN_ZOOM});
}

/** Massing focus regions: the subject's own focus, plus the camera's square when the camera looks elsewhere. */
function massingRegions() {
  const base = subjectRegions();
  const camera = cameraContext(base);
  state.cameraKey = camera?.key || '';
  return camera ? [...base, camera.ring] : base;
}

/** After a move: read again round the camera when it has left its cell or crossed FOCUS_MIN_ZOOM (else nothing). */
function followCamera() {
  state.cameraHeld = false;
  if (!state.loaded || !state.massing) return;
  if ((cameraContext()?.key || '') !== state.cameraKey) updateSpatialLayers();
}

/**
 * Whether areas carry the measure on the map now: the provinces, the districts of the chosen province until one opens,
 * the subdistricts of the open district until one of them or a record opens — each up to its own zoom, from where the
 * condominiums carry the reading.
 */
function fillsOn(zoom = state.map?.getZoom?.() ?? 6) {
  if (!state.showAreas) return false;
  const {mode} = state.panel, lv = state.level;
  if (mode === 'overview') return zoom < ($('province').value ? DISTRICT_FILL_MAX_ZOOM : PROVINCE_FILL_MAX_ZOOM);
  return mode === 'unit' && lv?.kind === 'S' && Boolean(lv.measure) && zoom < SUBAREA_FILL_MAX_ZOOM;
}
/**
 * From which zoom the condominiums show: from far out once a subdistrict or a record is open (they carry the reading
 * there); while the subdistricts of an open district are filled, from where those fills end.
 */
function marksFrom() {
  const {mode} = state.panel, lv = state.level;
  if (mode === 'overview') return MARK_ZOOM;
  return mode === 'unit' && lv?.kind === 'S' && lv.measure ? SUBAREA_FILL_MAX_ZOOM : OPEN_ZOOM;
}
/**
 * The districts of the chosen province or the subdistricts of the open district on the map (js/shell/subareas.js draws
 * them), each in the state of the measure in use, with the page's cues that are not a colour over them (js/area-cues.js).
 */
function syncAreaLayers() {
  const lv = state.showAreas ? state.level : null, filled = fillsOn(), m = lv?.measure?.byId || null, scale = state.data.scale;
  syncAreaLayers.filled = filled;
  // The areas whose median hides an upper group: below the country's median, yet with units of the country's top tier.
  // A subdistrict needs five prices for it (js/sublevel.js); provinces and districts keep their rule.
  const rows = !lv ? [] : lv.kind === 'S' ? lv.sub?.rows || [] : state.unitScope;
  const least = lv?.kind === 'S' ? scale.fewBelow : 1;
  state.hiddenIds = new Set(state.metric === 'median' ? rows.filter(x => m?.get(x.id)?.state === 'measured' && x.price.n >= least && x.price.median < scale.median && x.price.holding > 0).map(x => x.id) : []);
  if (!state.subLayers) return;
  if (!lv) { state.areaCues?.update(); state.subLayers.update({areas: []}); return; }
  state.subLayers.update({areas: lv.areas, frame: lv.kind === 'S', selected: lv.kind === 'S' ? openSub() : '',
    ...shellReading({stateOf: code => m?.get(code)?.state || 'no_record', fillOf: code => m?.get(code)?.fill || '', filled})});
  state.areaCues?.update({codes: lv.areas.map(a => a.code), visible: filled,
    cueOf: code => { const c = m?.get(code); return c ? {zero: c.state === 'measured_zero', few: c.few, hidden: state.hiddenIds.has(code)} : null; }});
}

function updateSpatialLayers() {
  if (!state.loaded) return;
  const code = $('province').value;
  state.provinceLayers?.update({model: state.provinceModel, selectedCode: code, focus: state.focusIds, visible: state.showAreas, districts: Boolean(state.level)});
  syncAreaLayers();
  // The chips of districts and subdistricts first: the province chips keep clear of them (their layout reads those chips' places).
  state.districtLabels?.update(areaLabelItems(), {visible: state.showAreas});
  state.provinceLabels?.update(state.showAreas ? provinceLabelItems() : [], {visible: state.showAreas});
  syncRecordPoints();
  state.recordTags?.update(recordTagItems());
  syncPlaces();
  renderLegend();
  syncMassing();
}

/**
 * The basemap's other buildings (OpenStreetMap through OpenMapTiles) as quiet context; the ones drawn in colour leave their
 * grey copy out. Shaping them is the page's heaviest work, and the coloured set settles in a few steps while the camera
 * lands: the calls of a moment are made once.
 */
function syncMassing() {
  clearTimeout(syncMassing.timer);
  syncMassing.timer = setTimeout(() => { if (state.loaded) shapeMassing(); }, state.places?.features().length ? 240 : 0);
}
function shapeMassing() {
  const point = openPoint(), regions = massingRegions(), rings = state.view3d ? planRings() : [];
  // Round an open building the surroundings go quiet and what would hide it turns see-through (js/massing.js#setScene).
  const tall = Math.max(0, ...(state.plan?.buildings || []).map(b => b.heightM)), scene = rings.length ? `${rings.length}:${tall}:${rings[0][0]}` : '';
  if (scene !== shapeMassing.scene || shapeMassing.on !== state.massing) { Object.assign(shapeMassing, {scene, on: state.massing}); state.massing?.setScene(rings.length ? 'eye' : 'default', rings.map(ring => ({ring, height: tall}))); }
  state.massing?.update({regions, hosts: state.places?.rings() || [], anchors: point ? [point] : [state.map.getCenter().toArray()], zones: [], own: [], enabled: true, city: state.view3d, zoom: state.map.getZoom(), latitude: state.map.getCenter().lat})?.catch(e => console.warn('Massing', e));
}

/** The records the filters keep, whatever the province (null: every one): what the map marks. */
function shownRecords() {
  const f = values(), key = `${state.scopeKey}`;
  if (shownRecords.key !== key) {
    const list = state.records ? filterRecords(state.records.records, {...f, province: ''}) : [];
    shownRecords.key = key;
    shownRecords.set = !state.records || list.length === state.records.records.length ? null : new Set(list);
  }
  return shownRecords.set;
}
/** Which records are in focus: those of the open district, else of the chosen province, else all (null). */
function markFocus() {
  const code = $('province').value, {mode, id} = state.panel;
  if (mode === 'sub') { const at = placementOf(provinceOfCode(id))?.placeOf; return at ? r => at.get(r)?.code === id : r => r.district === districtOfCode(id); }
  return mode === 'unit' ? r => r.district === id : code ? r => r.province === code : null;
}

/** The condominiums on the map (js/record-points.js): those of the filters; once a district or a record is open they show from further out. */
function syncRecordPoints() {
  if (!state.recordLayer || !state.marks) return;
  const key = `${state.scopeKey}|${$('province').value}|${['unit', 'sub'].includes(state.panel.mode) ? state.panel.id : ''}|${placementOf($('province').value) ? 'p' : ''}|${theme()}`;
  if (key !== syncRecordPoints.key || !syncRecordPoints.collection) {
    syncRecordPoints.key = key;
    syncRecordPoints.collection = markCollection(state.marks, {scale: state.data.scale, visible: shownRecords(), inFocus: markFocus(), neutral: cssVar('--data-no-data', '#D5DAD6')});
  }
  // A record whose building is drawn needs no mark at its foot: the building carries its colour and its tag.
  const built = state.view3d && state.places ? [...new Set(state.places.features().flatMap(f => f.properties.place_ids))].map(id => `b:${id}`) : [];
  const r = openRecord();
  state.built = built;
  state.recordLayer.update({points: syncRecordPoints.collection, selected: r && !built.includes(`b:${r.id}`) ? openPoint() : null, minZoom: marksFrom(), without: built});
}

/* ---------- the buildings of the condominiums (citymeter-shell, js/shell/venue-campus.js) ---------- */
/**
 * A record's place for the shell. A record tied to its own building stands in that building: there its tag stands, the shell
 * goes on reading while that spot is on screen, and no building under the list's point is taken when the linked one is not on
 * the map. A record whose building others match too stays at the list's point.
 */
const placeOf = r => {
  const [lon, lat] = ownBuildings(r)?.[0] || (Number.isFinite(r.lon) ? [r.lon, r.lat] : r.link.points[0]);
  return {id: r.id, lon, lat, province: r.province, points: r.link.points, ...(r.link.shapes ? {shapes: shapesFor(r.link.shapes)} : {}), how: r.link.how, reachM: 0, rowIds: [r.id], label: r.name, color: r.res ? state.data.scale.fillOf(r.res.median) : cssVar('--data-no-data', '#D5DAD6')};
};
/**
 * The buildings to find: the open record's (one it shares with others too: said so in words), and close in those of the
 * marks on screen that stand on their own building, the nearest to the middle first.
 */
function syncPlaces() {
  if (!state.places) return;
  const map = state.map, open = openRecord(), list = [];
  if (open?.link && (ownBuildings(open) || Number.isFinite(open.lon))) list.push(placeOf(open));
  if (state.marks && state.view3d && map.getZoom() >= NEAR_ZOOM) {
    const c = map.getCenter(), bounds = map.getBounds(), shown = shownRecords();
    // A neighbour that stands between the reader and the open building steps aside (its mark and its tag stay).
    const before = new Set(inFront().flatMap(f => f.properties.place_ids));
    // Those that stepped aside stay aside while the reader looks from about the same side (else they would come and go).
    if (syncPlaces.open === open?.id && state.plan?.buildings.length && Math.abs(((map.getBearing() - syncPlaces.bearing + 540) % 360) - 180) < 12) for (const id of syncPlaces.aside) before.add(id);
    Object.assign(syncPlaces, {open: open?.id, bearing: map.getBearing(), aside: before});
    list.push(...state.marks.filter(m => m.tied && m.records[0] !== open && !before.has(m.records[0].id) && bounds.contains(m.at) && (!shown || shown.has(m.records[0])))
      .map(m => ({r: m.records[0], d: (m.at[0] - c.lng) ** 2 + (m.at[1] - c.lat) ** 2})).sort((a, b) => a.d - b.d).slice(0, NEAR_MAX).map(x => placeOf(x.r)));
  }
  const key = list.map(p => `${p.id}${p.color}`).join();
  if (key !== syncPlaces.key || syncPlaces.on !== state.places) { Object.assign(syncPlaces, {key, on: state.places}); state.places.update({places: list}); drawFloors(); syncMassing(); return; }
  drawFloors();
}
/** The coloured neighbours that stand nearer the reader and cover more than IN_FRONT of the open building on screen. */
const IN_FRONT = 0.03;
function inFront() {
  const map = state.map, points = stackPoints(state.plan);
  if (!points.length || map.getPitch() < 30) return [];
  const foot = ring => ring.reduce((sum, q) => sum + map.project([q[0], q[1]]).y, 0) / ring.length;
  const box = screenBounds(map, points), mine = Math.max(...planRings().map(foot)), area = box ? (box.maxX - box.minX) * (box.maxY - box.minY) : 0;
  if (!area) return [];
  return othersBuilt().filter(f => {
    const ring = f.geometry.coordinates[0], b = screenBounds(map, ring.flatMap(([x, y]) => [[x, y, 0], [x, y, f.properties.display_height_m]]));
    if (!b || foot(ring) <= mine) return false;
    return Math.max(0, Math.min(b.maxX, box.maxX) - Math.max(b.minX, box.minX)) * Math.max(0, Math.min(b.maxY, box.maxY) - Math.max(b.minY, box.minY)) > area * IN_FRONT;
  });
}
/** What the shell found or lost: the floors, the grey copies, the panel's line on the building, and the frame when the open building arrives. */
function onPlaces() {
  if (!state.loaded) return;
  const before = planSign(state.plan);
  drawFloors();
  syncMassing();
  syncRecordPoints();
  state.recordTags?.update(recordTagItems());
  if (planSign(state.plan) === before) return;
  if (state.panel.mode === 'record') { keepScroll(renderPanel); if (state.plan?.buildings.length && !state.userCamera) fitMap(); }
}
const planSign = plan => (plan ? `${plan.mode}:${plan.why}:${plan.buildings.map(b => `${b.point}:${b.parts.length}:${Math.round(b.heightM)}`).join()}` : '');
/** The panel made again in place: the reader's scroll and the focus on the drawing stay. */
function keepScroll(draw) { const panel = $('panel'), top = panel.scrollTop, on = document.activeElement?.id; draw(); panel.scrollTop = top; if (on === 'section-drawing') $(on)?.focus({preventScroll: true}); }

/** The open record's floors on its building (js/floor-stack.js), with the slab being read standing out. */
function drawFloors() {
  if (!state.floorStack) return;
  const open = openRecord(), found = open && state.places ? state.places.features().filter(f => f.properties.place_ids.includes(open.id)) : [];
  if (!open || !found.length) { state.plan = null; state.floorStack.update(null); return; }
  const view = floorsView(open), set = view?.status === 'ready' ? view.sets[view.set] : null;
  // Until the floors are in, nothing is said of how the buildings are told apart.
  state.plan = stackPlan({features: found, set, link: open.link, heightKnown: Boolean(state.places.stateOf(open.id)?.heightKnown), slotsOf: view?.slotsOf, sectionOf: view?.sectionOf});
  if (!set && state.plan.why === 'no_price') state.plan.why = '';
  state.floorStack.update(state.view3d ? state.plan : null, {id: `${open.id}:${state.floors.set}`, read: slabOnMap(), colourOf: state.data.scale.fillOf, inkOf: inkFor,
    neutral: cssVar('--data-no-data', '#D5DAD6'), core: cssVar('--border-emphasis', '#7D877F')});
}

/** The province frame under a point (its code, or ''). Quiet frames still answer the query. */
function provinceAt(point) {
  const layers = ['province-fill'].filter(id => state.map.getLayer(id));
  const f = layers.length ? state.map.queryRenderedFeatures(point, {layers})[0] : null;
  if (f) return String(f.id ?? f.properties?.id);
  // Above the fill's zoom: the frame under the point from the geometry.
  if (!state.provincesGeo?.features?.length) return '';
  state.locateProvince ||= provinceLocator(state.provincesGeo);
  return state.locateProvince(state.map.unproject(point).toArray());
}

/** The records of a mark that the filters show, the highest price first. */
const recordsOfMark = key => { const shown = shownRecords(); return (state.markByKey.get(key)?.records || []).filter(r => !shown || shown.has(r)); };
/** The record whose coloured building is under a screen point ('' for none; the open one's floors answer first, js/floor-stack.js). */
function buildingAt(point) {
  if (!state.map.getLayer(PLACE_LAYER)) return '';
  const f = state.map.queryRenderedFeatures(point, {layers: [PLACE_LAYER]})[0], drawn = f && state.places.features().find(x => x.properties.host_id === f.properties.host_id);
  return drawn?.properties.place_ids[0] || '';
}

/**
 * The district or subdistrict under a screen point that a press opens ('' for none): one of the areas the map draws now
 * that holds a record under the filters and is not the open one — the districts while they are filled, the subdistricts
 * of the open district below the zoom where the buildings take over.
 */
function areaAt(point) {
  const lv = state.level, zoom = state.map.getZoom(), {mode, id} = state.panel;
  if (!lv || !state.subLayers) return '';
  if (lv.kind === 'D' ? mode !== 'overview' || zoom >= DISTRICT_FILL_MAX_ZOOM : mode === 'record' || zoom >= SUBAREA_FILL_MAX_ZOOM) return '';
  const code = state.subLayers.hitTest(point);
  if (!code || code === id) return '';
  return (lv.kind === 'S' ? lv.sub?.byId.get(code)?.records : unitById(code)?.records) ? code : '';
}

/** One click handler, in priority order: a floor of the open building → a coloured building → a mark → a district or a subdistrict → a province. */
function onMapClick(e) {
  const point = e.point, floor = state.floorStack?.hitTest(point);
  if (floor) { readFloor(floor); return; }
  const built = buildingAt(point);
  if (built) { if (built !== state.panel.id) selectRecord(built); return; }
  const at = state.recordLayer?.hitTest(point), list = at ? recordsOfMark(at) : [];
  if (list.length) { selectRecord(list[0].id); return; }
  if (!state.showAreas) return;
  const code = provinceAt(point), current = $('province').value;
  if (current && code === current) { const area = areaAt(point); if (area) { if (area.length === 6) selectSub(area); else selectUnit(area); } return; }
  if (code && state.map.getZoom() < PROVINCE_FILL_MAX_ZOOM + 1.5) selectProvince(code);
}

/** Pointer feedback (one query per frame): pointer over anything clickable. */
function onMapMove(e) {
  onMapMove.point = e.point;
  if (onMapMove.frame) return;
  onMapMove.frame = requestAnimationFrame(() => {
    onMapMove.frame = 0;
    const map = state.map, p = onMapMove.point;
    if (!map || !state.loaded || !p) return;
    const floor = state.floorStack?.hitTest(p), current = $('province').value;
    let over = Boolean(floor || buildingAt(p) || state.recordLayer?.hitTest(p));
    if (!over && state.showAreas) { over = Boolean(areaAt(p)); if (!over && map.getZoom() < PROVINCE_FILL_MAX_ZOOM + 1.5) { const code = provinceAt(p); over = Boolean(code) && code !== current; } }
    map.getCanvas().style.cursor = over ? 'pointer' : '';
  });
}

function installSpatialLayers() {
  const map = state.map;
  state.loaded = true;
  // MapLibre 5.6.2 throws in its tile cover when a pitched camera zooms out through 13–14 (js/shell/maplibre-guard.js).
  guardRetainedTiles(map, maplibregl.getVersion?.());
  guardElevationFreeze(map, maplibregl.getVersion?.());
  const palette = basemapPalette(theme());
  state.provinceLayers = state.provincesGeo?.features?.length ? installProvinceLayers(map, state.provincesGeo) : null;
  // Districts and subdistricts over the province frames, under the roads and the names (js/shell/subareas.js). The page keeps
  // its one click handler (the shell's hitTest) and its own chips, which carry the price, its colour and the n.
  try { state.subLayers = installSubareaLayers(map, {beforeId: firstLineLayerId(map), lang: LANG}); state.areaCues = installAreaCues(map); }
  catch (e) { state.subLayers = null; state.areaCues = null; console.warn('Districts and subdistricts unavailable', e); }
  state.massing = installMassing(map, {
    beforeId: MASSING_BEFORE,
    colors: {quiet: palette.massingQuiet, focus: palette.massingFocus, ground: palette.ground, venue: cssVar('--map-active-layer') || undefined},
    tileUrl: tile => (state.tileTemplate ? state.tileTemplate.replace('{z}', tile.z).replace('{x}', tile.x).replace('{y}', tile.y) : ''),
    budget: state.budget.level === 'full' ? null : state.budget,
    onResult: result => { $('map-status').dataset.massing = `${result.features || 0}`; },
  });
  // The buildings of the condominiums, then the floors of the open one over them; the marks above every building. Both stand
  // BEFORE the grey context in the drawing order: a see-through building writes its depth, so whatever is drawn after it and
  // stands behind it is lost. Drawn first, the open building shows through every building that stands in front of it.
  try {
    state.places = installPlaceBuildings(map, {fetchJSON, beforeId: CITY_LAYER, scene: LOOK, locateSites: false, reachM: 0,
      colors: () => ({fill: cssVar('--data-no-data', '#D5DAD6'), near: cssVar('--map-selected-stroke', '#176B82')}), onChange: onPlaces, onError: e => console.warn('Building', e)});
    // Every building here comes from the data's own list, so the shell's sign for “listed” on the ground would tell nothing apart.
    if (map.getLayer(PLACE_GROUND_LAYER)) map.setLayoutProperty(PLACE_GROUND_LAYER, 'visibility', 'none');
    state.floorStack = installFloorStack(map, {beforeId: CITY_LAYER});
  } catch (e) { state.places = null; state.floorStack = null; console.warn('Buildings unavailable', e); }
  try { state.recordLayer = installRecordPoints(map); }
  catch (e) { state.recordLayer = null; console.warn('Record marks unavailable', e); }
  updateSpatialLayers();
  if (!state.initialCameraDone) {
    state.initialCameraDone = true;
    const resume = state.resumeView; state.resumeView = null;
    if (resume) state.map.jumpTo(resume);
    else fitMap({instant: true});
    state.lastPreset = cameraPreset();
  }
  scheduleLabelView();
}

/**
 * The attribution (OpenStreetMap / OpenMapTiles) must stay readable: its live height becomes --attrib-height, which
 * keeps the phone dock above it while it is open.
 */
function trackAttribution(map) {
  const panel = map.getContainer().closest('.map-panel');
  const el = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  if (!panel || !el) return null;
  const set = () => {
    panel.style.setProperty('--attrib-height', `${Math.ceil(el.getBoundingClientRect().height) + 10}px`);
    panel.classList.toggle('is-attrib-compact', el.classList.contains('maplibregl-compact') && !el.classList.contains('maplibregl-compact-show'));
  };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
  observer?.observe(el);
  if (typeof MutationObserver === 'function') new MutationObserver(set).observe(el, {attributes: true, attributeFilter: ['class']});
  set();
  return observer;
}

/** Ramp tick labels on the ramp's actual width: a label that would touch the one before it steps aside. */
function spaceTicks(root) {
  for (const ramp of root?.querySelectorAll('.ramp-ticks') || []) {
    const ticks = [...ramp.querySelectorAll('.ramp-tick')];
    ticks.forEach(x => x.classList.remove('is-crowded'));
    if (ticks.length < 3 || !ramp.offsetWidth) continue;
    const shown = [ticks[0]];
    for (const x of ticks.slice(1)) {
      const last = x === ticks.at(-1);
      while (shown.length > 1 && shown.at(-1).getBoundingClientRect().right + 4 > x.getBoundingClientRect().left) {
        if (!last) break;
        shown.pop().classList.add('is-crowded');
      }
      if (shown.at(-1).getBoundingClientRect().right + 4 > x.getBoundingClientRect().left && !last) { x.classList.add('is-crowded'); continue; }
      shown.push(x);
    }
  }
}

/** The legend's height changes with the ramp (--legend-height); its ticks are spaced again on resize. */
function trackLegend() {
  const panel = document.querySelector('.map-panel'), el = $('map-legend');
  if (!panel || !el) return null;
  const set = () => { panel.style.setProperty('--legend-height', `${Math.ceil(el.offsetParent ? el.getBoundingClientRect().height : 0)}px`); spaceTicks(el); };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
  observer?.observe(el);
  set();
  return observer;
}

/** Labels for the map's own controls, in the page's language. */
const MAP_LOCALE = {
  'Map.Title': t('แผนที่รายการอาคารชุดในบัญชีราคาประเมิน', 'Map of condominium records in the appraisal list'), 'NavigationControl.ZoomIn': t('ซูมเข้า', 'Zoom in'), 'NavigationControl.ZoomOut': t('ซูมออก', 'Zoom out'),
  'NavigationControl.ResetBearing': t('หมุนกลับทิศเหนือ (ลากเพื่อหมุนหรือเอียง)', 'Reset to north (drag to rotate or tilt)'), 'Popup.Close': t('ปิด', 'Close'),
  'AttributionControl.ToggleAttribution': t('แสดงหรือซ่อนที่มาของแผนที่', 'Show or hide the map sources'),
};

function initMap() {
  if (!window.maplibregl) throw new Error('Map library is unavailable');
  try {
    state.mapTheme = theme();
    state.budget = mapBudget();
    state.map = new maplibregl.Map({container: 'map', pixelRatio: budgetPixelRatio(state.budget), maxTileCacheZoomLevels: state.budget.cacheZoomLevels, center: BANGKOK.center, zoom: 5.4, pitch: 0, maxPitch: 85, attributionControl: {compact: true}, locale: MAP_LOCALE, style: buildMapStyle(state.mapTheme)});
    state.map.addControl(new maplibregl.NavigationControl({showCompass: true, visualizePitch: true}), 'top-right');
    state.attribObserver = trackAttribution(state.map);
    state.legendObserver ||= trackLegend();
    document.fonts?.ready?.then(() => spaceTicks($('map-legend')));
    // The chips of districts (to zoom 13.5) and subdistricts first: the province chips keep clear of them (js/map-layers.js `avoid`).
    state.districtLabels = installAreaLabels(state.map, $('map'), {className: 'neighborhood-label', hostId: 'district-labels', hostLabel: t('เขต อำเภอ แขวง และตำบลบนแผนที่', 'Districts and subdistricts on the map'), minZoom: 6, maxZoom: 16.5, verb: t('กดเพื่อดูพื้นที่นี้', 'select to view this area'), onSelect: id => (String(id).length === 6 ? selectSub(id) : selectUnit(id)), reservedBottom: labelBottomSpace, maxLabels: 40, detailZoomClass: false});
    state.provinceLabels = installAreaLabels(state.map, $('map'), {className: 'province-label', hostId: 'province-labels', hostLabel: t('จังหวัดบนแผนที่', 'Provinces on the map'), minZoom: PROVINCE_VIEW_MIN_ZOOM, maxZoom: PROVINCE_LABEL_MAX_ZOOM, verb: t('กดเพื่อดูจังหวัด', 'select to view the province'), onSelect: code => selectProvince(code), reservedBottom: labelBottomSpace, maxLabels: 77, avoid: '#district-labels .area-label:not([hidden])'});
    state.recordTags = installAreaLabels(state.map, $('map'), {className: 'record-tag', hostId: 'record-tags', hostLabel: t('ราคาของคอนโดบนแผนที่', 'Prices of the condominiums on the map'), minZoom: TAG_ZOOM, verb: t('กดเพื่อดูราคาทีละชั้น', 'select to read the price floor by floor'), onSelect: key => { const r = recordsOfMark(key)[0]; if (r) selectRecord(r.id); }, project: at => projectPoint(state.map, at), reservedBottom: labelBottomSpace, maxLabels: TAG_MAX, detailZoomClass: false, offset: [0, -20], tries: [[0, 0], [0, 40]], avoid: '#district-labels .area-label:not([hidden])', clear: openBuildingBoxes});
    if (LANG === 'en') for (const id of ['district-labels', 'province-labels', 'record-tags']) $(id)?.setAttribute('data-i18n-skip', '');
    state.map.on('zoomend', () => { if (state.loaded) renderLegend(); });
    // The fills of the level on view end at a zoom of their own (fillsOn): the layers and the legend follow the moment it is crossed.
    state.map.on('zoom', () => { if (state.loaded && fillsOn() !== syncAreaLayers.filled) { syncAreaLayers(); renderLegend(); } });
    state.map.on('moveend', scheduleLabelView);
    // The count of reference points on screen is read once the map has drawn them.
    state.map.on('idle', () => { if (state.loaded) renderMapStatus(); });
    state.map.on('moveend', followCamera);
    state.map.on('style.load', installSpatialLayers);
    state.map.on('click', onMapClick);
    state.map.on('mousemove', onMapMove);
    state.map.on('movestart', e => { if (e.originalEvent) state.userCamera = true; });
    state.map.on('movestart', () => clearTimeout(state.tiltTimer));
    state.map.on('pitchstart', e => { if (e.originalEvent) state.readerPitch = true; });
    state.map.on('moveend', tiltWhenNear);
    for (const type of ['wheel', 'touchend', 'pointerup', 'dblclick']) state.map.getCanvasContainer().addEventListener(type, () => { state.readerMovedAt = Date.now(); }, {passive: true});
    state.map.on('error', e => { watchBasemap.error(e); console.warn('Map resource', e.error?.message || e); });
    state.map.on('sourcedata', watchBasemap.data);
    state.contextWatch = watchContext(state.map, () => restartMap('context-lost'));
    $('map').dataset.budget = state.budget.level;
    fetch(TILEJSON_URL).then(r => r.json()).then(j => { state.tileTemplate = j.tiles?.[0] || ''; if (state.loaded) updateSpatialLayers(); }).catch(e => { partial('basemap'); console.warn('TileJSON', e); });
  } catch (e) {
    dropMap();
    throw e;
  }
}

/** Take the map down (a failed start, a lost context): observers, labels, layers, then the map itself. */
function dropMap() {
  state.loaded = false; state.initialCameraDone = false;
  for (const cleanup of [() => state.contextWatch?.(), () => state.attribObserver?.disconnect(), () => state.provinceLabels?.dispose(), () => state.districtLabels?.dispose(), () => state.recordTags?.dispose(), disposeSpatial, () => state.map?.remove()]) { try { cleanup(); } catch (err) { console.warn('Map cleanup', err); } }
  state.map = null; state.provinceLabels = null; state.districtLabels = null; state.recordTags = null; state.contextWatch = null; state.attribObserver = null;
  watchBasemap.reset();
}

/** The basemap's own tiles: when they fail and none has arrived, the page says so (`basemap` in PARTIAL). */
const watchBasemap = {
  errors: 0, loaded: false, told: false,
  reset() { this.errors = 0; this.loaded = false; },
  error: e => {
    const w = watchBasemap;
    if (w.loaded || e?.sourceId !== 'openmaptiles') return;
    if (++w.errors >= 3 && !w.told) { w.told = true; partial('basemap'); trouble('basemap-tiles'); }
  },
  data: e => {
    const w = watchBasemap;
    if (w.loaded || e?.sourceId !== 'openmaptiles' || !e.tile || e.tile.state !== 'loaded') return;
    w.loaded = true;
    if (w.told) { w.told = false; window.dispatchEvent(new CustomEvent('citymeter:partial', {detail: {id: 'basemap', resolved: true}})); }
  },
};
/** Tell the launch script the map was in trouble (it keeps the last few for a report and turns the tab lean). */
function trouble(kind, note = '') { window.dispatchEvent(new CustomEvent('citymeter:map-trouble', {detail: {kind, note}})); }

/** A new map in place of one that lost its context; twice at most, then the map's own failure card. */
function restartMap(reason) {
  if (!state.map) return;
  const view = {center: state.map.getCenter(), zoom: state.map.getZoom(), pitch: state.map.getPitch(), bearing: state.map.getBearing()};
  state.mapRestarts = (state.mapRestarts || 0) + 1;
  trouble(reason, `restart ${state.mapRestarts}`);
  dropMap();
  if (state.mapRestarts > 2) {
    const el = $('map-failure');
    el.hidden = false;
    el.innerHTML = `<p>${t('แผนที่หยุดแสดงผล ข้อมูล ตาราง และกราฟยังใช้งานได้', 'The map stopped drawing. The data, the table and the charts still work.')}</p><button type="button" class="btn">${t('เปิดแผนที่อีกครั้ง', 'Start the map again')}</button>`;
    el.querySelector('button').onclick = event => { event.target.disabled = true; state.mapRestarts = 0; startMap(); };
    return;
  }
  state.resumeView = view;
  startMap();
}

async function startMap() {
  const el = $('map-failure');
  try { await loadMapLibrary(); el.hidden = true; initMap(); }
  catch (e) {
    el.hidden = false;
    el.innerHTML = `<p>${t('โหลดแผนที่ไม่สำเร็จ ข้อมูล ตาราง และกราฟยังใช้งานได้', 'The map did not load; the data, table and charts still work')}</p><p class="hint">${esc(mapTrouble(e))}</p><button type="button" class="btn">${t('ลองโหลดแผนที่ใหม่', 'Reload the map')}</button>`;
    el.querySelector('button').onclick = event => { event.target.disabled = true; startMap(); };
    console.warn(e);
  }
}

/**
 * A phone's plan view turns 3D where the buildings are: once the map has rested after the reader's own move at the
 * zoom where the focus buildings are drawn, a flat camera takes the 3D preset, as the 3D button does; a pitch set by
 * hand stands.
 */
const TILT_ZOOM = 14, FLAT_PITCH = 20;
function tiltWhenNear(e) {
  clearTimeout(state.tiltTimer);
  if (e?.originalEvent) state.readerMovedAt = Date.now();
  if (state.readerPitch || Date.now() - (state.readerMovedAt || 0) > 2500) return;
  state.tiltTimer = setTimeout(() => {
    const map = state.map;
    if (!map || state.readerPitch || !state.view3d || !mobilePortrait() || map.isMoving()) return;
    if (map.getZoom() < (state.budget?.focusZoom || TILT_ZOOM)) return;
    if (map.getPitch() >= FLAT_PITCH) return;
    applyPreset(map, 'model', {animate: animate(), duration: 600});
    state.lastPreset = cameraPreset();
  }, 220);
}

function toggle3d() {
  state.view3d = !state.view3d;
  state.readerPitch = false;
  $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
  renderLegend();
  updateSpatialLayers();
  if (state.map) {
    const point = openPoint();
    if (point) fitMap();
    else applyPreset(state.map, state.map.getZoom() >= 12 && state.view3d ? 'model' : state.view3d && state.map.getZoom() >= 10 ? 'city' : 'plan', {animate: animate()});
    state.lastPreset = cameraPreset();
  }
  saveURL();
}

/* ---------- mobile sheet ---------- */
/** How tall the phone sheet stands: 'peek' for an item, 'half' for the overview, 'full' when the reader opens it. */
const restSheet = () => (state.panel.mode === 'overview' ? 'half' : 'peek');
function setSheet(next) {
  const panel = $('panel'), grip = $('sheet-grip');
  if (!grip || panel.dataset.sheet === next) return;
  const full = next === 'full', words = full ? t('ย่อแผ่นข้อมูล', 'Make the sheet shorter') : t('ขยายแผ่นข้อมูล', 'Open the sheet');
  panel.dataset.sheet = next;
  grip.setAttribute('aria-expanded', String(full));
  grip.title = words;
  const label = grip.querySelector('.sr-only');
  if (label) label.textContent = words;
  if (!full) panel.scrollTop = 0;
}
const toggleSheet = () => setSheet($('panel').dataset.sheet === 'full' ? restSheet() : 'full');
/** A swipe on the sheet's bar: up opens the sheet whole, down brings it back to its resting height, down again closes it. */
function installSheetSwipe() {
  const bar = $('sheet-bar'), grip = $('sheet-grip');
  if (!bar || !grip) return;
  let startY = null, pointer = null, swipedAt = 0;
  bar.addEventListener('pointerdown', e => { if (!e.target.closest('#sheet-back, #close-mobile-panel')) { startY = e.clientY; pointer = e.pointerId; } });
  const end = e => {
    if (startY === null || e.pointerId !== pointer) return;
    const dy = e.clientY - startY;
    startY = null;
    if (Math.abs(dy) < 28) return;
    swipedAt = Date.now();
    if (dy < 0) setSheet('full');
    else if ($('panel').dataset.sheet === 'full') setSheet(restSheet());
    else closeMobilePanel();
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', () => { startY = null; });
  grip.addEventListener('click', () => { if (Date.now() - swipedAt > 350) toggleSheet(); });
}
function openMobilePanel() {
  if (!mobilePortrait()) return;
  $('panel').classList.add('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'true');
  $('map-aha').hidden = true;
}
function closeMobilePanel() {
  $('panel').classList.remove('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'false');
  if (mobilePortrait()) {
    $('mobile-panel').focus({preventScroll: true});
    if (state.panel.mode === 'overview') renderPanel();
    updateSpatialLayers();
  }
}

/* ---------- data loading ---------- */
function validFeatureCollection(value) {
  if (value?.type !== 'FeatureCollection' || !Array.isArray(value.features)) return false;
  const position = p => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const ring = r => Array.isArray(r) && r.length >= 4 && r.every(position);
  const polygon = p => Array.isArray(p) && p.length > 0 && p.every(ring);
  return value.features.every(f => {
    const g = f?.geometry, id = f?.id ?? f?.properties?.id;
    return f?.type === 'Feature' && (typeof id === 'string' || typeof id === 'number') && (g?.type === 'Polygon' ? polygon(g.coordinates) : g?.type === 'MultiPolygon' && g.coordinates.every(polygon));
  });
}

// citymeter-shell 0.7.1: right after a release a large file can take tens of seconds to arrive, so each data file may
// take at least 90 s before the page gives up on it; the launch card then reloads the page once.
const DATA_WAIT_MS = 90000;
async function fetchJSON(resource, {timeout = 20000} = {}) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), Math.max(timeout, DATA_WAIT_MS));
  try {
    const r = await fetch(resource, {signal: controller.signal, cache: 'no-cache'});
    if (!r.ok) { const e = new Error(t('โหลดข้อมูลไม่สำเร็จ', 'The data did not load')); e.status = r.status; throw e; }
    return await r.json();
  } catch (e) { e.resource = resource; e.phase = 'data'; throw e; }
  finally { clearTimeout(timer); }
}

/** Replace a select's options: the first says what an empty choice means, the others carry their counts. */
function setOptions(id, first, items) {
  const s = $(id), keepValue = s.value;
  s.replaceChildren();
  for (const [value, label] of [['', first], ...items]) { const o = document.createElement('option'); o.value = value; o.textContent = label; s.append(o); }
  s.value = [...s.options].some(o => o.value === keepValue) ? keepValue : '';
}

/** Option labels carry their counts (counted once at start): records per status, per use group and per province. */
function refreshOptionCounts() {
  const c = state.data.country, meta = state.data.meta;
  const byStatus = {counted: c.m[0].reduce((a, b) => a + b, 0), area_conflict: c.m[1].reduce((a, b) => a + b, 0), no_area: c.m[2].reduce((a, b) => a + b, 0)};
  byStatus.waiting = byStatus.area_conflict + byStatus.no_area;
  const labels = statusLabels(meta, LANG);
  setOptions('status', t(`ทุกสถานะ (${num(c.records, LANG)})`, `Every status (${num(c.records, LANG)})`),
    STATUS_FILTERS.filter(Boolean).map(s => [s, `${labels[s]} (${num(byStatus[s], LANG)})`]));
  const groupTotals = tableGroups(c.m);
  setOptions('type', t('ทุกการใช้', 'Every use'), groups().map((g, i) => [g.id, `${LANG === 'en' ? g.en : g.th} (${num(groupTotals[i], LANG)})`]));
  const provinces = new Map();
  for (const u of state.data.units) provinces.set(u.province, (provinces.get(u.province) || 0) + u.records);
  const sorted = [...provinceList()].sort((a, b) => (LANG === 'en' ? a.en.localeCompare(b.en, 'en') : COLLATOR.compare(a.th, b.th)));
  setOptions('province', t('ทุกจังหวัด', 'Every province'), sorted.map(p => [p.code, `${LANG === 'en' ? p.en : p.th} (${num(provinces.get(p.code) || 0, LANG)})`]));
}

function restoreFromURL() {
  const p = nav.read();
  for (const f of FIELDS) if (p.has(f)) { const v = f === 'province' ? provinceCodeFrom(p.get(f)) : p.get(f); if (f === 'search' || [...($(f).options || [])].some(o => o.value === v)) $(f).value = v; }
  if (VIEWS.includes(p.get('view'))) state.view = p.get('view');
  state.metric = METRICS[p.get('metric')] ? p.get('metric') : DEFAULT_METRIC;
  state.t = p.get('t') && parseTime(p.get('t')) ? p.get('t') : '';
  if (p.get('areas') === 'all') state.autoFocus = false;
  state.view3d = p.get('view3d') !== '0';
  const hasProvince = code => Boolean(code) && [...$('province').options].some(o => o.value === code);
  const districtCode = p.get('district') || '', district = districtCode && unitById(districtCode);
  if (district) { state.panel = {mode: 'unit', id: district.id}; $('province').value = district.province; }
  // A district the page does not know opens its province: the code names it (js/shell/subareas.js#provinceOfCode).
  else if (hasProvince(provinceOfCode(districtCode))) $('province').value = provinceOfCode(districtCode);
  // A subdistrict is known once the outlines of its province are read: the panel waits for them (settleArea).
  const sub = /^\d{6}$/.test(p.get('sub') || '') ? p.get('sub') : '';
  if (hasProvince(provinceOfCode(sub))) { state.panel = {mode: 'sub', id: sub}; $('province').value = provinceOfCode(sub); }
  // A record is known once data/records.json is in: the panel waits for it (js/app.js#onFileLoaded).
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.get('record') || '')) state.panel = {mode: 'record', id: p.get('record')};
}

/** Browser back / forward (citymeter-shell): show the level the restored address names. */
function restoreFromHistory() {
  for (const f of FIELDS) $(f).value = '';
  Object.assign(state, {view: 'provinces', metric: DEFAULT_METRIC, autoFocus: true, panel: overviewPanel(), history: [], t: ''});
  restoreFromURL();
  $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
  update({fit: true});
  ensureFor(state.panel.mode);
}

function wireEvents() {
  let timer;
  for (const f of FIELDS) $(f).addEventListener(f === 'search' ? 'input' : 'change', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.history = [];
      // A status or a use group chosen on an open district or subdistrict stays on it.
      if (!(['unit', 'sub'].includes(state.panel.mode) && (f === 'status' || f === 'type'))) state.panel = overviewPanel();
      update({fit: state.panel.mode === 'overview'});
    }, f === 'search' ? 450 : 0);
  });
  $('filters').addEventListener('reset', () => setTimeout(resetToOverview, 0));
  $('panel-view').addEventListener('click', onPanelAction);
  wireSection($('panel-view'));
  $('filter-chips').addEventListener('click', onPanelAction);
  $('map-aha').addEventListener('click', onPanelAction);
  $('crumbs').addEventListener('click', onPanelAction);

  const tabs = [...document.querySelectorAll('[data-view]')];
  tabs.forEach((b, i) => {
    b.onclick = () => { state.view = b.dataset.view; drawChart(); saveURL(); };
    b.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[j].focus(); tabs[j].click();
    });
  });

  $('fit-map').onclick = () => { if (state.map) { state.userCamera = false; fitMap(); } };
  // ทั้งประเทศ = the whole country, every province alike: no province filter, no focus (?areas=all).
  $('country-map').onclick = () => {
    $('province').value = '';
    state.autoFocus = false;
    state.panel = overviewPanel(); state.history = [];
    update({fit: true});
    announce(t('ทั้งประเทศ · ทุกจังหวัด', 'The whole country · every province'));
  };
  $('toggle-3d').onclick = toggle3d;
  $('toggle-neighborhoods').onclick = () => { state.showAreas = !state.showAreas; $('toggle-neighborhoods').setAttribute('aria-pressed', String(state.showAreas)); updateSpatialLayers(); };
  $('mobile-panel').onclick = () => { $('panel').classList.contains('is-open') ? closeMobilePanel() : openMobilePanel(); };
  $('close-mobile-panel').onclick = closeMobilePanel;
  $('sheet-back').onclick = goBack;
  installSheetSwipe();
  document.querySelector('.skip').onclick = () => { openMobilePanel(); $('dataset-title').focus(); };
  $('toggle-insights').onclick = () => openInsights($('insight-content').hidden);
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncBottomPanel).observe($('insights')); else window.addEventListener('resize', syncBottomPanel);
  $('open-table').onclick = () => { openTable(); $('toggle-table').focus(); };
  $('toggle-table').onclick = () => { $('results').hidden = true; $('open-table').focus(); };
  $('prev-page').onclick = () => { state.page--; renderTable(); };
  $('next-page').onclick = () => { state.page++; renderTable(); };
  $('theme').onchange = applyTheme;
  const colorMedia = matchMedia('(prefers-color-scheme: dark)');
  const onColorChange = () => { if ($('theme').value === 'auto') applyTheme(); };
  if (colorMedia.addEventListener) colorMedia.addEventListener('change', onColorChange); else colorMedia.addListener(onColorChange);
  matchMedia('(max-width: 760px) and (orientation: portrait)').addEventListener?.('change', () => { if (!mobilePortrait()) $('panel').classList.remove('is-open'); renderPanel(); });
}

/**
 * A part of the data that did not load is said on the page (citymeter-shell, js/shell/launch.js `citymeter:partial`):
 * what is missing and what that does to the result on screen, with a reload that keeps the address. The words live
 * here, by file: [Thai name, Thai effect, English name, English effect].
 */
const PARTIAL = {
  'data/provinces.geojson': ['กรอบจังหวัด', 'แผนที่ไม่แสดงสีและขอบจังหวัด ตัวเลขในแผงยังครบ', 'Province outlines', 'The map shows no province colours or outlines; the panel figures are complete'],
  'data/records.json': ['รายการรายระเบียน', 'ไม่แสดงตาราง รายการรายระเบียน ราคาประเมินรายรายการ และการค้นหารายการ ตัวเลขรายจังหวัดและอำเภอยังครบ', 'The single records', 'The table, the single records with their appraisal prices and the record search are not shown; the province and district figures are complete'],
  'data/record-points.json': ['ตำแหน่งของคอนโด', 'แผนที่ไม่แสดงหมุดและอาคารของคอนโด ตัวเลขและรายการในแผงยังครบ', 'The places of the condominiums', 'The map shows no mark or building of a condominium; the figures and the records in the panel are complete'],
  'floors': ['ราคาทีละชั้น', 'ไม่แสดงภาพตัดขวางและชั้นบนอาคาร ช่วงราคาของรายการยังครบ', 'Prices floor by floor', 'The section drawing and the floors on the building are not shown; the price range of the record is complete'],
  'basemap': ['แผนที่ฐาน', 'ถนน แหล่งน้ำ และอาคารพื้นหลังอาจไม่แสดง ข้อมูลในแผงและตารางยังใช้ได้', 'Basemap', 'Roads, water and background buildings may be missing; the panel and the table still work'],
  'trend': ['บริบทพื้นที่ตามเวลา', 'ไม่แสดงอาคารชุดจดทะเบียนรายปีหรือคนรายเดือนของพื้นที่ รายการในแผงยังครบ', 'The area’s context over time', 'Condominiums registered by year or people by month are not shown for the area; the records in the panel are complete'],
  'subareas': ['ขอบเขตเขต อำเภอ แขวง และตำบล', 'ไม่ระบายสีรายเขตหรืออำเภอ และไม่เปิดระดับแขวงหรือตำบล ตัวเลขรายเขตและรายการในแผงยังครบ', 'District and subdistrict outlines', 'Districts are not coloured and the subdistrict level does not open; the district figures and the records in the panel are complete'],
};
function partial(key) {
  const words = PARTIAL[key];
  if (!words || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('citymeter:partial', {detail: {id: key, label: words[0], effect: words[1], labelEn: words[2], effectEn: words[3]}}));
}

/** On an English page the containers of built text are left alone by the shell's translator (js/words.js). */
function markBuiltText() {
  if (LANG !== 'en') return;
  for (const id of BUILT_TEXT) $(id)?.setAttribute('data-i18n-skip', '');
}

async function init() {
  try {
    markBuiltText();
    const [dataJSON, indexJSON, provincesJSON] = await Promise.all([
      fetchJSON('data/condos.json', {timeout: 30000}),
      fetchJSON('data/area-index.json', {timeout: 30000}),
      fetchJSON('data/provinces.geojson', {timeout: 30000}).catch(e => { partial('data/provinces.geojson'); console.warn('Province frames unavailable', e); return null; }),
    ]);
    if (!Array.isArray(indexJSON?.provinces) || !indexJSON.provinces.length) {
      const e = new Error('Invalid area index'); e.resource = 'data/area-index.json'; e.phase = 'data-schema'; throw e;
    }
    setProvinces(indexJSON.provinces);
    state.index = buildAreaIndex(indexJSON);
    state.provincesGeo = validFeatureCollection(provincesJSON) ? provincesJSON : {type: 'FeatureCollection', features: []};
    state.data = decodeDataset(dataJSON, state.index);
    state.unitById = new Map(state.data.units.map(u => [u.id, u]));
    registerDataNames({index: state.index});
    // Districts and subdistricts of a province are read when it is chosen, from CityMETER · Administrative Area (js/shell/subareas.js).
    state.subareas = createSubareaStore({fetchJSON, onLoad: onOutlines, onError: onOutlinesFailed});

    refreshOptionCounts();
    restoreFromURL();
    $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
    try { $('theme').value = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
    applyTheme();
    wireEvents();
    // A name typed opens what it names (js/shell/finder.js; the names of this page: js/find.js).
    state.finder = installFinder({register: FIND, context: async () => { await ensureRecords(); return {data: state.data, records: state.records, index: state.index}; }});
    // A neighbourhood of this kind lies over the view: every place it counts is on the map, whatever the page put in focus by itself.
    watchZone(() => { update(); });
    $('toggle-insights').textContent = t('เปิดกราฟ', 'Open charts');
    update();
    ensureFor(state.panel.mode);
    // The records (then their reference points) follow the first paint: they are not needed to read the provinces.
    setTimeout(() => ensurePoints(), 1500);
    if (state.panel.mode !== 'overview') openMobilePanel();
    window.dispatchEvent(new CustomEvent('citymeter:ready'));
    startMap();
  } catch (e) {
    window.dispatchEvent(new CustomEvent('citymeter:load-error', {detail: {message: t('โหลดข้อมูลอาคารชุดไม่สำเร็จ กรุณาลองอีกครั้ง', 'The condominium data did not load. Please try again.'), resource: e.resource, status: e.status, phase: e.phase || 'startup', diagnostic: e.message}}));
    console.error(e);
  }
}

// Developer hook for live tuning in a browser console (not an API; may change without notice).
window.__citymeter = {state, get map() { return state.map; }, update, fitMap, updateSpatialLayers, applyPreset: (name, opts) => state.map && applyPreset(state.map, name, opts), fitPitched: (b, opts) => state.map && fitPitched(state.map, b, opts), cameraPadding, selectUnit, selectSub, selectRecord, selectProvince, setFilter, buildMapStyle, ensureRecords, ensurePoints, openTable, openInsights};

init();
