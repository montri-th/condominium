/**
 * Reading purchasing power from the appraisal prices — beyond the average. Pure.
 *
 * What the data can say: the price level of the homes of an area or round a building, from the Treasury Department's
 * official appraisal. What it cannot say: what the people who live there earn, spend or want. Every sentence made here is
 * an inference and the page labels it so (“อนุมาน”), with the proxy named beside it (PROXY).
 *
 *  - `standingOf`   an area among the areas of its level: the place of its median beside the place of its upper level, and
 *                   the two areas whose medians stand closest to it — an area can be in the middle by one and near the
 *                   front by the other, which is what an average hides.
 *  - `aroundPoint`  the condominiums within AROUND_M of a point (straight line, by the points the page draws) with their
 *                   price summary, and the nearest condominium of the country's top tier.
 *  - `areaDecision`, `countryDecision`, `recordDecision`  one plain sentence of what the figures mean for a decision, chosen
 *                   by the figures alone (`rule` names which, tests/reading.test.js holds one case of each).
 */
import {priceSummary, ownBuildings} from './model.js';
import {num, pick, pct, nameList} from './words.js';

export const AROUND_M = 1000;
export const PROXY = Object.freeze({
  th: 'ราคาประเมินของรัฐ ใช้แทนระดับราคาที่อยู่อาศัย ไม่ใช่รายได้ของผู้อยู่',
  en: 'The government’s appraisal price stands for the price level of the homes, not for what the residents earn',
});

/**
 * An area among `rows` (areas of one level): its place by median and by upper level, and the two areas with the nearest
 * medians. Only areas with STANDING_N prices or more are placed and compared: a place among areas of one or two
 * condominiums says nothing. Null for an area below that, or alone.
 */
export const STANDING_N = 5;
export function standingOf(id, rows) {
  const priced = rows.filter(x => x.price?.n >= STANDING_N), me = priced.find(x => x.id === id);
  if (!me || priced.length < 2) return null;
  const place = metric => { const value = me.price[metric]; return 1 + priced.filter(x => x.price[metric] > value).length; };
  const near = priced.filter(x => x.id !== id).sort((a, b) => Math.abs(a.price.median - me.price.median) - Math.abs(b.price.median - me.price.median) || (a.id < b.id ? -1 : 1)).slice(0, 2)
    .sort((a, b) => b.price.median - a.price.median);
  return {of: priced.length, median: place('median'), upper: place('upper'), near};
}

const RAD = Math.PI / 180;
/** Metres between two points, straight line. */
export const metresBetween = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(((a[1] + b[1]) / 2) * RAD), (a[1] - b[1]) * 110574);
/** Where the page draws a record: its own building, else the list's reference point, else null. */
export const drawnAt = r => { const own = ownBuildings(r); return own ? own[0] : Number.isFinite(r?.lon) && Number.isFinite(r?.lat) ? [r.lon, r.lat] : null; };

/** The condominiums round a record (itself left out): {radiusM, list, price, top, nearestTop: {record, metres}|null}, null without a point. */
export function aroundRecord(record, records, scale, {radiusM = AROUND_M} = {}) {
  const here = drawnAt(record);
  if (!here) return null;
  const list = [];
  let nearestTop = null;
  for (const r of records) {
    if (r === record || !r.res) continue;
    // A degree of latitude is 110.6 km: skip what is far off before measuring (the search for the nearest top tier keeps it).
    const at = drawnAt(r);
    if (!at) continue;
    const near = Math.abs(at[1] - here[1]) * 110574 <= radiusM;
    if (!near && r.tier !== 4) continue;
    const metres = metresBetween(here, at);
    if (metres <= radiusM) list.push({record: r, metres});
    if (r.tier === 4 && (!nearestTop || metres < nearestTop.metres)) nearestTop = {record: r, metres};
  }
  list.sort((a, b) => a.metres - b.metres);
  const price = priceSummary(list.map(x => x.record), scale);
  return {radiusM, list, price, top: price.tiers[4], nearestTop};
}

/* ---------- what it means for a decision ---------- */

/** “(รวมอย่างน้อย 1,916 ห้องชุดเท่าที่รู้)”: the units of the top-tier condominiums whose number of units is known; '' when none is. */
const roomsText = (p, lang) => (p.topUnits ? pick(lang)(` (รวมอย่างน้อย ${num(p.topUnits, lang)} ห้องชุดเท่าที่รู้)`, ` (at least ${num(p.topUnits, lang)} units where known)`) : '');

