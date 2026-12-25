/**
 * The section drawing of a building: its appraisal prices floor by floor, the top floor first, as the appraisal list
 * writes them. A pure model (`sectionsOf`, `buildSection`) and its HTML (`sectionHTML`); js/app.js wires the pointer, the
 * keyboard and the building on the map to it.
 *
 * The data (data/floors/<xx>.json, scripts/build-data.py): per record its price sets, the latest effective date first; per
 * set its buildings; per building the priced levels (each price of a floor beside the others), the units that take several
 * floors, the runs of floors named without a price, the floor names no rule reads, and the list's own floor names.
 *
 * What is drawn, and what is not:
 *  - one slab per level, from the roof down to the last basement, a ground line between them; one width: how many prices a
 *    floor has says nothing of how wide the building is there
 *  - the price is written on every priced slab and gives its colour on the national scale of the page (js/scales.js); two
 *    prices of a floor stand side by side; a unit of two floors spans both
 *  - a floor the list names without a price is a quiet slab with its word; a floor it does not name reads “ไม่มีในบัญชี” —
 *    never 0; three or more alike fold into one slab that says how many
 *  - a floor that another price round of the record names and the open one does not is drawn all the same, without a
 *    price and without a colour of the scale: “ไม่มีในบัญชีรอบนี้”, with what that round calls it (“รอบปี 2562:
 *    ส่วนกลาง”). The drawing so holds every floor the building on the map is divided into (`otherRounds`)
 *  - 12A (or 12B …) stands where a floor 13 would when the list has no 13
 *  - no window, no size, no guess of a floor's use
 */
import {esc, num, pick, dateText, yearText, keep} from './words.js';

const LEVELS = Object.freeze({ground: 0.5, mezzanine: 1.5, attic: 890, roof: 900});
export const FOLD_FROM = 3;
/** A line over the floors is stated from this many priced floors, and only when it fits this well. */
export const FIT = Object.freeze({floors: 8, r2: 0.9});
const ROOM = /^(?:room|penthouse)(?:[*+@]|$)/;
const whole = v => Number.isInteger(v);

/* ---------- the file ---------- */

/** The shard file of a record: the first two hexadecimal digits of its id, modulo 64. */
export const shardOf = id => (parseInt(String(id).slice(0, 2), 16) % 64).toString(16).padStart(2, '0');

/** One class word of the file ('room+balcony*2@sea') → {kinds, storeys, view, main}. */
export function readClass(word) {
  const [body, view = ''] = String(word).split('@'), [names, storeys = '1'] = body.split('*');
  const kinds = names.split('+');
  return {word, kinds, main: kinds[0], storeys: Number(storeys) || 1, view, room: ROOM.test(word)};
}

/** The price sets of a record: [{effective, buildings: [{name, levels, plain, units, unread, names}]}], the latest first; null when the file does not hold it. */
export function sectionsOf(shard, id) {
  const sets = shard?.records?.[id];
  if (!Array.isArray(sets)) return null;
  const cls = (shard.classes || []).map(readClass), at = i => cls[i] || readClass('other');
  return sets.map(([effective, buildings]) => ({effective, buildings: buildings.map(([name, levels, plain = [], units = [], unread = [], names = {}]) => ({
    name,
    levels: levels.map(([level, ...cells]) => ({level, cells: Array.from({length: cells.length / 2}, (_, i) => ({cls: at(cells[2 * i]), price: cells[2 * i + 1]}))})),
    plain: plain.map(([k, from, to]) => ({cls: at(k), from, to})),
    units: units.map(([k, price, low, high]) => ({cls: at(k), price, low, high})),
    unread: unread.map(([label, k, price]) => ({label, cls: at(k), price: price || null})),
    names,
  }))}));
}

/**
 * What the other price rounds of a record say of one building, floor by floor: Map(level → {effective, cls}). The open
 * round (index `at` of `sets`, the latest first) is left out; where several rounds name a floor, the latest speaks.
 * The class is what that round calls the floor (its first price's class, or the class it names without a price); its
 * prices stay in its own round. Pure.
 */
