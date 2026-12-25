/**
 * Contextual outbound actions: the next question a reader has at each view, answered outside the demo.
 *
 *  - ถาม Google AI — Google Search with a question written for the view: an appraisal record (where the condominium
 *    is, when it was built, how many floors and units), a district, or the country/province overview. Google answers
 *    at the top of the results (AI Overview) and its AI Mode tab carries the question on. Never a link straight into
 *    AI Mode (`udm=50`): Google stops one that comes from another site at “Continue with this search?”.
 *  - Google Maps — a search by the record's name + district + province (a search, never a pin of this page).
 * No Street View link: the page verifies no position (js/record-points.js), so it sends nobody to a spot as if it were
 * the building.
 *
 * Pure: builds labels and https URLs from public names only (no user data, no internal ids). An English page asks in
 * English, with the English names of districts and provinces the area index gives; a record's name stays as its source
 * writes it.
 */
const enc = encodeURIComponent;
export const googleAskURL = q => `https://www.google.com/search?q=${enc(q)}`;
export const mapsSearchURL = q => `https://www.google.com/maps/search/?api=1&query=${enc(q)}`;

const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const join = (...parts) => clean(parts.filter(Boolean).join(' '));

/**
 * ctx: {kind: 'record'|'district'|'subdistrict'|'overview', record?: {name}, area?: {place, placeEn, province, provinceEn},
 *       province?} → [{id, label, href}] in display order (only the actions that apply).
 */
export function contextActions(ctx = {}, lang = 'th') {
  const out = [], en = lang === 'en';
  const add = (id, label, href) => { if (href) out.push({id, label, href}); };
  const ask = en ? 'Ask Google AI' : 'ถาม Google AI';
  const place = en ? ctx.area?.placeEn || ctx.area?.place : ctx.area?.place;
  const province = en ? ctx.area?.provinceEn || ctx.area?.province : ctx.area?.province;
  const where = en ? [place, province].filter(Boolean).map(clean).join(', ') : join(place, province);
  if (ctx.kind === 'record' && ctx.record) {
    const name = clean(ctx.record.name);
    if (name) {
      add('ai', ask, googleAskURL(en
        ? `${name} condominium${where ? ` (${where})` : ''}, Thailand: where is it, when was it built, and how many floors and units does it have?`
        : `อาคารชุด ${name}${where ? ` (${where})` : ''} อยู่ที่ไหน สร้างเสร็จปีไหน มีกี่ชั้นกี่ยูนิต`));
      add('maps', 'Google Maps', mapsSearchURL(join(name, place, province)));
    }
  } else if ((ctx.kind === 'district' || ctx.kind === 'subdistrict') && ctx.area) {
    add('ai', ask, googleAskURL(en
      ? `Condominiums in ${where}, Thailand: which projects are there and which parts of the ${ctx.kind} have the most?`
      : `คอนโดมิเนียมใน${where} มีโครงการอะไรบ้าง และกระจุกอยู่บริเวณไหน`));
    add('maps', 'Google Maps', mapsSearchURL(en ? `condominium ${where}` : `คอนโดมิเนียม ${where}`));
  } else if (ctx.kind === 'overview') {
    const p = clean(ctx.province) || (en ? 'Thailand' : 'ประเทศไทย');
    add('ai', ask, googleAskURL(en
      ? `Official appraisal prices of condominium units in ${p}: what are they, who announces them and what are they used for?`
      : `ราคาประเมินห้องชุดของกรมธนารักษ์ใน${p} คืออะไร ใครประกาศ และใช้ทำอะไร`));
  }
  return out;
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The action bar (icon + short label). '' when nothing applies. */
export function actionBar(ctx, lang = 'th') {
  const list = contextActions(ctx, lang);
  if (!list.length) return '';
  return `<div class="ask-bar" role="group" aria-label="${lang === 'en' ? 'Search on in Google' : 'ค้นต่อใน Google'}">${list.map(a => `<a class="ask-link ask-${esc(a.id)}" href="${esc(a.href)}" target="_blank" rel="noopener noreferrer"><i class="pictogram pic-${a.id === 'ai' ? 'ai' : 'maps'}" aria-hidden="true"></i><span>${esc(a.label)}</span></a>`).join('')}</div>`;
}
