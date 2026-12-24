/**
 * CityMETER · Condominium — application orchestration (the CityMETER family code base, through CityMETER · Housing
 * Estate 0.4.2, montri-th/housingestate @f7e08eb).
 *
 * One grain (DATA_METHOD.md §1): the appraisal record — one record id of a condominium in the Treasury Department's
 * appraisal price list, as CityMETER's condominium dataset holds it. The measure is the records under the filters, read
 * by the province and the district the page shows each in. The district rows of data/condos.json are their totals; the
 * records themselves load after the first paint (data/records.json) for the record view, a district's list, the table
 * and the search, and their reference points after them (data/record-points.json).
 * At the owner's request every record is shown: the default view holds all of them, each with its status in words, and
 * every total says both numbers — the records and how many pass the research register's count rule. The สถานะ filter
 * narrows the page to one status.
 * Scopes, named the same way everywhere:
 *   unitNational — district rows after the status and use-group filters, before the province filter: the province
 *                  frames, the national Aha and every national rank.
 *   unitScope    — the same narrowed by the จังหวัด filter (when set): the panel, the chart, the table.
 * The search is a finder: it narrows the records of the table and lists what it found above the overview, never the
 * measure.
 *
 * Focus: Thailand opens on the Aha's provinces (up to three with the most records, js/area-insight.js) under the focus
 * stroke, framed; “ดูทุกจังหวัดเท่ากัน” (?areas=all) drops the stroke. A province is filled under its selection stroke,
 * the others go quiet, and its districts carry the measure as chips. From zoom 9.5 the records' reference points show
 * as rings without a centre dot — the cue of a position that is not verified (js/record-points.js); 3D where buildings
 * are: the basemap's buildings as quiet context, in detail round the open record's reference point or the camera.
 *
 * Map clicks, in order: a reference point → a province. Panel modes: overview | unit (district) | record (with a back
 * stack). URL state (own names, inside): filters, areas, view, record, district, view3d — written in the shared grammar
 * d · at · e · f.* · focus · view · v3d by citymeter-shell (js/shell/url.js), with a browser history entry per level.
 */
import {registerDataNames, keepRecordName} from './lang.js';
import {provinces as provinceList, provinceByCode, provinceCodeFrom, setProvinces, decodeDataset, decodeRecords, filterUnits, filterRecords, unitWords,
  recordOrder, isDrawn, tableGroups, STATUS_FILTERS} from './model.js';
import {buildAreaIndex} from './areas.js';
import {summarizeInsight} from './area-insight.js';
import {renderInsightChart} from './charts.js';
import {loadMapLibrary} from './shell/vendors.js';
import {installAreaLabels, PROVINCE_VIEW_MIN_ZOOM} from './map-layers.js';
import {installProvinceLayers, buildProvinceModel, provinceLocator, PROVINCE_FILL_MAX_ZOOM, PROVINCE_LABEL_MAX_ZOOM} from './provinces.js';
import {buildOverview, buildDistrictProfile, buildRecordProfile, buildSearch} from './profile-model.js';
import {renderOverview, renderDistrict, renderRecord, renderFilterChips, statusLabels, statusChip, provinceName, bothNumbers} from './panel.js';
import {esc, num, pct, pick, dateText, keep, recordsText, recordsWord, districtText, districtWord} from './words.js';
import {buildMapStyle, basemapPalette, TILEJSON_URL, MASSING_BEFORE} from './shell/map-style.js';
import {installMassing, FOCUS_MIN_ZOOM} from './massing.js';
import {squareAround, cameraSquare, SITE_CONTEXT_MIN_M} from './regions.js';
import {presetFor, applyPreset, fitPitched, framePoint} from './shell/camera.js';
import {guardRetainedTiles, guardElevationFreeze, mapBudget, budgetPixelRatio, watchContext} from './shell/maplibre-guard.js';
import {buildBreadcrumb, renderBreadcrumb, breadcrumbText, DATASET} from './breadcrumb.js';
import {rampLegendHTML, buildMetricRamp, classify} from './scales.js';
import {cueMarkup, seriesOf} from './cues.js';
import {createCodec, createNavigator, parseTime} from './shell/url.js';
import {LANG} from './shell/i18n.js';
import {REGISTRATIONS_FILE, REGISTRATIONS_ID, POPULATION_ID, trendAt, provinceAt as trendProvince, populationFile, populationDoc, registrationsBlock, populationBlock, trendSources, validTrend, registrationsAllZero} from './trend-view.js';
import {pageTitle} from './shell/title.js';
import {decodeRecordPoints, installRecordPoints, pointCollection, recordsAtPoint, RECORD_MIN_ZOOM} from './record-points.js';

const $ = id => document.getElementById(id);
const t = pick(LANG);
const FIELDS = ['search', 'status', 'type', 'province'];
const BANGKOK = {center: [100.56, 13.735], zoom: 11.5};
/** Release tag of this module (index.html import map) — also versions the data files fetched later. */
const RELEASE = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();
const THEME_KEY = 'citymeter-condominium-theme';
const COLLATOR = new Intl.Collator('th');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobilePortrait = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;
/** Optional files, loaded after the first paint or when a view needs them. */
const LAZY = Object.freeze({records: 'data/records.json', points: 'data/record-points.json'});
/** Containers whose text the page builds in its own language (js/words.js): the shell's translator leaves them. */
const BUILT_TEXT = ['panel-view', 'map-aha', 'filter-chips', 'legend-areas', 'chart', 'chart-scope', 'result-rows', 'page-label', 'results-title', 'map-status', 'announcement'];