export function otherRounds(sets, at, name) {
  const out = new Map();
  (sets || []).forEach((set, i) => {
    const b = i === at ? null : set.buildings.find(x => x.name === name);
    if (!b) return;
    const say = (level, cls) => { if (!out.has(level)) out.set(level, {effective: set.effective, cls}); };
    for (const l of b.levels) say(l.level, l.cells[0]?.cls || null);
    for (const run of b.plain) for (let v = run.from; v <= run.to; v++) say(v, run.cls);
    for (const u of b.units) { say(u.low, u.cls); say(u.high, u.cls); }
  });
  return out;
}

/* ---------- the model ---------- */

/** A floor's name: the list's own when it says more than the number, else 12, 12A, G, B1 … ('' for the roof and the like: `floorText` words them). */
export function floorCode(level, names = {}) {
  const own = names[String(level)];
  if (own) return own;
  if (level === LEVELS.ground) return 'G';
  if (level === LEVELS.mezzanine) return 'M';
  if (level >= LEVELS.attic) return '';
  if (level < 0) return whole(level) ? `B${-level}` : 'B½';
  return whole(level) ? String(level) : level === 12.5 ? '12A' : `${Math.floor(level)}½`;
}
/** A floor in words: "ชั้น 12A" · "floor 12A"; "ชั้นล่าง", "ชั้นใต้ดิน 1", "ดาดฟ้า". `short`: the mark beside the slab. */
export function floorText(level, names = {}, lang = 'th', short = false) {
  const t = pick(lang), code = floorCode(level, names);
  if (level === LEVELS.roof) return t('ดาดฟ้า', short ? 'Roof' : 'the roof');
  if (level === LEVELS.attic) return t(short ? 'ใต้หลังคา' : 'ชั้นใต้หลังคา', short ? 'Attic' : 'the attic');
  if (short) return code;
  if (level === LEVELS.ground) return t('ชั้นล่าง', 'the ground floor');
  if (level === LEVELS.mezzanine && !names[String(level)]) return t('ชั้นลอย', 'the mezzanine');
  if (level < 0 && whole(level) && !names[String(level)]) return t(`ชั้นใต้ดิน ${-level}`, `basement ${-level}`);
  if (level === -0.5) return t('ครึ่งชั้นใต้ดิน', 'the half basement');
  if (!whole(level) && level !== 12.5 && !names[String(level)]) return t(`ชั้นลอยเหนือชั้น ${Math.floor(level)}`, `the mezzanine above floor ${Math.floor(level)}`);
  return t(`ชั้น ${code}`, `floor ${code}`);
}
/** Two or more floors in words: "ชั้น 2–6". */
export const floorsText = (low, high, names, lang) => (low === high ? floorText(low, names, lang) : low >= 1 && high < LEVELS.attic
  ? pick(lang)(`ชั้น ${floorCode(low, names)}–${floorCode(high, names)}`, `floors ${floorCode(low, names)}–${floorCode(high, names)}`) : `${floorText(low, names, lang)} – ${floorText(high, names, lang)}`);

/** Lanes for the units of several floors: overlapping ones stand beside each other. */
function lanesOf(units) {
  const lanes = [];
  const placed = [...units].sort((a, b) => b.high - a.high || a.low - b.low).map(u => {
    let lane = lanes.findIndex(low => u.high < low);
    if (lane < 0) { lane = lanes.length; lanes.push(0); }
    lanes[lane] = u.low;
    return {...u, lane};
  });
  return {units: placed, lanes: lanes.length};
}

/** The least-squares line of price over floors: {perFloor, r2, floors}, or null. */
export function fitLine(points) {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  const sxx = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0), sxy = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0), syy = points.reduce((s, p) => s + (p[1] - my) ** 2, 0);
  if (!sxx) return null;
  return {perFloor: sxy / sxx, r2: syy ? (sxy * sxy) / (sxx * syy) : 0, floors: n};
}