/** An area (a province or a district): {rule, text}, null without a price. `starts`: names of its areas to begin with. */
export function areaDecision({name, price, scale, word = '', starts = [], lang = 'th'}) {
  const t = pick(lang), n = v => num(v, lang);
  if (!price?.n) return null;
  const k = price.holding, own = price.tiers[4], begin = starts.length ? t(` เริ่มที่${nameList(starts, lang)}`, ` Begin with ${nameList(starts, lang)}.`) : '';
  if (price.n < scale.fewBelow) return {rule: 'few', text: t(`มีราคาเพียง ${n(price.n)} แห่ง ให้อ่านเป็นรายอาคาร อย่าเพิ่งใช้แทนภาพทั้ง${word}`, `Only ${n(price.n)} ${price.n === 1 ? 'condominium has' : 'condominiums have'} a price here: read them one by one, not as a picture of the whole ${word}.`)};
  if (own * 2 >= price.n) return {rule: 'top', text: t(`ฐานที่อยู่อาศัยราคาสูงกว้างทั้ง${word}: คอนโด ${n(own)} จาก ${n(price.n)} แห่งอยู่ระดับบนสุดของประเทศ ธุรกิจราคาสูงจึงเลือกจุดจากการเข้าถึง คู่แข่ง และค่าเช่าได้ ไม่ต้องไล่หาอาคารทีละหลัง${begin}`, `Expensive homes stand across the whole ${word}: ${n(own)} of ${n(price.n)} condominiums are in the country’s top tier, so a premium business can choose its spot by access, competition and rent instead of hunting for single buildings.${begin}`)};
  if (price.median < scale.median && k) return {rule: 'hidden', text: t(`ธุรกิจราคาสูงอย่าเพิ่งตัด${name}ออกเพราะค่ากลางต่ำ ให้เลือกจุดใกล้คอนโด ${n(k)} แห่งที่มีห้องระดับบนสุด${roomsText(price, lang)} แทนการมองทั้ง${word}เป็นภาพเดียว${begin}`, `A premium business should not rule out ${name} because its median is low: choose a spot near the ${n(k)} ${k === 1 ? 'condominium that holds' : 'condominiums that hold'} top-tier units${roomsText(price, lang)} rather than reading the whole ${word} as one.${begin}`)};
  if (price.median < scale.median) return {rule: 'low', text: t(`ฐานที่อยู่อาศัยอยู่ครึ่งล่างของประเทศ และบัญชีไม่มีคอนโดที่มีห้องระดับบนสุด ธุรกิจที่พึ่งผู้อยู่อาศัยในบ้านราคาสูงต้องมีลูกค้ากลุ่มอื่นรองรับก่อน`, `The homes here are in the lower half of the country’s prices and the list holds no condominium with a top-tier unit: a business that relies on residents of expensive homes needs another group of customers first.`)};
  if (k) return {rule: 'mixed', text: t(`ธุรกิจราคากลางถึงกลางบนเลือกจุดได้ทั่ว${word} ส่วนธุรกิจราคาสูงควรอยู่ใกล้คอนโด ${n(k)} แห่งที่มีห้องระดับบนสุด${roomsText(price, lang)}${begin}`, `A mid-priced to upper-middle business can choose a spot anywhere in the ${word}; a premium one should stay near the ${n(k)} ${k === 1 ? 'condominium' : 'condominiums'} with top-tier units${roomsText(price, lang)}.${begin}`)};
  return {rule: 'middle', text: t(`ฐานหลักเป็นคอนโดราคากลางบน แต่ยังไม่มีห้องถึงระดับบนสุดของประเทศ จึงเหมาะกับสินค้าและบริการราคากลางถึงกลางบนมากกว่าราคาสูงมาก`, `The base is upper-middle condominiums with no unit in the country’s top tier: it suits mid-priced to upper-middle goods and services better than very expensive ones.`)};
}

/** The country: where a premium business looks first, and what an average would make it miss. */
export function countryDecision({insight, scale, lang = 'th', nameOf = x => x.name}) {
  const t = pick(lang);
  if (!insight?.items?.length || insight.by !== 'price') return null;
  const names = nameList(insight.items.map(nameOf), lang), hidden = insight.hidden.length;
  return {rule: 'country', text: t(`ธุรกิจราคาสูงเริ่มดูที่${names}ก่อน เพราะมีคอนโดระดับบนสุด ${pct(insight.value, insight.total)} ของประเทศ แล้วจึงดูอีก ${num(hidden, lang)} เขต·อำเภอที่ค่ากลางต่ำแต่มีห้องระดับบนสุด ซึ่งการคัดด้วยค่าเฉลี่ยจะมองข้าม`,
    `A premium business looks first at ${names}, which hold ${pct(insight.value, insight.total)} of the country’s top-tier condominiums, then at ${num(hidden, lang)} more districts with a low median that hold top-tier units and that a screen by averages would pass over.`)};
}

