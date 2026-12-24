/**
 * Condominium · page language (citymeter-shell, js/shell/i18n.js). js/app.js imports this module first, so an English
 * page is translated before anything renders. The static words of index.html are in js/lang-en.js; the text the page
 * builds from data is written in the page's language where it is built (js/words.js), inside containers the shell's
 * translator leaves alone on an English page (js/app.js#markBuiltText).
 * Names come from the data's own English and are never translated here: provinces and districts from the area index
 * (OpenGISData-Thailand names, DOPA-credited, data/area-index.json metadata.englishNames) — the breadcrumb of the shell
 * reads them. The sources carry no English for a record's name, a subdistrict's name or the appraisal list's use
 * labels: they stay Thai, marked lang="th" (js/words.js#keep).
 */
import {LANG, registerDictionary, registerNames, keepThai, startTranslation} from './shell/i18n.js';
import CONDOMINIUM_EN from './lang-en.js';

if (LANG === 'en') {
  registerDictionary(CONDOMINIUM_EN);
  startTranslation();
  // The English is a draft until reviewed: the help dialog says so.
  const note = () => {
    const intro = document.querySelector('.usage-dialog .help-intro');
    if (!intro || document.getElementById('draft-english-note')) return;
    const p = document.createElement('p');
    p.id = 'draft-english-note';
    p.className = 'help-intro';
    p.textContent = 'English is a draft translation from the Thai. The names of records and subdistricts and the use labels of the appraisal list have no English in the sources and stay in Thai. The product statement is in Thai.';
    intro.after(p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note, {once: true}); else note();
}

/** Register the English names the area index carries (the shell's breadcrumb and any Thai name left in static text). */
export function registerDataNames({index}) {
  if (LANG !== 'en') return;
  const pairs = [];
  for (const p of index?.provinces || []) if (p.nameEn) pairs.push([p.name, p.nameEn], [`จังหวัด${p.name}`, p.nameEn]);
  // A district the area index has no English for keeps its Thai name, with and without its word.
  const thaiAreas = [];
  for (const a of index?.areas || []) {
    const word = `${a.province === 'BKK' ? 'เขต' : 'อำเภอ'}${a.name}`;
    if (!a.nameEn) { thaiAreas.push(a.name, word); continue; }
    pairs.push([a.name, a.nameEn], [word, a.nameEn]);
  }
  registerNames(pairs);
  keepThai(thaiAreas);
}

/** A record's name has no English in the sources: it stays Thai wherever the shell's translator meets it (the tab
 * title, which the translator always reads). */
export function keepRecordName(name) {
  if (LANG === 'en' && name) keepThai([name]);
}