/**
 * One building of a set as a drawing: rows from the top down, each
 *   {type: 'floor', level, cells: [{cls, price, key}], plain: class|null, missing, slot}
 *   {type: 'fold', from, to, levels, plain, missing}     three or more floors alike, without a price
 * `slot` counts the floors above the ground from 1 (the building on the map is divided by `slots`). `units`: the units of
 * several floors with their lane and the rows they span. `facts`: highest and lowest price with their floors, the priced
 * floors, the price difference per floor when a line fits.
 *
 * `elsewhere` (from `otherRounds`): the floors another round names. One the open round does not name becomes a row of
 * its own, `missing` with `other: {effective, cls}` — above the open round's top floor too, so `slots` counts every floor
 * any round names. `top` stays the open round's own top floor; `reach` is the highest floor drawn.
 */
export function buildSection(building, elsewhere = null) {
  const {names = {}} = building;
  const priced = new Map(building.levels.map(l => [l.level, l.cells])), plain = new Map();
  for (const run of building.plain) for (let v = run.from; v <= run.to; v++) if (!plain.has(v) || run.cls.main === 'commonpark') plain.set(v, run.cls);
  const {units, lanes} = lanesOf(building.units);
  const spanned = v => units.filter(u => v >= u.low && v <= u.high);
  const levels = new Set([...priced.keys(), ...plain.keys(), ...units.flatMap(u => [u.low, u.high])]);
  const own = new Set(levels);
  const topOf = set => { const over = [...set].filter(v => v >= 1 && v < LEVELS.attic); return over.length ? Math.floor(Math.max(...over)) : 0; };
  const top = topOf(levels);
  // The floors another round names join the drawing; the open round's own top floor stays `top`.
  for (const v of elsewhere?.keys() || []) levels.add(v);
  const reach = topOf(levels), under = [...levels].filter(v => v <= -1), deep = under.length ? Math.min(...under) : 0;
  // The whole floors no round names, inside the building they describe. After 12A no 13 is missing.
  const no13 = levels.has(12.5) && !levels.has(13);
  for (let v = 1; v <= reach; v++) if (!levels.has(v) && !(v === 13 && no13)) levels.add(v);
  for (let v = -1; v >= deep; v--) levels.add(v);
  const known = v => priced.has(v) || plain.has(v) || spanned(v).length > 0;
  const otherOf = v => (!own.has(v) && elsewhere?.get(v)) || null;
  const order = [...levels].sort((a, b) => b - a), above = order.filter(v => v > 0 && v < LEVELS.attic).length;
  let slot = above + 1;
  const floors = order.map(level => {
    const cells = (priced.get(level) || []).map((c, i) => ({...c, key: `${level}:${i}`}));
    const missing = !known(level);
    return {type: 'floor', level, cells, plain: cells.length ? null : plain.get(level) || null, missing, other: missing ? otherOf(level) : null, slot: level > 0 && level < LEVELS.attic ? (slot -= 1) : 0};
  });
  // Folds: neighbours alike, without a price and outside any unit of several floors. Floors another round names fold
  // only with floors that round calls the same.
  const alike = f => (f.cells.length || spanned(f.level).length || f.level >= LEVELS.attic ? '' : f.missing ? `missing:${f.other ? `${f.other.effective}:${f.other.cls?.word || ''}` : ''}` : f.plain.main);
  const rows = [];
  for (let i = 0; i < floors.length;) {
    const kind = alike(floors[i]);
    let j = i + 1;
    while (kind && j < floors.length && alike(floors[j]) === kind && (floors[j].level > 0) === (floors[i].level > 0)) j++;
    if (kind && j - i >= FOLD_FROM) rows.push({type: 'fold', from: floors[j - 1].level, to: floors[i].level, levels: floors.slice(i, j).map(f => f.level), slots: floors.slice(i, j).map(f => f.slot), plain: floors[i].plain, missing: floors[i].missing, other: floors[i].other, cells: []});
    else rows.push(...floors.slice(i, j));
    i = j;
  }
  const rowOf = v => rows.findIndex(r => (r.type === 'fold' ? r.levels.includes(v) : r.level === v));
  const drawnUnits = units.map((u, i) => ({...u, key: `u:${i}`, first: rowOf(u.high), last: rowOf(u.low)}));
  // A unit with no other beside it takes the lanes to its right as well: the building keeps one width.
  for (const u of drawnUnits) u.wide = !drawnUnits.some(v => v.lane > u.lane && v.first <= u.last && v.last >= u.first);
  // The figures above the drawing: residential prices only (a shop or a parking space is another class).
  const homes = [...floors.flatMap(f => f.cells.filter(c => c.cls.room).map(c => ({level: f.level, high: f.level, price: c.price}))), ...drawnUnits.filter(u => u.cls.room).map(u => ({level: u.low, high: u.high, price: u.price}))];
  const pick1 = better => homes.reduce((best, h) => (!best || better(h, best) ? h : best), null);
  // One price a floor for the line: its lowest price for a unit on that floor alone (a view or a penthouse is priced apart).
  const line = fitLine(floors.filter(f => f.slot && f.cells.some(c => c.cls.room && c.cls.storeys === 1)).map(f => [f.slot, Math.min(...f.cells.filter(c => c.cls.room && c.cls.storeys === 1).map(c => c.price))]));
  return {name: building.name, names, rows, units: drawnUnits, lanes, unread: building.unread, slots: above, top, reach, basements: floors.filter(f => f.level <= -1).length,
    ground: rows.findIndex(r => (r.type === 'fold' ? r.to : r.level) < 0),
    floorSlots: () => floors.filter(f => f.slot).map(f => ({slot: f.slot, level: f.level, cells: f.cells, units: drawnUnits.filter(u => f.level >= u.low && f.level <= u.high)})),
    facts: {high: pick1((a, b) => a.price > b.price || (a.price === b.price && a.level > b.level)), low: pick1((a, b) => a.price < b.price || (a.price === b.price && a.level < b.level)),
      priced: new Set(homes.flatMap(h => (h.high > h.level ? [h.level, h.high] : [h.level]))).size,
      line: line && line.floors >= FIT.floors && line.r2 >= FIT.r2 && line.perFloor > 0 ? line : null}};
}
/** Whether a building of a set has anything to draw a price for. */
export const hasPrice = b => b.levels.length > 0 || b.units.length > 0 || b.unread.some(u => u.price);

