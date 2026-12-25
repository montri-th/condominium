/**
 * Words and formats of CityMETER · Condominium in the page's language. Pure: no DOM access.
 *
 * Text the page builds from data (the panel, the chart, the table, the legend, the map chips) is written in both
 * languages where it is built — `pick(lang)(thai, english)` — so that an English page never waits for a dictionary
 * entry for a sentence with numbers and names in it. The static text of index.html is Thai and reads in English through
 * the shell's dictionary (js/lang-en.js, js/shell/i18n.js). The containers that hold built text carry
 * `data-i18n-skip` on an English page (js/app.js#markBuiltText): the shell leaves them as they are.
 *
 * Names stay as their sources write them: a record's name, a subdistrict's name and the appraisal list's own use label
 * have no English in the sources and stay Thai on an English page, inside an element marked lang="th" (`keep`).
 * Provinces and districts read in English from the area index (data/area-index.json, OpenGISData-Thailand names).
 */
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** (thai, english) → the one of the page's language. */
export const pick = lang => (th, en) => (lang === 'en' ? en : th);

const NUMBER = {th: new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}), en: new Intl.NumberFormat('en-US', {maximumFractionDigits: 0})};
export const num = (n, lang = 'th') => (lang === 'en' ? NUMBER.en : NUMBER.th).format(n);
/** Whole-number share; a non-zero part never prints as 0% ("<1%"). */
export const pct = (part, whole) => (!whole ? '—' : part && Math.round((part / whole) * 100) === 0 ? '<1%' : `${NUMBER.th.format(Math.round((part / whole) * 100))}%`);

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A date of the sources (YYYY-MM-DD): "1 ม.ค. 2566" in Thai (พ.ศ.), "1 Jan 2023" in English; '' stays ''. */
export function dateText(iso, lang = 'th') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return '';
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  return lang === 'en' ? `${d} ${EN_MONTHS[mo]} ${y}` : `${d} ${TH_MONTHS[mo]} ${y + 543}`;
}
/** A range of two dates, one date when both are the same day. */
export const dateRange = (from, to, lang = 'th') => (!from && !to ? '' : from === to || !to ? dateText(from, lang) : !from ? dateText(to, lang) : `${dateText(from, lang)} – ${dateText(to, lang)}`);

/** A source name that has no English: as written, marked Thai on an English page (the checks pass it by its class). */
export const keep = (text, lang = 'th') => (lang === 'en' && /[\u0E01-\u0E3A\u0E40-\u0E4E]/.test(String(text ?? ''))
  ? `<span lang="th" class="keep-thai">${esc(text)}</span>` : esc(text));

/** A number and its unit never split across lines in running text. */
export const nw = html => `<span class="nowrap">${html}</span>`;

/** The unit of the measure after its number: "รายการ" · "record" / "records". */
export const recordsWord = (n, lang = 'th') => (lang === 'en' ? (Number(n) === 1 ? 'record' : 'records') : 'รายการ');
/** "1,234 รายการ" · "1,234 records". */
export const recordsText = (n, lang = 'th') => `${num(n, lang)} ${recordsWord(n, lang)}`;

/** "แห่ง" · "condominium(s)": one condominium of the page is one record of the appraisal list that has a price. */
export const placesWord = (n, lang = 'th') => (lang === 'en' ? (Number(n) === 1 ? 'condominium' : 'condominiums') : 'แห่ง');
/** "1,234 แห่ง" · "1,234 condominiums". */
export const placesText = (n, lang = 'th') => `${num(n, lang)} ${placesWord(n, lang)}`;
/** "จาก 12 แห่ง" · "from 12 condominiums": the n beside a figure. */
export const fromText = (n, lang = 'th') => (lang === 'en' ? `from ${placesText(n, lang)}` : `จาก ${placesText(n, lang)}`);
/** "วัฒนา คลองเตย และปทุมวัน" · "Watthana, Khlong Toei and Pathum Wan". */
export const nameList = (names, lang = 'th') => {
  const list = names.filter(Boolean);
  if (list.length < 2) return list[0] || '';
  return lang === 'en' ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : `${list.slice(0, -1).join(' ')} และ${list.at(-1)}`;
};
/** The year of an effective date: "ปี 2563" · "2020". */
export const yearText = (iso, lang = 'th') => { const y = Number(String(iso || '').slice(0, 4)); return !y ? '' : lang === 'en' ? String(y) : `ปี ${y + 543}`; };

/** The district word of a province: เขต in Bangkok, อำเภอ elsewhere; “district” in English. */
export const districtWord = (province, lang = 'th') => (lang === 'en' ? 'district' : province === 'BKK' ? 'เขต' : 'อำเภอ');
/** The subdistrict word of a province: แขวง in Bangkok, ตำบล elsewhere; “subdistrict” in English. */
export const subdistrictWord = (province, lang = 'th') => (lang === 'en' ? 'subdistrict' : province === 'BKK' ? 'แขวง' : 'ตำบล');

/** A district of the area index in the page's language: "เขตวัฒนา" · "Watthana" (its Thai name when the index has no English). */
export function districtText(area, province, lang = 'th') {
  if (!area) return '';
  if (lang === 'en') return area.nameEn || area.name;
  return `${districtWord(province || area.province)}${area.name}`;
}
/** Whether a district's name stays Thai on an English page (the index has no English for it). */
export const districtIsThai = (area, lang = 'th') => lang === 'en' && Boolean(area) && !area.nameEn;
