/**
 * Comparison charts rendered as plain HTML — no chart vendor.
 *
 * Three views share the committed selection (the district rows of the filters) and the map's measure (records):
 *  - provinces (URL view key `provinces`): records per province, bars in the map's colour (the same 41-sample rank
 *    ramp over the same provinces, js/provinces.js#buildProvinceModel)
 *  - types: records per use group of the appraisal list (พักอาศัย · พักอาศัยตากอากาศ · พักอาศัยร่วมพาณิชยกรรมหรือสำนักงาน ·
 *    ไม่มีส่วนพักอาศัย · ไม่ระบุการใช้), each in its series colour with its shape cue
 *  - districts: the districts (เขต/อำเภอ) of the selection ranked by records — the province's, or the country's when no
 *    province is chosen
 * Every bar says how many of its records pass the research register's count rule. Province marks emit
 * {type:'province', id}; group marks {type:'type', id}; district marks {type:'district', id}. Text in the page's
 * language (js/words.js).
 */
import {buildMetricRamp, classify} from './scales.js';
import {provinceByCode, provinceTotals, groupMixOf, districtsOf} from './model.js';
import {esc, num, pick, recordsWord, districtText} from './words.js';
import {cueMarkup, seriesOf} from './cues.js';

const COLLATOR = new Intl.Collator('th');

function empty(element, message) {
  element.innerHTML = `<div class="chart-empty"><p>${esc(message)}</p></div>`;
}

function bars(element, items, {lang, caption, attr, label, sub, fill, cue = () => '', fillClass = () => '', selected = '', limit = 30}) {
  const t = pick(lang);
  const list = items.filter(x => x.value > 0).slice(0, limit);
  if (!list.length) { empty(element, t('ไม่มีรายการในตัวกรองนี้', 'No record under these filters')); return; }
  const max = Math.max(1, ...list.map(x => x.value));
  element.innerHTML = `<p class="chart-caption">${esc(caption)}</p><ol class="chart-bars">${list.map((x, i) => {
    const pressed = x.id === selected;
    const cls = fillClass(x);
    return `<li><button type="button" class="bar-row${pressed ? ' is-selected' : ''}" data-${attr}="${esc(x.id)}" aria-pressed="${pressed}"
      aria-label="${esc(t(`อันดับ ${i + 1} ${label(x)}: ${num(x.value, lang)} รายการ ${sub(x)}`, `Rank ${i + 1}, ${label(x)}: ${num(x.value, lang)} ${recordsWord(x.value, lang)}, ${sub(x)}`))}">
      <span class="bar-rank data-number" aria-hidden="true">${i + 1}</span>
      <span class="bar-label">${cue(x)}${esc(label(x))}<small>${esc(sub(x))}</small></span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill${cls ? ` ${cls}` : fill(x) ? '' : ' size-fill'}" style="width:${Math.max(2, Math.round((x.value / max) * 100))}%${fill(x) ? `;background:${fill(x)}` : ''}"></span></span>
      <span class="bar-value" aria-hidden="true"><b class="data-number">${num(x.value, lang)}</b><small>${esc(recordsWord(x.value, lang))}</small></span>
    </button></li>`;
  }).join('')}</ol>`;
}

/**
 * view: provinces | types | districts. units: the filtered district rows with the province filter; allUnits: without
 * it (the provinces view). index: js/areas.js (district names). Returns a dispose function.
 */
export function renderInsightChart({elementId, view = 'provinces', units = [], allUnits = units, groups = [], index = null, province = '', selectedDistrict = '', selectedType = '', lang = 'th'} = {}, onSelect = () => {}) {
  const element = document.getElementById(elementId);
  if (!element) return () => {};
  const t = pick(lang);
  const provinceName = code => { const p = provinceByCode(code); return (lang === 'en' ? p?.en : p?.th) || code || ''; };
  const where = province ? ` · ${provinceName(province)}` : '';
  const passes = x => t(`${num(x.counted, lang)} ผ่านเกณฑ์นับ`, `${num(x.counted, lang)} pass the count rule`);
  if (view === 'types') {
    const list = groupMixOf(units, groups).sort((a, b) => b.value - a.value || a.index - b.index);
    bars(element, list, {lang, attr: 'type', selected: selectedType, caption: t(`รายการตามการใช้ที่บัญชีราคาประเมินระบุ${where}`, `Records by the use the appraisal list states${where}`),
      label: g => (lang === 'en' ? g.en : g.th), sub: () => '', fill: () => '', fillClass: g => `category-${seriesOf(g.id)}`, cue: g => cueMarkup(seriesOf(g.id))});
  } else if (view === 'districts') {
    const list = districtsOf(units).filter(x => x.value > 0);
    const name = x => districtText(index?.byId.get(x.id) || x, x.province, lang);
    bars(element, list, {lang, attr: 'district', selected: selectedDistrict,
      caption: t(`เขตและอำเภอที่มีรายการมากที่สุด${where} · ${num(list.length, lang)} เขต·อำเภอ`, `Districts with the most records${where} · ${num(list.length, lang)} districts`),
      label: name, sub: x => [province ? '' : provinceName(x.province), passes(x)].filter(Boolean).join(' · '), fill: () => ''});
  } else {
    const totals = [...provinceTotals(allUnits).values()];
    const ramp = buildMetricRamp(totals.map(p => p.value), {metric: 'records', unit: t('รายการ', 'records')});
    const list = totals.map(p => ({...p, id: p.code, name: provinceName(p.code)}))
      .sort((a, b) => b.value - a.value || COLLATOR.compare(a.name, b.name));
    bars(element, list, {lang, attr: 'province', selected: province,
      caption: t(`รายการต่อจังหวัด · ${num(list.length, lang)} จังหวัดที่มีรายการ · สีเดียวกับแผนที่`, `Records per province · ${num(list.length, lang)} provinces with a record · the map's colours`),
      label: x => x.name, sub: passes, fill: x => classify(x.value, ramp).fill});
  }
  const handlers = [['province', 'province'], ['type', 'type'], ['district', 'district']];
  for (const [attr, type] of handlers) element.querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => onSelect({type, id: b.dataset[attr]})));
  return () => { element.innerHTML = ''; };
}