/* ---------- words ---------- */

/** A class in words: "ห้องชุดพักอาศัย รวมระเบียง แบบ 2 ชั้น วิวทะเล". `short`: the word on a slab. */
export function classText(cls, words, lang = 'th', short = false) {
  const t = pick(lang), kind = id => words?.kinds?.find(k => k.id === id) || {th: id, en: id, short: id, shortEn: id};
  const w = k => (lang === 'en' ? (short ? k.shortEn : k.en) : short ? k.short : k.th) || k.th;
  const view = words?.views?.find(v => v.id === cls.view), say = v => (lang === 'en' ? v.en : v.th);
  const storeys = cls.storeys > 1 ? t(`แบบ ${cls.storeys} ชั้น`, `on ${cls.storeys} floors`) : '';
  if (short) return cls.room && !view && !storeys && cls.main === 'room' ? '' : [cls.main === 'room' && (view || storeys) ? '' : w(kind(cls.main)), storeys, view ? say(view) : ''].filter(Boolean).join(' ');
  const more = cls.kinds.slice(1).map(k => (lang === 'en' ? w(kind(k)).toLowerCase() : w(kind(k))));
  return [w(kind(cls.main)), more.length ? t(`รวม${more.join(' ')}`, `with ${more.join(' and ')}`) : '', storeys, view ? say(view) : ''].filter(Boolean).join(' ');
}
const plainText = (row, words, lang) => (row.missing ? (row.other ? pick(lang)('ไม่มีในบัญชีรอบนี้', 'not in this round of the list') : pick(lang)('ไม่มีในบัญชี', 'not in the list'))
  : classText(row.plain, words, lang, true) || classText(row.plain, words, lang));
