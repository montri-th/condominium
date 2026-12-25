/**
 * Comparison charts rendered as plain HTML — no chart vendor.
 *
 * Four views share the committed selection (the district rows of the filters) and the measure of the map:
 *  - provinces (URL view key `provinces`): the provinces by the measure in use, bars in the map's colour (js/measure.js)
 *  - tiers: how the condominiums of each area spread over the country's five price tiers, most top-tier condominiums first
 *    — the provinces of the country, or the districts of the chosen province: what one median cannot show
 *  - districts: the districts (เขต/อำเภอ) of the selection by the measure in use — the province's, or the country's
 *  - types: records per use group of the appraisal list, each in its series colour with its shape cue
 * Every bar carries the n behind it. Province marks emit {type:'province', id}; group marks {type:'type', id}; district
 * marks {type:'district', id}. Text in the page's language (js/words.js).
 */
import {inkFor} from './scales.js';
import {buildMeasure, figureText, areaTitle} from './measure.js';
import {provinceByCode, provinceRows, rankAreas, groupMixOf, districtsOf, metricOf, isPrice} from './model.js';
import {esc, num, pick, recordsWord, placesText, districtText} from './words.js';
import {cueMarkup, seriesOf} from './cues.js';

export const VIEWS = Object.freeze(['provinces', 'tiers', 'districts', 'types']);
const LIMIT = 30;

function empty(element, message) {
  element.innerHTML = `<div class="chart-empty"><p>${esc(message)}</p></div>`;
}