const state = {
  data: null, index: null, provincesGeo: null,
  // Optional files (LAZY): the decoded file, its promise while loading, and whether it failed.
  // points: the reference point of the records that have a drawn one (data/record-points.json, read once the records are in).
  records: null, points: null, loading: {}, failed: {},
  unitNational: [], unitScope: [], recordScope: null, insight: null, scopeKey: '',
  view: 'provinces', page: 0,
  autoFocus: true, focusIds: [],
  panel: {mode: 'overview', id: ''}, history: [],
  map: null, loaded: false, mapTheme: '', initialCameraDone: false, tileTemplate: '',
  view3d: true, showAreas: true,
  massing: null, provinceLayers: null, provinceLabels: null, districtLabels: null, provinceModel: null, recordLayer: null,
  unitById: new Map(), locateProvince: null, lastPreset: '', userCamera: false,
  // The area's context over time: Administrative Area's files, loaded the first time a view shows them; the range chip
  // the reader chose for each reading; `t`, the address's period.
  trend: {docs: new Map(), loading: new Set(), failed: new Set()}, trendChips: {}, t: '',
};

/* ---------- address (citymeter-shell, js/shell/url.js) ---------- */
// The page keeps its own parameter names inside (saveURL / restoreFromURL); the shell writes them in the shared
// grammar d · at · e · f.* · focus · view · v3d: a district is an `at` level (BKK/D/1012), an appraisal record an `e`
// item. The `e` kind is provisional until the dataset registry declares it.
const nav = createNavigator(createCodec({
  dataset: DATASET, levels: ['P', 'D'], place: {D: 'district'},
  provinceOf: (code, kind) => (kind === 'D' ? state.index?.byId.get(code)?.province || '' : ''),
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
  if (base) return filterUnits([base], {status: f.status, type: f.type}, groups())[0] || {...base, records: 0, counted: 0, waiting: 0, groups: tableGroups(base.m, f.status), price: null, base, zero: true};
  const a = state.index?.byId.get(id);
  return a ? {id, kind: 'unit', name: a.name, nameEn: a.nameEn, province: a.province, m: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], records: 0, counted: 0, waiting: 0,
    groups: groups().map(() => 0), price: null, count: 0, zero: true} : null;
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
/** The open record's reference point ([lon, lat]) when it has a drawn one. */
const openPoint = () => { const r = openRecord(); return r && Number.isFinite(r.lon) && Number.isFinite(r.lat) ? [r.lon, r.lat] : null; };
const cameraPreset = () => presetFor({view3d: state.view3d, mode: state.panel.mode === 'record' && openPoint() ? 'detail' : 'overview'});

function saveURL() {
  const f = values(), p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  if (state.t) p.set('t', state.t);
  if (!state.autoFocus) p.set('areas', 'all');
  if (state.view !== 'provinces') p.set('view', state.view);
  const {mode, id} = state.panel;
  if (mode === 'record' && id) p.set('record', id);
  if (mode === 'unit' && id) p.set('district', id);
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
  for (const k of ['massing', 'recordLayer']) { try { state[k]?.dispose(); } catch (e) { console.warn('dispose', k, e); } state[k] = null; }
  state.provinceLayers = null; syncRecordPoints.key = '';
}

/* ---------- selection ---------- */
function refreshScope() {
  const f = values();
  const key = `${JSON.stringify(f)}|${state.records ? 'r' : ''}`;
  if (key === state.scopeKey) return;
  state.scopeKey = key;
  // The measure: the status and the use group (and the province below) — never the search, a finder of records.
  state.unitNational = filterUnits(state.data.units, {status: f.status, type: f.type}, groups());
  state.unitScope = f.province ? state.unitNational.filter(u => u.province === f.province) : state.unitNational;
  state.recordScope = state.records ? filterRecords(state.records.records, f) : null;
}

function update({fit = false} = {}) {
  refreshScope();
  const f = values();
  if (f.search && !state.records) ensureRecords();
  state.insight = summarizeInsight(state.unitNational, {province: f.province, provinces: provinceList(), nameOf});
  state.focusIds = state.autoFocus && !f.province ? state.insight.ids : [];
  state.provinceModel = state.provincesGeo?.features?.length ? buildProvinceModel(state.unitNational, state.provincesGeo, {metric: 'records'}) : null;
  state.page = 0;

  // Keep the panel honest: a district or a record that is not known closes.
  if (state.panel.mode === 'unit' && !unitById(state.panel.id)) state.panel = overviewPanel();
  if (state.panel.mode === 'record' && state.records && !recordById(state.panel.id)) state.panel = overviewPanel();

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
  announce(t(`${num(records, LANG)} รายการในบัญชีราคาประเมิน · ${num(counted, LANG)} ผ่านเกณฑ์นับของทะเบียนวิจัย`,
    `${recordsText(records, LANG)} in the appraisal list · ${num(counted, LANG)} pass the research register's count rule`));
}

/** The records of the table: the open district's, else those of the filters (null while the records load). */
function tableRecords() {
  if (!state.records) return null;
  if (state.panel.mode === 'unit') {
    const f = values();
    return filterRecords(state.records.byDistrict.get(state.panel.id) || [], {status: f.status, type: f.type});
  }
  return state.recordScope;
}

/** Counter + table: the records of the scope (the grain of the measure). */
function syncList() {
  const list = tableRecords();
  $('result-count').textContent = list ? num(list.length, LANG) : '…';
  const u = state.panel.mode === 'unit' ? unitById(state.panel.id) : null;
  const where = u ? districtText(state.index.byId.get(u.id) || u, u.province, LANG) : '';
  $('results-title').innerHTML = u ? t(`รายการใน${esc(where)}`, `Records in ${keep(where, LANG)}`) : t('รายการตามตัวกรอง', 'Records under the filters');
  const sig = `${list ? list.length : '-'}|${state.scopeKey}|${state.panel.mode === 'unit' ? state.panel.id : ''}`;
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
      if (name === 'points') { if (!state.records) throw new Error('Records not loaded'); state.points = decodeRecordPoints(json, state.records); }
      else state.records = decodeRecords(json, state.data);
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
    if (mode === 'record') { const r = recordById(state.panel.id); if (r) alignProvince(r.province); update(); if (state.loaded && !state.userCamera) fitMap(); return; }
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

/* ---------- breadcrumb ---------- */
function renderCrumbs() {
  const {mode, id} = state.panel;
  const record = mode === 'record' ? recordById(id) : null;
  const districtId = mode === 'unit' ? id : record?.district || '';
  const area = districtId ? state.index.byId.get(districtId) || null : null;
  const province = area?.province || record?.province || $('province').value;
  const crumbs = buildBreadcrumb({province, area: area && area.province === province ? {id: area.id, name: area.name, province: area.province} : null});
  $('crumbs').innerHTML = renderBreadcrumb(crumbs);
  // Tab title: what the view shows, then the product, ≤ 60 characters (LDS FAVICON-01, js/shell/title.js).
  const place = area ? districtText(area, province, LANG) : province ? nameOf(province) : t('ประเทศไทย', 'Thailand');
  if (mode === 'record' && record) keepRecordName(record.name);
  document.title = pageTitle(mode === 'record' && record ? record.name : t(`รายการอาคารชุด ${place}`, `Condominium records, ${place}`));
  return crumbs;
}

/* ---------- panel ---------- */
const panelCtx = () => ({meta: state.data.meta || {}, unit: unitWords(), index: state.index, lang: LANG});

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
  const opts = {t: state.t, nameOf: trendName, lang: LANG};
  const reg = registrations ? registrationsBlock(registrations, at, {...opts, chip: state.trendChips[REGISTRATIONS_ID] || ''}) : '';
  const people = population ? populationBlock(population, at, {...opts, chip: state.trendChips[POPULATION_ID] || ''}) : '';
  if (!reg && !people) return null;
  // The two sources disagree where the registrations file shows none in a province this list holds records in.
  const code = trendProvince(at);
  const here = code === 'TH' ? 0 : state.data.areaTotals.get(code)?.records || 0;
  const disagree = reg && here && registrationsAllZero(registrations, at) ? {records: here, province: code} : null;
  return {registrations: reg, people, disagree, source: trendSources({registrations: reg ? registrations : null, population: people ? population : null}, LANG)};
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

function renderPanel() {
  const view = $('panel-view');
  const {mode, id} = state.panel;
  renderCrumbs();
  const ctx = panelCtx(), data = state.data, f = values();
  if (mode === 'unit' || mode === 'overview') ctx.trend = trendCtx(mode === 'unit' ? unitById(id) : null);
  let html = '';
  if (mode === 'unit') {
    const u = unitById(id);
    html = u ? renderDistrict(buildDistrictProfile(u, {data, records: state.records, status: f.status, type: f.type, units: state.unitNational}), ctx) : '';
  } else if (mode === 'record') {
    const r = recordById(id);
    html = r ? renderRecord(buildRecordProfile(r, {data, atPoint: recordsAtPoint(state.points, r), pointsLoaded: Boolean(state.points)}), ctx)
      : state.records ? '' : waitingView(t('กำลังโหลดรายการ', 'Loading the records'), state.failed.records);
  }
  if (!html) {
    const overview = buildOverview(state.unitScope, {data, province: f.province, status: f.status, type: f.type, allUnits: state.unitNational, nameOf, records: state.records, points: state.points});
    const search = f.search ? buildSearch(f.search, {data, records: state.records, index: state.index, provinces: provinceList()}) : null;
    html = renderOverview({insight: state.insight, overview, focusMode: focusMode(), fillOf: code => state.provinceModel?.byCode.get(code)?.fill || '', ctx, search});
    renderMapAha(state.insight, overview);
  } else {
    $('map-aha').hidden = true;
  }
  view.innerHTML = html;
  view.dataset.mode = mode;
  $('panel').dataset.mode = mode;
  const key = `${mode}:${id}:${f.province}:${f.type}:${f.status}`;
  $('sheet-back').hidden = state.panel.mode === 'overview';
  // A new subject opens the phone sheet at its resting height (short for an item).
  if (key !== renderPanel.lastKey) { $('panel').scrollTop = 0; setSheet(restSheet()); state.readerPitch = false; state.readerMovedAt = 0; }
  renderPanel.lastKey = key;
}

/** The Aha line on the map (desktop; on a phone the dock): both numbers, the finding's names and the focus toggle. */
function renderMapAha(insight, overview) {
  const el = $('map-aha');
  const s = overview?.summary;
  if (!s?.records) { el.hidden = true; return; }
  el.hidden = $('panel').classList.contains('is-open');
  const items = insight?.items || [];
  const province = insight.mode === 'province' ? insight.home : '';
  const crumb = `<p class="map-aha-crumb">${esc(province ? `${t('ประเทศไทย', 'Thailand')} › ${nameOf(province)}` : t('ประเทศไทย', 'Thailand'))}</p>`;
  const head = `<h2>${bothNumbers(s, panelCtx(), {short: true})}</h2>`;
  if (!items.length) { el.innerHTML = `<div>${crumb}${head}</div><button type="button" class="btn" data-action="open-charts">${t('เปรียบเทียบ', 'Compare')}</button>`; return; }
  if (insight.mode === 'province') {
    const names = items.map(x => esc(districtText(state.index.byId.get(x.id) || x, province, LANG))).join(' · ');
    el.innerHTML = `<div>${crumb}${head}<p><span class="nowrap">${pct(insight.value, insight.total)}</span> ${t(`อยู่ใน ${num(items.length, LANG)} ${districtWord(province)}นี้`, `in ${items.length === 1 ? 'this district' : `these ${num(items.length, LANG)} districts`}`)}: ${names}</p></div><button type="button" class="btn" data-action="open-charts" data-value="districts">${t('เปรียบเทียบ', 'Compare')}</button>`;
    return;
  }
  const names = items.map(x => esc(nameOf(x.code))).join(' · ');
  el.innerHTML = `<div>${crumb}${head}<p><span class="nowrap">${pct(insight.value, insight.total)}</span> ${t(`อยู่ใน ${num(items.length, LANG)} จังหวัดนี้`, `in ${items.length === 1 ? 'this province' : `these ${num(items.length, LANG)} provinces`}`)}: ${names}</p></div>${focusMode() === 'auto'
    ? `<button type="button" class="btn" data-action="clear-focus">${t('ดูทุกจังหวัดเท่ากัน', 'Every province alike')}</button>`
    : `<button type="button" class="btn primary" data-action="explore-top">${t('โฟกัส', 'Focus')}</button>`}`;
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
  if (mode === 'unit') ensureRecords();
  if (mode === 'record') ensurePoints();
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
  announce(`${districtText(state.index.byId.get(u.id) || u, u.province, LANG)} · ${recordsText(u.records, LANG)}`);
}

/**
 * An appraisal record: its status, its area statements, its appraisal prices and the records at the same reference
 * point. The records file (then the points file) loads first when needed; the map frames the record's reference point
 * when it has a drawn one, else the record's district.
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
  if (r) announce(t(`เลือก ${r.name}`, `Selected ${r.name}`));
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
  const stay = state.panel.mode === 'unit';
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
    case 'select-record': selectRecord(id); break;
    case 'select-province': selectProvince(id); break;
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
    case 'crumb-expand': { const ol = target.closest('.crumbs'); ol.classList.add('is-expanded'); target.setAttribute('aria-expanded', 'true'); ol.querySelector('.crumb:not(.crumb-more)')?.focus({preventScroll: true}); break; }
    default: break;
  }
}

/* ---------- legend ---------- */
/** Map status: how many reference points the map shows now (from the zoom where they are drawn); the sentence is the title. */
function renderMapStatus() {
  const el = $('map-status'), map = state.map;
  if (!map || !state.loaded || !state.points || map.getZoom() < RECORD_MIN_ZOOM || !map.getLayer('record-ring')) { el.textContent = ''; el.removeAttribute('title'); el.removeAttribute('aria-label'); return; }
  const seen = new Map();
  for (const f of map.queryRenderedFeatures({layers: ['record-ring']})) seen.set(f.properties.key, Number(f.properties.n) || 1);
  const n = [...seen.values()].reduce((a, b) => a + b, 0);
  const text = t(`รายการที่มีจุดอ้างอิงในจอ ${num(n, LANG)} รายการ · ตำแหน่งยังไม่ยืนยัน`, `${recordsText(n, LANG)} with a reference point on screen · positions not verified`);
  // The words stand on the map itself: on a phone the legend is under the sheet while a place is open.
  el.innerHTML = `<i class="legend-record is-unverified" aria-hidden="true"></i><span class="data-number">${num(n, LANG)}</span> ${t('ในจอ · ตำแหน่งยังไม่ยืนยัน', 'on screen · positions not verified')}`;
  el.title = text;
  el.setAttribute('aria-label', text);
}

function renderLegend() {
  const steps = $('legend-steps');
  const m = state.provinceModel;
  $('legend-title').textContent = t('จังหวัด · รายการในบัญชีราคาประเมิน', 'Provinces · records in the appraisal list');
  // All 41 LDS samples with value ticks (the family’s standing rule), plus the measured-zero swatch when zero occurs.
  steps.innerHTML = m?.ramp?.levels.length
    ? rampLegendHTML({...m.ramp, unit: t('รายการ', 'records')}, {zero: m.zeroCount > 0, zeroTitle: t('0 รายการ · บัญชีไม่มีรายการในจังหวัดนี้ตามตัวกรอง', '0 records · the list holds no record in this province under the filters'), lang: LANG})
    : `<span class="hint">${t('ไม่มีรายการในตัวกรองนี้', 'No record under these filters')}</span>`;
  spaceTicks(steps);
  $('legend-areas').title = t('รายการในบัญชีราคาประเมินรวมต่อจังหวัด · สีเข้ม = มาก', 'Records in the appraisal list per province · darker = more');
  const pts = state.points?.meta || null;
  for (const id of ['legend-record', 'legend-shared']) { const el = $(id); if (el) el.hidden = !state.points; }
  if (pts) {
    $('legend-record').title = t(`วงไม่มีจุดกลาง = จุดอ้างอิงที่บัญชีราคาประเมินเก็บไว้กับรหัสรายการ ทะเบียนวิจัยยังไม่ยืนยันตำแหน่ง · ${num(pts.points, LANG)} รายการมีจุด`,
      `A ring without a centre dot = the reference point the appraisal list holds for the record id; the research register has not verified the position · ${recordsText(pts.points, LANG)} have one`);
    $('legend-shared').title = t(`ตัวเลขในวง = จำนวนรายการที่ใช้จุดอ้างอิงเดียวกัน ไม่ใช่ตำแหน่งของแต่ละอาคาร · ${num(pts.shared, LANG)} รายการ`,
      `The number in a ring = how many records share that reference point, not the position of each building · ${recordsText(pts.shared, LANG)}`);
  }
  const panel = document.querySelector('.map-panel');
  panel.dataset.metric = 'records';
  panel.classList.toggle('is-3d', state.view3d);
  panel.classList.toggle('has-estate', Boolean(openPoint()));
  const zoom = state.map?.getZoom?.() ?? 6;
  panel.classList.toggle('is-province-zoom', zoom < PROVINCE_FILL_MAX_ZOOM);
  // The rings are explained wherever the map draws them (they start below the zoom where the province fill ends).
  panel.classList.toggle('has-points', Boolean(state.points) && zoom >= RECORD_MIN_ZOOM);
}

/* ---------- charts ---------- */
let chartDispose = null;
function drawChart() {
  if (!state.data) return;
  chartDispose?.(); chartDispose = null;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === state.view));
  $('chart').setAttribute('aria-labelledby', 'tab-' + state.view);
  const records = state.unitScope.reduce((n, x) => n + x.records, 0), counted = state.unitScope.reduce((n, x) => n + x.counted, 0);
  $('chart-scope').textContent = t(`${num(records, LANG)} รายการ · ${num(counted, LANG)} ผ่านเกณฑ์นับ`, `${recordsText(records, LANG)} · ${num(counted, LANG)} pass the count rule`);
  if ($('insight-content').hidden) return;
  chartDispose = renderInsightChart({elementId: 'chart', view: state.view, units: state.unitScope, allUnits: state.unitNational, groups: groups(), index: state.index,
    province: $('province').value, selectedDistrict: state.panel.mode === 'unit' ? state.panel.id : '', selectedType: $('type').value, lang: LANG},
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
}

/* ---------- table ---------- */
/** Open the table (the records load first when they are not in yet). */
function openTable() {
  $('results').hidden = false;
  if (!state.records) ensureRecords();
  if (renderTable.stale) renderTable();
  closeMobilePanel();
}

/** The records of the scope, most floors first: name and status, floors, buildings, use, residential appraisal, round, place. */
function renderTable() {
  if ($('results').hidden && renderTable.done) { renderTable.stale = true; return; }
  renderTable.done = true; renderTable.stale = false;
  const pageSize = 25, start = state.page * pageSize;
  const list = tableRecords();
  if (!list) {
    $('result-rows').innerHTML = `<tr><td colspan="7">${state.failed.records ? t('โหลดรายการไม่สำเร็จ', 'The records did not load') : t('กำลังโหลดรายการ', 'Loading the records')}</td></tr>`;
    $('page-label').textContent = '';
    $('prev-page').disabled = true; $('next-page').disabled = true;
    return;
  }
  if (!renderTable.sorted || renderTable.source !== list) { renderTable.sorted = [...list].sort(recordOrder); renderTable.source = list; }
  const rs = renderTable.sorted.slice(start, start + pageSize);
  const meta = state.data.meta;
  const dash = '<span class="hint">—</span>';
  $('result-rows').innerHTML = rs.map(r => {
    const area = r.district ? state.index.byId.get(r.district) : null;
    const g = r.group;
    return `<tr>
      <td><button type="button" class="row-name brand-row" data-record="${esc(r.id)}"><span>${keep(r.name, LANG)}</span></button><small>${statusChip(meta, r.cohort, LANG)}</small></td>
      <td class="num"><span class="data-number">${r.floors == null ? '—' : num(r.floors, LANG)}</span></td>
      <td class="num"><span class="data-number">${r.buildings == null ? '—' : num(r.buildings, LANG)}</span></td>
      <td>${g ? `${cueMarkup(seriesOf(g.id))}${esc(LANG === 'en' ? g.shortEn : g.short)}` : dash}</td>
      <td class="num">${r.res ? `<span class="data-number">${num(r.res.median, LANG)}</span>` : dash}</td>
      <td>${r.announced ? esc(dateText(r.announced, LANG)) : dash}</td>
      <td>${area ? `<button type="button" class="link-button" data-district="${esc(area.id)}">${keep(districtText(area, r.province, LANG), LANG)}</button>` : ''}<small>${r.sub ? `${keep(r.sub.name, LANG)} · ` : ''}${esc(nameOf(r.province))}</small></td></tr>`;
  }).join('') || `<tr><td colspan="7">${t('ไม่พบรายการตามตัวกรอง', 'No record under the filters')}</td></tr>`;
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
  const chromeTop = !aha.hidden && aha.offsetHeight ? aha.getBoundingClientRect().top : legend.offsetHeight ? legend.getBoundingClientRect().top : null;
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

/** Frame provinces or a district (plan: an area is wider than a pitched view can hold). */
function fitAreas(areas, {instant = false, maxZoom = 11} = {}) {
  const b = boundsOf(areas.map(recordBox));
  if (!b || !state.map) return;
  fitPitched(state.map, b, {preset: 'plan', padding: cameraPadding(), maxZoom, minZoom: 4.5, animate: animate() && !instant, shift: mobilePortrait() ? -0.08 : null});
}

function fitCountry({instant = false} = {}) {
  fitPitched(state.map, boundsOf([countryBox()]), {preset: 'plan', padding: cameraPadding(), maxZoom: 7, minZoom: 4, animate: animate() && !instant});
}

/** Frame a district (its bbox in the area index; its province when the index has none). */
function fitDistrict(u, {instant = false} = {}) {
  const a = u ? state.index.byId.get(u.id) : null;
  if (a?.bbox) fitAreas([a], {instant, maxZoom: 13});
  else if (u) fitAreas([provinceRecord(u.province)], {instant});
}

/** Frame the open record's reference point: the model preset in 3D, plan with 3D off or while the phone sheet covers the map. */
function fitPoint(point, {instant = false} = {}) {
  const preset = !state.view3d ? 'plan' : 'model';
  const offset = sheetOpen() ? [0, -Math.round($('panel').offsetHeight / 3)] : [0, 0];
  framePoint(state.map, point, {preset, zoom: 15.5, offset, animate: animate() && !instant});
}

function fitMap({instant = false} = {}) {
  if (!state.loaded) return;
  const {mode, id} = state.panel;
  if (mode === 'unit') { fitDistrict(unitById(id), {instant}); return; }
  if (mode === 'record') {
    const point = openPoint();
    if (point) { fitPoint(point, {instant}); return; }
    const r = recordById(id);
    if (r) fitDistrict({id: r.district, province: r.province}, {instant});
    return;
  }
  const province = $('province').value ? provinceRecord($('province').value) : null;
  if (province) { fitAreas([province], {instant}); return; }
  const focus = state.focusIds.map(provinceRecord).filter(Boolean);
  if (focus.length) { fitAreas(focus, {instant, maxZoom: 9}); return; }
  fitCountry({instant});
}

/** Province chips: the measure per province (every province holding it; the selected one first, the others quiet). */
function provinceLabelItems() {
  const pm = state.provinceModel, code = $('province').value;
  if (!pm) return [];
  const focus = new Set(state.focusIds);
  return pm.provinces.filter(p => p.value > 0 || p.code === code)
    .sort((a, b) => (b.code === code) - (a.code === code) || focus.has(b.code) - focus.has(a.code) || b.value - a.value)
    .map(p => ({id: p.code, name: nameOf(p.code), value: num(p.value, LANG), state: p.state, quiet: Boolean(code) && p.code !== code, selected: p.code === code, center: p.label, swatch: p.fill || '',
      title: `${nameOf(p.code)} · ${recordsText(p.value, LANG)} · ${t(`ผ่านเกณฑ์นับ ${num(p.counted, LANG)}`, `${num(p.counted, LANG)} pass the count rule`)}`}));
}

/**
 * District chips of the chosen province: the measure per district at the district's label point (the area index), the
 * open district first; the swatch is the district's sample of a 41-sample ramp over the province's districts (the same
 * LDS family as the province fill, its own reading). Districts without a record are not chipped.
 */
function districtLabelItems() {
  const code = $('province').value;
  if (!code || !state.showAreas) return [];
  const rows = state.unitScope.filter(x => x.province === code);
  const ramp = buildMetricRamp(rows.map(x => x.records), {metric: 'records', unit: t('รายการ', 'records')});
  const open = state.panel.mode === 'unit' ? state.panel.id : state.panel.mode === 'record' ? openRecord()?.district || '' : '';
  return rows.filter(x => x.records > 0)
    .sort((a, b) => (b.id === open) - (a.id === open) || b.records - a.records)
    .map(x => {
      const a = state.index.byId.get(x.id), name = districtText(a || x, x.province, LANG);
      return {id: x.id, name, value: num(x.records, LANG), state: 'measured', quiet: Boolean(open) && x.id !== open, selected: x.id === open,
        center: a?.label || null, swatch: classify(x.records, ramp).fill,
        title: `${name} · ${recordsText(x.records, LANG)} · ${t(`ผ่านเกณฑ์นับ ${num(x.counted, LANG)}`, `${num(x.counted, LANG)} pass the count rule`)}`};
    });
}

function scheduleLabelView() {
  clearTimeout(scheduleLabelView.timer);
  scheduleLabelView.timer = setTimeout(() => { if (state.loaded) { state.districtLabels?.layout(); state.provinceLabels?.layout(); renderLegend(); renderMapStatus(); } }, 60);
}

/** The subject's own focus for the buildings in detail: a square round the open record's reference point. */
function subjectRegions() {
  const point = openPoint();
  return point ? [squareAround(point[0], point[1], SITE_CONTEXT_MIN_M)] : [];
}

/** The camera's square while it looks outside the subject's own focus, from FOCUS_MIN_ZOOM in (js/regions.js). */
function cameraContext(base = subjectRegions()) {
  const map = state.map;
  if (state.cameraHeld || !map || typeof map.getZoom !== 'function') return null;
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

function updateSpatialLayers() {
  if (!state.loaded) return;
  const code = $('province').value;
  state.provinceLayers?.update({units: state.unitNational, selectedCode: code, focus: state.focusIds, visible: state.showAreas, metric: 'records'});
  // District chips first: the province chips keep clear of them (their layout reads the district chips' places).
  state.districtLabels?.update(districtLabelItems(), {visible: state.showAreas});
  state.provinceLabels?.update(state.showAreas ? provinceLabelItems() : [], {visible: state.showAreas});
  renderLegend();
  const point = openPoint();
  const anchors = point ? [point] : [state.map.getCenter().toArray()];
  const regions = massingRegions();
  // The basemap's buildings only (OpenStreetMap through OpenMapTiles): context, never a claim about a record.
  state.massing?.update({regions, hosts: [], anchors, zones: [], own: [], enabled: true, city: state.view3d, zoom: state.map.getZoom(), latitude: state.map.getCenter().lat})?.catch(e => console.warn('Massing', e));
  syncRecordPoints();
}

/**
 * Records on the map at their reference points (js/record-points.js): those of the filters (the finder narrows them as
 * it narrows the table), the chosen province's in the focus style, the open record's point ringed.
 */
function syncRecordPoints() {
  if (!state.recordLayer || !state.points) return;
  const f = values();
  const key = `${state.scopeKey}|${f.province}`;
  if (key !== syncRecordPoints.key || !syncRecordPoints.collection) {
    syncRecordPoints.key = key;
    const shown = filterRecords(state.records.records, {...f, province: ''});
    syncRecordPoints.collection = pointCollection(state.points, {visible: shown.length === state.records.records.length ? null : new Set(shown), focusProvince: f.province, lang: LANG});
  }
  state.recordLayer.update({points: syncRecordPoints.collection, selected: openRecord()});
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

/** One click handler, in priority order: a reference point → a province. A click inside the selected province changes nothing. */
function onMapClick(e) {
  const point = e.point;
  const at = state.recordLayer?.hitTest(point);
  if (at) { const list = state.points?.byKey.get(at) || []; if (list.length) selectRecord(list[0].id); return; }
  if (!state.showAreas) return;
  const code = provinceAt(point);
  if (code && code !== $('province').value && state.map.getZoom() < PROVINCE_FILL_MAX_ZOOM + 1.5) selectProvince(code);
}

/** Pointer feedback (one query per frame): pointer over anything clickable. */
function onMapMove(e) {
  onMapMove.point = e.point;
  if (onMapMove.frame) return;
  onMapMove.frame = requestAnimationFrame(() => {
    onMapMove.frame = 0;
    const map = state.map, p = onMapMove.point;
    if (!map || !state.loaded || !p) return;
    let over = Boolean(state.recordLayer?.hitTest(p));
    if (!over && state.showAreas && map.getZoom() < PROVINCE_FILL_MAX_ZOOM + 1.5) { const code = provinceAt(p); over = Boolean(code) && code !== $('province').value; }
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
  state.massing = installMassing(map, {
    beforeId: MASSING_BEFORE,
    colors: {quiet: palette.massingQuiet, focus: palette.massingFocus, ground: palette.ground, venue: cssVar('--map-active-layer') || undefined},
    tileUrl: tile => (state.tileTemplate ? state.tileTemplate.replace('{z}', tile.z).replace('{x}', tile.x).replace('{y}', tile.y) : ''),
    budget: state.budget.level === 'full' ? null : state.budget,
    onResult: result => { $('map-status').dataset.massing = `${result.features || 0}`; },
  });
  // Records at their reference points, above the buildings.
  try { state.recordLayer = installRecordPoints(map); }
  catch (e) { state.recordLayer = null; console.warn('Record points unavailable', e); }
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
    // District chips first: the province chips keep clear of them (js/map-layers.js `avoid`).
    state.districtLabels = installAreaLabels(state.map, $('map'), {className: 'neighborhood-label', hostId: 'district-labels', hostLabel: t('เขตและอำเภอบนแผนที่', 'Districts on the map'), minZoom: 6, maxZoom: 13.5, verb: t('กดเพื่อดูเขตหรืออำเภอ', 'select to view the district'), onSelect: id => selectUnit(id), reservedBottom: labelBottomSpace, maxLabels: 40, detailZoomClass: false});
    state.provinceLabels = installAreaLabels(state.map, $('map'), {className: 'province-label', hostId: 'province-labels', hostLabel: t('จังหวัดบนแผนที่', 'Provinces on the map'), minZoom: PROVINCE_VIEW_MIN_ZOOM, maxZoom: PROVINCE_LABEL_MAX_ZOOM, verb: t('กดเพื่อดูจังหวัด', 'select to view the province'), onSelect: code => selectProvince(code), reservedBottom: labelBottomSpace, maxLabels: 77, avoid: '#district-labels .area-label:not([hidden])'});
    if (LANG === 'en') for (const id of ['district-labels', 'province-labels']) $(id)?.setAttribute('data-i18n-skip', '');
    state.map.on('zoomend', () => { if (state.loaded) renderLegend(); });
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
  for (const cleanup of [() => state.contextWatch?.(), () => state.attribObserver?.disconnect(), () => state.provinceLabels?.dispose(), () => state.districtLabels?.dispose(), disposeSpatial, () => state.map?.remove()]) { try { cleanup(); } catch (err) { console.warn('Map cleanup', err); } }
  state.map = null; state.provinceLabels = null; state.districtLabels = null; state.contextWatch = null; state.attribObserver = null;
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
    el.innerHTML = `<p>${t('โหลดแผนที่ไม่สำเร็จ ข้อมูล ตาราง และกราฟยังใช้งานได้', 'The map did not load; the data, table and charts still work')}</p><p class="hint">${esc(e.message || '')}</p><button type="button" class="btn">${t('ลองโหลดแผนที่ใหม่', 'Reload the map')}</button>`;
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
    if (point) fitPoint(point);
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
  if (['provinces', 'types', 'districts'].includes(p.get('view'))) state.view = p.get('view');
  state.t = p.get('t') && parseTime(p.get('t')) ? p.get('t') : '';
  if (p.get('areas') === 'all') state.autoFocus = false;
  state.view3d = p.get('view3d') !== '0';
  const district = p.get('district') && unitById(p.get('district'));
  if (district) { state.panel = {mode: 'unit', id: district.id}; $('province').value = district.province; }
  // A record is known once data/records.json is in: the panel waits for it (js/app.js#onFileLoaded).
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(p.get('record') || '')) state.panel = {mode: 'record', id: p.get('record')};
}

/** Browser back / forward (citymeter-shell): show the level the restored address names. */
function restoreFromHistory() {
  for (const f of FIELDS) $(f).value = '';
  Object.assign(state, {view: 'provinces', autoFocus: true, panel: overviewPanel(), history: [], t: ''});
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
      // A status or a use group chosen on an open district stays on that district.
      if (!(state.panel.mode === 'unit' && (f === 'status' || f === 'type'))) state.panel = overviewPanel();
      update({fit: state.panel.mode === 'overview'});
    }, f === 'search' ? 450 : 0);
  });
  $('filters').addEventListener('reset', () => setTimeout(resetToOverview, 0));
  $('panel-view').addEventListener('click', onPanelAction);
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
  'data/record-points.json': ['จุดอ้างอิงของรายการ', 'แผนที่ไม่แสดงจุดอ้างอิงของรายการ ตัวเลขและรายการในแผงยังครบ', 'The records’ reference points', 'The map shows no reference point; the figures and the records in the panel are complete'],
  'basemap': ['แผนที่ฐาน', 'ถนน แหล่งน้ำ และอาคารพื้นหลังอาจไม่แสดง ข้อมูลในแผงและตารางยังใช้ได้', 'Basemap', 'Roads, water and background buildings may be missing; the panel and the table still work'],
  'trend': ['บริบทพื้นที่ตามเวลา', 'ไม่แสดงอาคารชุดจดทะเบียนรายปีหรือคนรายเดือนของพื้นที่ รายการในแผงยังครบ', 'The area’s context over time', 'Condominiums registered by year or people by month are not shown for the area; the records in the panel are complete'],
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

    refreshOptionCounts();
    restoreFromURL();
    $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
    try { $('theme').value = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
    applyTheme();
    wireEvents();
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
window.__citymeter = {state, get map() { return state.map; }, update, fitMap, updateSpatialLayers, applyPreset: (name, opts) => state.map && applyPreset(state.map, name, opts), fitPitched: (b, opts) => state.map && fitPitched(state.map, b, opts), cameraPadding, selectUnit, selectRecord, selectProvince, setFilter, buildMapStyle, ensureRecords, ensurePoints, openTable, openInsights};

init();