/** What another round calls a floor the open round does not name: “รอบปี 2562: ส่วนกลาง” · “2019 round: Common area”; '' when none does. */
export function otherText(row, words, lang = 'th') {
  if (!row?.other) return '';
  const t = pick(lang), year = yearText(row.other.effective, lang), cls = row.other.cls ? classText(row.other.cls, words, lang, true) || classText(row.other.cls, words, lang) : '';
  const round = year ? t(`รอบ${year}`, `${year} round`) : t('รอบที่ไม่ระบุวันที่มีผล', 'the round without an effective date');
  return cls ? `${round}: ${cls}` : round;
}
const plainWhat = (row, words, lang) => [plainText(row, words, lang), otherText(row, words, lang)].filter(Boolean).join(' · ');

/* ---------- the drawing ---------- */

/** What a slab says when it is read (pointer, tap or arrow keys): floor, class, price, effective date. */
export function readingOf(section, key, {words, unit = '', effective = '', lang = 'th'} = {}) {
  const t = pick(lang), date = effective ? t(`มีผล ${dateText(effective, lang)}`, `effective ${dateText(effective, lang)}`) : '';
  if (String(key).startsWith('u:')) {
    const u = section.units.find(x => x.key === key);
    return u ? {floor: floorsText(u.low, u.high, section.names, lang), what: classText(u.cls, words, lang), price: `${num(u.price, lang)} ${unit}`, date, levels: [u.low, u.high]} : null;
  }
  const [level, i] = String(key).split(':'), row = section.rows.find(r => (r.type === 'fold' ? r.levels.includes(Number(level)) : r.level === Number(level)));
  if (!row) return null;
  if (row.type === 'fold') return {floor: floorsText(row.from, row.to, section.names, lang), what: plainWhat(row, words, lang), price: t('ไม่มีราคา', 'no price'), date: '', levels: row.levels};
  const cell = row.cells[Number(i)];
  return {floor: floorText(row.level, section.names, lang), what: cell ? classText(cell.cls, words, lang) : plainWhat(row, words, lang), price: cell ? `${num(cell.price, lang)} ${unit}` : t('ไม่มีราคา', 'no price'), date: cell ? date : '', levels: [row.level]};
}

/**
 * The drawing as HTML: a list box of slabs (one tab stop, arrow keys move) on a grid of rows. `paint(price)` gives
 * {fill, ink, plate} on the national scale. Names of buildings and floors are the list's own and stay Thai.
 */
