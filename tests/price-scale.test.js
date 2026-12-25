/**
 * The one price scale of the page (js/scales.js#createPriceScale): LDS `price`, all 41 samples, the same HEX in both
 * themes, placed by the national percentile of the condominiums' medians. The same price has the same colour on a
 * province, a district, a mark, a slab of the section and a floor of the 3D building. The five national tiers
 * (ล่าง 25% … บนสุด 10%) are cut on the same list. Everything is recomputed here from data/records.json.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, ROOT} from './helpers.js';
import {percentileOf} from '../js/model.js';
import {PRICE_SCALE, COUNT_SCALE, RAMP_STEPS, RAMP_MIN_WIDTH, scaleFor, percentileX, createPriceScale, priceLegendHTML, tickLabelWidth} from '../js/scales.js';

const medians = () => load().records.records.filter(r => r.res).map(r => r.res.median).sort((a, b) => a - b);

test('LDS price: 41 samples from #F4F4DD through #74C4C2 to #216D58, frozen, one list for both themes', () => {
  assert.deepEqual([PRICE_SCALE.scaleId, PRICE_SCALE.lut.length, RAMP_STEPS], ['price', 41, 41]);
  assert.deepEqual([PRICE_SCALE.lut[0], PRICE_SCALE.lut[20], PRICE_SCALE.lut[40]], ['#F4F4DD', '#74C4C2', '#216D58']);
  assert.deepEqual(PRICE_SCALE.anchors, ['#F4F4DD', '#74C4C2', '#216D58']);
  assert.equal(new Set(PRICE_SCALE.lut).size, 41, 'no sample is used twice');
  for (const c of PRICE_SCALE.lut) assert.match(c, /^#[0-9A-F]{6}$/);
  assert.ok(Object.isFrozen(PRICE_SCALE) && Object.isFrozen(PRICE_SCALE.lut));
  assert.deepEqual(['median', 'upper', 'price'].map(m => scaleFor(m)), [PRICE_SCALE, PRICE_SCALE, PRICE_SCALE]);
  assert.deepEqual(['records', 'top'].map(m => scaleFor(m)), [COUNT_SCALE, COUNT_SCALE], 'a count is not drawn in the price colours');
  // No second list for the dark theme, no formula and no opacity on a data colour.
  const css = readFileSync(join(ROOT, 'assets/theme.css'), 'utf8') + readFileSync(join(ROOT, 'styles.css'), 'utf8');
  assert.doesNotMatch(css, /\.(?:slab|legend-mark|price-ramp)[^{]*\{[^}]*(?:opacity|filter|mix-blend)/, 'no thinning or blending of a data colour');
  const scales = readFileSync(join(ROOT, 'js/scales.js'), 'utf8');
  assert.doesNotMatch(scales, /prefers-color-scheme|data-theme|invert\(|color-mix|opacity/i, 'the scale module knows no theme and thins no colour');
});

test('the cuts and the ticks are the national percentiles of the condominiums’ medians, recomputed', () => {
  const {raw, data} = load(), list = medians(), scale = data.scale;
  assert.equal(list.length, 8423);
  assert.equal(scale.of, 8423);
  assert.deepEqual(scale.cuts, Array.from({length: 40}, (_, i) => percentileOf(list, ((i + 0.5) / 40) * 100)), '40 cuts part the 41 samples');
  assert.deepEqual(scale.ticks.map(t => [t.p, t.value]), [10, 25, 50, 75, 90, 99].map(p => [p, percentileOf(list, p)]));
  assert.deepEqual(scale.ticks.map(t => t.value), [9800, 15000, 34150, 56500, 80500, 171000]);
  assert.deepEqual([scale.lowest, scale.highest, scale.median, scale.topFrom, scale.fewBelow, scale.upperPercentile], [3050, 433500, 34150, 80500, 5, 90]);
  assert.deepEqual([scale.lowest, scale.highest], [list[0], list.at(-1)]);
  assert.deepEqual(raw.meta.price.scale.cuts, scale.cuts);
  assert.equal(scale.highestPrice, Math.max(...load().records.records.filter(r => r.res).map(r => r.res.max)), 'the highest residential price of the list');
});

test('a price takes the sample after the last cut it reaches: the same price, the same colour, everywhere', () => {
  const {data} = load(), scale = data.scale, list = medians();
  assert.equal(scale.indexOf(0), 0);
  assert.equal(scale.indexOf(scale.cuts[0] - 1), 0);
  assert.equal(scale.indexOf(scale.cuts[0]), 1, 'a price on a cut belongs to the sample above it');
  assert.equal(scale.indexOf(scale.cuts[39]), 40);
  assert.equal(scale.indexOf(10 ** 9), 40, 'the last sample is open');
  let last = -1;
  for (const v of list) { const i = scale.indexOf(v); assert.ok(i >= last); last = i; assert.equal(scale.fillOf(v), PRICE_SCALE.lut[i]); }
  assert.equal(scale.fillOf(null), '', 'no price: no colour of the scale (the page draws a neutral mark or a hatch)');
  assert.equal(scale.fillOf(undefined), '');
  // Every sample is used and none holds more than one condominium in twenty.
  const per = new Array(41).fill(0);
  for (const v of list) per[scale.indexOf(v)]++;
  assert.ok(Math.min(...per) > 0, 'all 41 samples carry condominiums');
  assert.ok(Math.max(...per) / list.length <= 0.05, `${Math.max(...per)} in the fullest sample`);
  assert.equal(scale.fillOf(34150), PRICE_SCALE.lut[scale.indexOf(34150)]);
  assert.ok(Math.abs(scale.indexOf(34150) - 20) <= 1, 'the national median stands at the middle of the scale');
});

test('the five national tiers: from the 25th, 50th, 75th and 90th percentile; every record is in the tier of its own median', () => {
  const {raw, data, records} = load(), scale = data.scale, list = medians();
  assert.deepEqual(scale.tiers.map(t => [t.id, t.from, t.value, t.th, t.en]), [['low', 0, 3050, 'ล่าง 25%', 'Lowest 25%'], ['lowmid', 25, 15000, 'กลางล่าง', 'Lower middle'], ['upmid', 50, 34150, 'กลางบน', 'Upper middle'],
    ['high', 75, 56500, 'บน 25%', 'Upper 25%'], ['top', 90, 80500, 'บนสุด 10%', 'Top 10%']]);
  assert.deepEqual(scale.tiers.slice(1).map(t => t.value), [25, 50, 75, 90].map(p => percentileOf(list, p)));
  assert.deepEqual([14999, 15000, 34149, 34150, 56499, 56500, 80499, 80500, 433500].map(v => scale.tierOf(v)), [0, 1, 1, 2, 2, 3, 3, 4, 4], 'a tier starts at its own first price');
  const count = [0, 0, 0, 0, 0];
  let holding = 0;
  for (const r of records.records) {
    if (!r.res) { assert.equal(r.tier, null); continue; }
    assert.equal(r.tier, scale.tierOf(r.res.median), r.id);
    assert.equal(r.maxTier, scale.tierOf(r.res.max), r.id);
    count[r.tier]++;
    if (r.res.max >= scale.topFrom) holding++;
  }
  assert.deepEqual(count, [2072, 2134, 2111, 1260, 846]);
  assert.deepEqual(count, raw.meta.counts.price.tiers);
  assert.deepEqual([holding, raw.meta.counts.price.holdingTop], [1048, 1048], 'condominiums that hold a unit in the top tier, whatever their own median');
  // The colour that stands for a tier in a strip is the sample at the middle of its band.
  assert.deepEqual([0, 1, 2, 3, 4].map(k => PRICE_SCALE.lut.indexOf(scale.tierFill(k))), [5, 15, 25, 33, 38]);
});

test('the legend: all 41 samples in order, baht ticks at P10, P25, P50, P75, P90 and P99 that never touch on a phone', () => {
  const {data} = load(), scale = data.scale;
  assert.deepEqual([percentileX(0), percentileX(100)], [0.5 / 41, 40.5 / 41]);
  const html = priceLegendHTML(scale, {lang: 'th', unit: 'บาท/ตร.ม.'});
  assert.deepEqual([...html.matchAll(/<i style="background:(#[0-9A-F]{6})" data-step="(\d+)"><\/i>/g)].map(m => m[1]), [...PRICE_SCALE.lut]);
  const ticks = [...html.matchAll(/class="ramp-tick price-tick([^"]*)" data-p="(\d+)" style="left:([\d.]+)%">([\d,]+)</g)].map(m => ({low: / is-low/.test(m[1]), p: Number(m[2]), left: Number(m[3]), label: m[4]}));
  assert.deepEqual(ticks.map(t => [t.p, t.label]), [[10, '9,800'], [25, '15,000'], [50, '34,150'], [75, '56,500'], [90, '80,500'], [99, '171,000']]);
  for (const t of ticks) assert.ok(Math.abs(t.left - percentileX(t.p) * 100) < 0.01, 'a tick stands at its own percentile');
  // Two rows; on each, the labels keep 5 px between them at the legend's own width (labels are centred on their tick; the
  // last ends 8 px after it). The price legend is wider than a count's because its six labels are prices.
  const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
  const width = Number(css.match(/\.legend-ramp\.price-ramp \{ width: (\d+)px;/)[1]) - 2, glyph = 12 / 11;
  assert.ok(width + 2 >= RAMP_MIN_WIDTH && width + 2 <= 345, 'it fits a 393 px phone beside the page margins');
  assert.match(css, /\.price-tick\.is-end \{ transform: translateX\(calc\(-100% \+ 8px\)\); \}/);
  for (const row of [ticks.filter(t => !t.low), ticks.filter(t => t.low)]) {
    assert.equal(row.length, 3);
    const box = row.map(t => { const x = (t.left / 100) * width, w = tickLabelWidth(t.label) * glyph; return t === ticks.at(-1) ? [x + 8 - w, x + 8] : [x - w / 2, x + w / 2]; });
    for (let i = 1; i < box.length; i++) assert.ok(box[i][0] - box[i - 1][1] >= 5, `${row[i - 1].label} and ${row[i].label} keep apart`);
    assert.ok(box[0][0] >= -2 && box.at(-1)[1] <= width + 10, 'no label leaves the legend');
  }
  assert.match(html, /role="img" aria-label="41 ระดับสีตามอันดับราคาทั้งประเทศ บาท\/ตร\.ม\.: คอนโด 10% มีราคาไม่เกิน 9,800 /);
  assert.match(priceLegendHTML(scale, {lang: 'en', unit: 'baht/sq m'}), /aria-label="41 colour levels by national percentile, baht\/sq m: 10% of condominiums are at or below 9,800, /);
  assert.equal(priceLegendHTML(null), '');
});

test('a data file without a whole scale is refused', () => {
  const {raw} = load(), price = raw.meta.price;
  assert.throws(() => createPriceScale(null), /Invalid price scale/);
  assert.throws(() => createPriceScale({...price, scale: {...price.scale, cuts: price.scale.cuts.slice(1)}}), /Invalid price scale/, '39 cuts');
  assert.throws(() => createPriceScale({...price, scale: {...price.scale, cuts: [...price.scale.cuts].reverse()}}), /Invalid price scale/, 'cuts out of order');
  assert.throws(() => createPriceScale({...price, tiers: price.tiers.slice(0, 4)}), /Invalid price scale/, 'four tiers');
});
