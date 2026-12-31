/**
 * Map helpers shared by the layers of this page, and its HTML labels: the province, district and subdistrict chips (a name over its
 * figure and the n behind it) and the price tags of the records.
 */
/**
 * maxzoom of every GeoJSON source the page adds. MapLibre 5.6.2 throws in SourceCache._updateRetainedTiles
 * (“reading 'key'”) when a pitched camera sits between maxzoom − 1 and maxzoom of a GeoJSON source and a near
 * tile of the level-of-detail cover reaches maxzoom before it has data (CityMETER · Shopping centers, seen
 * 2026-10-25 with the two-point camera at zoom 17.7 and the default maxzoom 18). Under the eye preset the near
 * tiles of the cover sit up to about half a level above the camera (calculateTileZoom), so every building camera
 * zoom (≤ js/shell/camera.js#BUILDING_MAX_ZOOM, 21) stays two levels below 24 — the most geojson-vt allows.
 */
export const GEOJSON_MAXZOOM = 24;
/** Lowest zoom of the province view (the country fit never goes below 4). */
export const PROVINCE_VIEW_MIN_ZOOM = 4;
/** From this zoom the map panel reads `is-detail-zoom` (labels and pins take the site scale). */
export const DETAIL_ZOOM = 10.5;

/** The hatch of a missing value (EVID-05 no_data), 135°: the no-data ground with emphasis strokes, an 8 px tile. */
export const HATCH = 'nodata-hatch';
export function hatchImage(ground = '#D5DAD6', stroke = '#7D877F', size = 8) {
  const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [g, s] = [parse(ground), parse(stroke)], data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set([...((x + y) % size < 1.5 ? s : g), 255], (y * size + x) * 4);
  return {width: size, height: size, data};
}

/** First basemap line layer id, so data fills stay under roads and labels. */
export function firstLineLayerId(map) {
  const layers = map.getStyle()?.layers || [];
  return (layers.find(l => l.type === 'line') || layers.find(l => l.type === 'symbol'))?.id;
}

export function featureBounds(feature, LngLatBounds) {
  const b = new LngLatBounds();
  const walk = v => { if (typeof v[0] === 'number') b.extend(v); else v.forEach(walk); };
  walk(feature.geometry.coordinates);
  return b;
}

/**
 * HTML labels, collision-managed against each other and the map chrome: a chip per area (its name, then its figure with
 * the n behind it) or a price tag per record. `offset` lifts a label off its point (px), so a tag stands over its mark;
 * `project` places a center that carries a height ([lon, lat, metres]: the roof a tag stands on). `clear`: screen boxes that
 * only the selected label may cover, so the open building is not read through the tags of its neighbours.
 */
export function installAreaLabels(map, container, {onSelect, reservedBottom = () => 0, className = 'area-label', hostId = 'area-labels', hostLabel = 'พื้นที่บนแผนที่', minZoom = 0, maxZoom = Infinity, verb = 'กดเพื่อสำรวจ', detailZoomClass = true, maxLabels = 40, avoid = '', offset = [0, 0], tries = null, project = at => map.project(at), clear = () => []} = {}) {
  const host = document.createElement('div');
  host.id = hostId;
  host.className = 'area-labels';
  host.setAttribute('aria-label', hostLabel);
  container.append(host);
  let labels = [], frame = 0;
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  function layout() {
    const width = container.clientWidth, height = container.clientHeight - reservedBottom();
    const panel = container.closest('.map-panel'), rect = container.getBoundingClientRect();
    // `avoid`: chips of another label host this one must not cover (province chips keep clear of district chips).
    const chrome = [...panel.querySelectorAll(`.map-toolbar, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right${avoid ? `, ${avoid}` : ''}`)]
      .filter(e => e.offsetWidth && e.offsetHeight)
      .map(e => { const b = e.getBoundingClientRect(); return {left: b.left - rect.left - 4, right: b.right - rect.left + 4, top: b.top - rect.top - 4, bottom: b.bottom - rect.top + 4}; });
    const placed = [], open = clear();
    const zoom = map.getZoom();
    if (detailZoomClass) panel.classList.toggle('is-detail-zoom', zoom >= DETAIL_ZOOM);
    const inWindow = zoom >= minZoom && zoom < maxZoom;
    let shown = 0;
    for (const e of labels) {
      const p = project(e.center);
      e.button.hidden = !(e.visible && inWindow && zoom < e.maxZoom && shown < maxLabels && p.x > 0 && p.x < width && p.y > 48 && p.y < height);
      if (e.button.hidden) continue;
      // A chip's size never changes after it is built: measure once (no forced layout on every frame of a move).
      if (!e.size) e.size = {w: e.button.offsetWidth, h: e.button.offsetHeight};
      const {w, h} = e.size;
      let position = null;
      for (const [dx, dy] of e.tries || tries || [[0, 0], [0, -26], [0, 26], [-36, 0], [36, 0]]) {
        const x = p.x + offset[0] + dx, y = p.y + offset[1] + dy;
        const box = {left: x - w / 2 - 4, right: x + w / 2 + 4, top: y - h / 2 - 3, bottom: y + h / 2 + 3};
        if (box.left < 4 || box.right > width - 4 || box.top < 48 || box.bottom > height || placed.some(b => overlaps(box, b)) || chrome.some(b => overlaps(box, b)) || (!e.selected && open.some(b => overlaps(box, b)))) continue;
        position = {x, y, box};
        break;
      }
      e.button.hidden = !position;
      if (position) { e.button.style.left = `${position.x}px`; e.button.style.top = `${position.y}px`; placed.push(position.box); shown++; }
    }
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };

  /** items: [{id, name, value, note?, title, state, quiet, few?, selected, swatch?, center:[lng,lat]}] in priority order; `note` is the n behind the figure; `maxZoom`: an item that leaves before the host does (a district's chip beside those of the subdistricts); `tries`: the item's own places round its point. */
  function update(items, {visible = true} = {}) {
    host.replaceChildren();
    labels = [];
    for (const a of items) {
      if (!Array.isArray(a.center)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `area-label ${className} is-${a.state || 'measured'}${a.selected ? ' is-selected' : ''}${a.quiet ? ' is-quiet' : ''}${a.few ? ' is-few' : ''}`;
      const part = (cls, text) => { if (text === '' || text == null) return null; const e = document.createElement('span'); e.className = cls; e.textContent = text; button.append(e); return e; };
      // A name the sources give in Thai only stays Thai on an English page, and says so.
      const name = part('label-name', a.name);
      if (name && document.documentElement.lang === 'en' && /[\u0E01-\u0E3A\u0E40-\u0E4E]/.test(String(a.name))) name.lang = 'th';
      part('label-count data-number', a.value);
      part('label-note', a.note);
      button.setAttribute('aria-label', `${a.title} ${verb}`);
      button.title = a.title;
      button.setAttribute('aria-pressed', String(Boolean(a.selected)));
      if (a.swatch) button.style.setProperty('--label-swatch', a.swatch);
      button.onclick = () => onSelect?.(a.id);
      host.append(button);
      labels.push({button, center: a.center, visible, selected: Boolean(a.selected), maxZoom: a.maxZoom ?? Infinity, tries: a.tries || null});
    }
    schedule();
  }
  map.on('move', schedule);
  map.on('resize', schedule);
  return {update, layout: schedule, dispose() { cancelAnimationFrame(frame); map.off('move', schedule); map.off('resize', schedule); host.remove(); }};
}