export function sectionHTML(section, {words, paint, unit = '', effective = '', lang = 'th', selected = '', label = ''} = {}) {
  const t = pick(lang), rows = section.rows, columns = `var(--section-mark) minmax(0, 1fr)${' var(--section-lane)'.repeat(section.lanes)}`;
  const option = (key, title, cls, style, body) => `<div class="slab ${cls}${key === selected ? ' is-read' : ''}" role="option" id="slab-${esc(key.replace(':', '-'))}" data-slab="${esc(key)}" aria-selected="${key === selected}" aria-label="${esc(title)}" style="${style}">${body}</div>`;
  const words1 = r => [r.floor, r.what, r.price].join(' · ');
  const priceSpan = (v, plate) => `<b class="data-number${plate ? ' on-plate' : ''}">${num(v, lang)}</b>`;
  const laneFrom = i => { const busy = section.units.filter(u => u.first <= i && u.last >= i).map(u => u.lane); return busy.length ? Math.min(...busy) + 3 : -1; };
  const body = rows.map((r, i) => {
    const line = i + 1, level = r.type === 'fold' ? r.to : r.level;
    const mark = r.type === 'fold' ? `${floorCode(r.from, section.names)}–${floorCode(r.to, section.names)}` : floorText(r.level, section.names, lang, true);
    const area = `grid-row:${line};grid-column:2 / ${laneFrom(i)}`;
    const under = level < 0 ? ' is-under' : '';
    let cells;
    if (r.cells.length) {
      const many = r.cells.length;
      cells = `<div class="slab-row${under}${many > 3 ? ' is-many' : ''}" role="presentation" style="${area}">${r.cells.map(c => {
        const p = paint(c.price), word = many > 3 ? '' : classText(c.cls, words, lang, true);
        return option(c.key, words1(readingOf(section, c.key, {words, unit, lang})), `is-priced${c.cls.room ? '' : ' is-other'}${c.cls.main === 'balcony' ? ' is-small' : ''}`, `background:${p.fill};color:${p.ink}`, `${word ? `<span class="slab-word">${esc(word)}</span>` : ''}${priceSpan(c.price, p.plate)}`);
      }).join('')}</div>`;
    } else if (laneFrom(i) === 3 && !r.plain && r.type === 'floor' && !r.missing) cells = `<div class="slab-row${under} is-void" role="presentation" style="${area}"></div>`;
    else {
      const key = `${r.type === 'fold' ? r.to : r.level}:-`, count = r.type === 'fold' ? t(` · ${num(r.levels.length, lang)} ชั้น`, ` · ${num(r.levels.length, lang)} floors`) : '';
      cells = `<div class="slab-row${under}" role="presentation" style="${area}">${option(key, words1(readingOf(section, key, {words, unit, lang})), `is-plain${r.missing ? ' is-missing' : ''}${r.other ? ' is-elsewhere' : ''}${r.type === 'fold' ? ' is-fold' : ''}`, '', `<span class="slab-word">${esc(plainText(r, words, lang))}${count}</span>${r.other ? `<small class="slab-note">${esc(otherText(r, words, lang))}</small>` : ''}`)}</div>`;
    }
    return `<span class="slab-mark data-number${r.type === 'fold' ? ' is-fold' : ''}${under}" aria-hidden="true" style="grid-row:${line}">${esc(mark)}</span>${cells}`;
  }).join('');
  const spans = section.units.map(u => {
    const p = paint(u.price), n = Math.max(2, u.cls.storeys);
    return option(u.key, words1(readingOf(section, u.key, {words, unit, lang})), 'is-priced is-tall', `grid-row:${u.first + 1} / ${u.last + 2};grid-column:${u.lane + 3}${u.wide ? ' / -1' : ''};background:${p.fill};color:${p.ink}`, `<span class="slab-word">${t(`${n} ชั้น`, `${n} floors`)}</span>${priceSpan(u.price, p.plate)}`);
  }).join('');
  const roof = rows.findIndex(r => (r.type === 'fold' ? r.to : r.level) < LEVELS.attic), foot = section.ground > 0 ? section.ground : rows.length;
  const frame = section.lanes && foot > roof ? `<span class="section-body" aria-hidden="true" style="grid-row:${roof + 1} / ${foot + 1}"></span>` : '';
  const ground = section.ground > 0 ? `<span class="section-ground" aria-hidden="true" style="grid-row:${section.ground + 1}"><i>${t('ระดับพื้นดิน', 'Ground level')}</i></span>` : '';
  return `<div class="section-drawing${section.ground > 0 ? ' has-basement' : ''}" id="section-drawing" role="listbox" tabindex="0" aria-label="${esc(label || t('ภาพตัดขวางของอาคาร ชั้นบนสุดอยู่บน ใช้ลูกศรขึ้นลงเพื่ออ่านทีละชั้น', 'Section of the building, the top floor first; use the arrow keys to read floor by floor'))}"${selected ? ` aria-activedescendant="slab-${esc(selected.replace(':', '-'))}"` : ''} style="grid-template-columns:${columns}">${frame}${body}${spans}${ground}<div class="slab-tip" id="slab-tip" hidden></div></div>`;
}

/** The keys of a section in reading order: from the top down, the cells of a floor left to right, then its tall units. */
export const keysOf = section => section.rows.flatMap((r, i) => [...(r.cells.length ? r.cells.map(c => c.key) : r.type === 'floor' && !r.plain && !r.missing ? [] : [`${r.type === 'fold' ? r.to : r.level}:-`]), ...section.units.filter(u => u.first === i).map(u => u.key)]);