/** One condominium and its surroundings: `around` from aroundRecord (null without a point), `area` the district's price summary. */
export function recordDecision({record, around = null, scale, lang = 'th'}) {
  const t = pick(lang), n = v => num(v, lang);
  if (!record?.res) return {rule: 'no_price', text: t('รายการนี้ไม่มีราคาห้องพักอาศัย จึงใช้อ่านระดับราคาที่อยู่อาศัยของย่านไม่ได้', 'This record has no price for residential units, so it says nothing of the price level of homes here.')};
  const tier = scale.tiers[record.tier], tierName = lang === 'en' ? tier.en.toLowerCase() : tier.th, km = v => (v < 1000 ? t(`${n(Math.round(v / 10) * 10)} ม.`, `${n(Math.round(v / 10) * 10)} m`) : t(`${(v / 1000).toFixed(1)} กม.`, `${(v / 1000).toFixed(1)} km`));
  if (record.tier === 4) {
    if (!around) return {rule: 'top_alone', text: t('ทั้งอาคารอยู่ระดับบนสุดของประเทศ แต่บัญชีไม่มีจุดบนแผนที่ จึงยังบอกไม่ได้ว่ารอบอาคารมีระดับเดียวกันอีกกี่แห่ง', 'The whole building is in the country’s top tier; the list has no point for it, so how many more stand around it cannot be said.')};
    if (around.top >= 5) return {rule: 'top_cluster', text: t(`รอบ 1 กม. มีคอนโดระดับบนสุดอีก ${n(around.top)} แห่ง ธุรกิจราคาสูงจึงมีฐานที่อยู่อาศัยทั้งย่าน ไม่ต้องพึ่งอาคารนี้อาคารเดียว`, `${n(around.top)} more top-tier condominiums stand within 1 km: a premium business has the whole neighbourhood as its base, not this building alone.`)};
    if (around.top) return {rule: 'top_thin', text: t(`รอบ 1 กม. มีคอนโดระดับบนสุดอีกเพียง ${n(around.top)} แห่ง ฐานราคาสูงยังแคบ ร้านราคาสูงควรมีลูกค้ากลุ่มอื่นเสริม`, `Only ${n(around.top)} more top-tier ${around.top === 1 ? 'condominium stands' : 'condominiums stand'} within 1 km: the premium base is narrow, and a premium shop should have other customers beside it.`)};
    return {rule: 'top_single', text: t('รอบ 1 กม. ไม่มีคอนโดระดับบนสุดแห่งอื่น ร้านราคาสูงที่นี่จะพึ่งอาคารนี้อาคารเดียว', 'No other top-tier condominium stands within 1 km: a premium shop here would rely on this building alone.')};
  }
  if (around?.top) return {rule: 'beside_top', text: t(`อาคารนี้อยู่ระดับ${tierName} แต่รอบ 1 กม. มีคอนโดระดับบนสุด ${n(around.top)} แห่ง ให้อ่านย่านจากรอบอาคารด้วย ไม่ใช่จากอาคารนี้อาคารเดียว`, `This building is in the ${tierName} tier, yet ${n(around.top)} top-tier ${around.top === 1 ? 'condominium stands' : 'condominiums stand'} within 1 km: read the neighbourhood from its surroundings too, not from this building alone.`)};
  if (record.maxTier === 4) return {rule: 'some_floors', text: t('เฉพาะบางชั้นของอาคารถึงระดับบนสุดของประเทศ และรอบ 1 กม. ไม่มีคอนโดระดับบนสุด ฐานราคาสูงจึงเป็นเพียงส่วนหนึ่งของอาคารนี้', 'Only some floors of this building reach the country’s top tier and no top-tier condominium stands within 1 km: the premium base is a part of this building.')};
  const far = around?.nearestTop ? t(` คอนโดระดับบนสุดที่ใกล้ที่สุดอยู่ห่าง ${km(around.nearestTop.metres)}`, ` The nearest top-tier condominium is ${km(around.nearestTop.metres)} away.`) : '';
  return {rule: 'level', text: t(`ราคาห้องรอบนี้อยู่ระดับ${tierName} สินค้าและบริการควรตั้งราคาให้เข้ากับระดับนี้${around ? ` เพราะรอบ 1 กม. ไม่มีคอนโดระดับบนสุด` : ''}${far}`, `Homes here are in the ${tierName} tier: goods and services should be priced to fit it${around ? ', for no top-tier condominium stands within 1 km' : ''}.${far}`)};
}