/** One bar per item: rank, label, bar, figure. item: {id, label, sub, title, value, fill, cls, cue, figure, note, few}. */
function bars(element, items, {lang, caption, attr, selected = '', none, after = ''}) {
  const list = items.slice(0, LIMIT);
  if (!list.length) { empty(element, none + (after ? ` · ${after}` : '')); return; }
  const max = Math.max(1, ...list.map(x => x.value));
  element.innerHTML = `<p class="chart-caption">${esc(caption)}</p><ol class="chart-bars">${list.map((x, i) => `<li><button type="button" class="bar-row${x.id === selected ? ' is-selected' : ''}${x.few ? ' is-few' : ''}" data-${attr}="${esc(x.id)}" aria-pressed="${x.id === selected}"
      aria-label="${esc(pick(lang)(`อันดับ ${i + 1} ${x.title}`, `Rank ${i + 1}, ${x.title}`))}">
      <span class="bar-rank data-number" aria-hidden="true">${i + 1}</span>
      <span class="bar-label">${x.cue || ''}${esc(x.label)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill${x.cls ? ` ${x.cls}` : x.fill ? '' : ' size-fill'}" style="width:${Math.max(2, Math.round((x.value / max) * 100))}%${x.fill ? `;background:${x.fill}` : ''}"></span></span>
      <span class="bar-value" aria-hidden="true"><b class="data-number">${esc(x.figure)}</b><small>${esc(x.note)}</small></span>
    </button></li>`).join('')}</ol>${after ? `<p class="chart-caption chart-after">${esc(after)}</p>` : ''}`;
}

/**
 * A price from fewer than `fewBelow` condominiums takes no place in a ranking: those areas leave the bars and are named
 * under them with their figure and their n. A count ranks every area.
 */
function unranked(items, {metric, lang, fewBelow, word}) {
  if (!isPrice(metric)) return {ranked: items, after: ''};
  const few = items.filter(x => x.few), t = pick(lang), shown = few.slice(0, 8).map(x => `${x.label} ${x.figure} ${x.note}`).join(' · ');
  return {ranked: items.filter(x => !x.few), after: few.length ? t(
    `${num(few.length, lang)} ${word}มีราคาน้อยกว่า ${fewBelow} แห่ง ไม่จัดอันดับ: ${shown}${few.length > 8 ? ` · และอีก ${num(few.length - 8, lang)}` : ''}`,
    `${num(few.length, lang)} ${word} with fewer than ${fewBelow} prices, not ranked: ${shown}${few.length > 8 ? ` · and ${num(few.length - 8, lang)} more` : ''}`) : ''};
}

/** The spread of each area over the price tiers: a bar in proportion, its n, and its top-tier condominiums. */
function tierBars(element, rows, {lang, caption, attr, selected = '', scale, label, sub, none}) {
  const t = pick(lang), list = rows.filter(x => x.price?.n).sort((a, b) => b.price.tiers[4] - a.price.tiers[4] || b.price.holding - a.price.holding || b.price.n - a.price.n).slice(0, LIMIT);
  if (!list.length) { empty(element, none); return; }
  const fills = scale.tiers.map((_, k) => scale.tierFill(k)), name = k => (lang === 'en' ? scale.tiers[k].en : scale.tiers[k].th);
  element.innerHTML = `<p class="chart-caption">${esc(caption)}</p><p class="tier-key">${fills.map((f, k) => `<span><i class="tier-swatch" style="background:${f}" aria-hidden="true"></i>${esc(name(k))}</span>`).join('')}</p>
    <ol class="chart-bars">${list.map(x => {
    const title = `${label(x)} · ${x.price.tiers.map((n, k) => `${name(k)} ${num(n, lang)}`).join(' · ')} · ${placesText(x.price.n, lang)}`;
    return `<li><button type="button" class="bar-row is-tiers${x.id === selected ? ' is-selected' : ''}" data-${attr}="${esc(x.id)}" aria-pressed="${x.id === selected}" aria-label="${esc(title)}" title="${esc(title)}">
      <span class="bar-label">${esc(label(x))}<small>${esc([sub(x), placesText(x.price.n, lang)].filter(Boolean).join(' · '))}</small></span>
      <span class="bar-track is-split" aria-hidden="true">${x.price.tiers.map((n, k) => (n ? `<i style="flex-grow:${n};background:${fills[k]};color:${inkFor(fills[k])}"></i>` : '')).join('')}</span>
      <span class="bar-value" aria-hidden="true"><b class="data-number">${num(x.price.tiers[4], lang)}</b><small>${t('ระดับบนสุด', 'top tier')}</small></span></button></li>`;
  }).join('')}</ol>`;
}

/**
 * view: provinces | tiers | districts | types. units: the filtered district rows with the province filter; allUnits: without
 * it (the provinces view). data, records, status, type: what the province summaries are read from (js/model.js#provinceRows).
 * index: js/areas.js (district names). Returns a dispose function.
 */
export function renderInsightChart({elementId, view = 'provinces', metric = 'median', units = [], allUnits = units, data, records = null, status = '', type = '', index = null, province = '', selectedDistrict = '', lang = 'th', unit = ''} = {}, onSelect = () => {}) {
  const element = document.getElementById(elementId);
  if (!element) return () => {};
  const t = pick(lang), scale = data.scale, groups = data.groups, m = metricOf(metric);
  const provinceName = code => { const p = provinceByCode(code); return (lang === 'en' ? p?.en : p?.th) || code || ''; };
  const districtName = x => districtText(index?.byId.get(x.id) || x, x.province, lang);
  const where = province ? ` · ${provinceName(province)}` : '', none = t('ไม่มีข้อมูลในตัวกรองนี้', 'Nothing under these filters');
  const by = `${lang === 'en' ? m.titleEn : m.title}${isPrice(metric) ? ` · ${unit}` : ''}`;
  const areaItems = (rows, label, sub = () => '') => {
    const measure = buildMeasure(rows, {metric, scale});
    return rankAreas(rows, metric, label).map(x => { const f = figureText(x, metric, lang), a = measure.byId.get(x.id); return {id: x.id, label: label(x), sub: sub(x), title: areaTitle(label(x), x, metric, unit, lang), value: x.value, fill: a?.fill || '', few: Boolean(a?.few), figure: f.value, note: f.note}; });
  };
  if (view === 'types') {
    const list = groupMixOf(units, groups).filter(g => g.records > 0).sort((a, b) => b.records - a.records || a.index - b.index);
    bars(element, list.map(g => { const label = lang === 'en' ? g.en : g.th; return {id: g.id, label, sub: '', title: `${label} · ${num(g.records, lang)} ${recordsWord(g.records, lang)}`, value: g.records, cls: `category-${seriesOf(g.id)}`, cue: cueMarkup(seriesOf(g.id)), figure: num(g.records, lang), note: recordsWord(g.records, lang)}; }),
      {lang, attr: 'type', selected: type, none, caption: t(`รายการตามการใช้ที่บัญชีราคาประเมินระบุ${where}`, `Records by the use the appraisal list states${where}`)});
  } else if (view === 'tiers') {
    const rows = province ? districtsOf(units, 'records') : provinceRows(allUnits, {data, records, status, type});
    tierBars(element, rows, {lang, attr: province ? 'district' : 'province', selected: selectedDistrict, scale, label: province ? districtName : x => provinceName(x.code), sub: () => '', none,
      caption: t(`คอนโดของแต่ละ${province ? 'เขต·อำเภอ' : 'จังหวัด'}กระจายอยู่ระดับราคาใดของประเทศ${where} · เรียงตามจำนวนระดับบนสุด`, `How the condominiums of each ${province ? 'district' : 'province'} spread over the country’s price tiers${where} · most top-tier condominiums first`)});
  } else if (view === 'districts') {
    const {ranked: rows, after} = unranked(areaItems(districtsOf(units, 'records'), districtName, x => (province ? '' : provinceName(x.province))), {metric, lang, fewBelow: scale.fewBelow, word: t('เขต·อำเภอ', 'districts')});
    bars(element, rows, {lang, attr: 'district', selected: selectedDistrict, none, after, caption: `${by}${where} · ${t(`${num(rows.length, lang)} เขต·อำเภอ`, `${num(rows.length, lang)} districts`)}`});
  } else {
    const {ranked: rows, after} = unranked(areaItems(provinceRows(allUnits, {data, records, status, type}), x => provinceName(x.code)), {metric, lang, fewBelow: scale.fewBelow, word: t('จังหวัด', 'provinces')});
    bars(element, rows, {lang, attr: 'province', selected: province, none, after, caption: `${by} · ${t(`${num(rows.length, lang)} จังหวัด · สีเดียวกับแผนที่`, `${num(rows.length, lang)} provinces · the map’s colours`)}`});
  }
  for (const attr of ['province', 'type', 'district']) element.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => onSelect({type: attr, id: b.dataset[attr]})));
  return () => { element.innerHTML = ''; };
}