/** The section as a table (“ดูเป็นตาราง”): every floor the list names, in the drawing's order. */
export function sectionTable(section, {words, unit = '', lang = 'th'} = {}) {
  const t = pick(lang);
  const line = (floor, what, price) => `<tr><th scope="row">${esc(floor)}</th><td>${esc(what)}</td><td class="num"><span class="data-number">${price == null ? '—' : num(price, lang)}</span></td></tr>`;
  const rows = section.rows.flatMap((r, i) => [
    ...(r.type === 'fold' ? [line(floorsText(r.from, r.to, section.names, lang), plainWhat(r, words, lang), null)]
      : r.cells.length ? r.cells.map(c => line(floorText(r.level, section.names, lang), classText(c.cls, words, lang), c.price))
        : r.plain || r.missing ? [line(floorText(r.level, section.names, lang), plainWhat(r, words, lang), null)] : []),
    ...section.units.filter(u => u.first === i).map(u => line(floorsText(u.low, u.high, section.names, lang), classText(u.cls, words, lang), u.price))]);
  return `<table class="price-table section-table"><thead><tr><th scope="col">${t('ชั้น', 'Floor')}</th><th scope="col">${t('ประเภท', 'Class')}</th><th scope="col" class="num">${esc(unit)}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

/** The floor names no rule reads, with what the list prices there. */
export function unreadHTML(section, {words, unit = '', lang = 'th'} = {}) {
  if (!section.unread.length) return '';
  const t = pick(lang);
  return `<div class="section-unread"><p class="hint">${t('ชั้นที่ระบุไม่ได้: ชื่อชั้นในบัญชีอ่านเป็นลำดับชั้นไม่ได้ จึงไม่อยู่ในภาพ', 'Floors that cannot be placed: the list’s names do not say which floor, so they are not in the drawing')}</p><ul>${section.unread.map(u => `<li><span>${u.label ? keep(u.label, lang) : t('ไม่ระบุชั้น', 'no floor stated')} · ${esc(classText(u.cls, words, lang))}</span><span class="data-number">${u.price ? `${num(u.price, lang)} ${esc(unit)}` : t('ไม่มีราคา', 'no price')}</span></li>`).join('')}</ul></div>`;
}

/** The sentence over the drawing: highest and lowest price with their floors, and the difference per floor when a line fits. */
export function sectionFacts(section, {unit = '', lang = 'th'} = {}) {
  const t = pick(lang), {high, low, line, priced} = section.facts;
  if (!high) return null;
  const at = h => floorsText(h.level, h.high, section.names, lang);
  const step = line ? Math.round(line.perFloor / 10) * 10 : 0;
  return {high: {price: high.price, at: at(high)}, low: {price: low.price, at: at(low)}, priced, same: high.price === low.price,
    perFloor: step > 0 ? {step, text: t(`ชั้นสูงขึ้น 1 ชั้น แพงขึ้นราว ${num(step, lang)} ${unit}`, `One floor higher costs about ${num(step, lang)} ${unit} more`), basis: t(`คำนวณจากบัญชี ${num(line.floors, lang)} ชั้น`, `computed from ${num(line.floors, lang)} floors of the list`)} : null};
}
/** A building's name in words: "อาคาร A" · "Building A"; the only building has none. */
export const buildingText = (name, lang = 'th') => (!name ? '' : /^(?:อาคาร|ตึก|ทาวเวอร์|Tower|Building|เฟส)/i.test(name) ? name : pick(lang)(`อาคาร ${name}`, `Building ${name}`));
/** The label of a price set: its effective date, and its year for the chip. */
export const setText = (effective, lang = 'th') => (effective ? pick(lang)(`มีผล ${yearText(effective, lang)}`, `Effective ${yearText(effective, lang)}`) : pick(lang)('ไม่ระบุวันที่มีผล', 'no effective date'));
