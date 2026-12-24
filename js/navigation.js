/**
 * This demo's navigation on the shared header code: the titles of its controls and its pictogram subset. The
 * nav-7 glyphs and the help dialog are js/shell/navigation.js, the dataset picker js/shell/header.js
 * (citymeter-shell: edit those in every repository at once, js/shell/manifest.json).
 */
import {installNavigation, NAV_GLYPHS, NAV_ICON_CONTRACT} from './shell/navigation.js';
import {installHeader} from './shell/header.js';

export {NAV_GLYPHS, NAV_ICON_CONTRACT};

/**
 * Metric-tile pictograms (the family's test exception to LDS nav-7, approved for the Luxury Brands demo and carried by
 * every demo since; the subset of CityMETER · School 0.6.0, built from the same source font with
 * scripts/build-pictogram-font.py and copied unchanged; to be registered in LDS if it proves itself). Same family and
 * axes as nav-7, a separate subset so the approved nav-7 bytes stay unchanged. Glyph → meaning in Condominium:
 * dataset (database) = รายการในบัญชีราคาประเมิน and the dataset of the provenance line · programme (menu_book) = ผ่านเกณฑ์นับ
 * ของทะเบียนวิจัย and the status of a record · tutor (edit_note) = รอตรวจ · area (map) = เขต/อำเภอ, แขวง/ตำบล and the boundary
 * of the provenance line · province (location_city) = จังหวัด · segment (category) = การใช้ตามบัญชี · building (apartment)
 * = รายการ and จำนวนอาคาร · level (stairs) = จำนวนชั้น · fee (payments) = ราคาประเมิน · date (event) = วันประกาศ วันที่มีผล and
 * the yearly context · maps (location_on) = จุดอ้างอิง · ai (auto_awesome) = ผลค้นหา and ถาม Google AI · compare
 * (compare_arrows) = สัดส่วน · rank (leaderboard) = อันดับ. The other glyphs of the subset are not used. The `quality`
 * glyph (verified) is never used: nothing on this page is verified. No star glyph: it would read as a rating.
 */
export const PICTOGRAM_CONTRACT = Object.freeze({
  family: 'LDS Material Symbols Rounded Pictogram',
  file: 'assets/icons/material-pictogram-300.woff2', bytes: 4892,
  sha256: '0c18b9ac3583748ff54cc3f5370edf47b3c0331b92629a26d3a2748cc65ea060',
  manifest: 'assets/icons/material-pictogram-300.json',
  axes: Object.freeze({FILL: 0, wght: 300, GRAD: 0, opsz: 24}),
  glyphs: Object.freeze({area: '\uE55B', province: '\uE7F1', segment: '\uE72C', ai: '\uE65F', streetview: '\uE56E', maps: '\uE0C8', building: '\uEA40',
    school: '\uE80C', students: '\uF233', teacher: '\uEAF0', classroom: '\uEB4F', level: '\uF1A9', fee: '\uEF63', quality: '\uEF76',
    programme: '\uEA19', history: '\uE8E5', aff: '\uE97A', closed: '\uE615', rail: '\uE570', compare: '\uE915',
    sea: '\uE176', elevation: '\uE564', relief: '\uEA16', forest: '\uEA99',
    rank: '\uF20C', date: '\uE878', distance: '\uE41C', construction: '\uEA3C', dataset: '\uF20E',
    learning: '\uE666', tutor: '\uE745', language: '\uE8E2', arts: '\uE40A', child: '\uEB41'}),
  status: 'test exception to LDS nav-7 (owner 2026-10-22; action and building glyphs 2026-10-29; terrain glyphs 2026-11-01; rank, date, distance, construction and dataset glyphs 2026-11-01 for short copy; school glyphs 2026-11-05; learning glyphs 2026-11-06)',
  fallback: 'Text labels carry the meaning; pictograms stay hidden until the font has loaded.',
});
const TITLES = {
  'fit-map': 'ปรับแผนที่ให้เห็นสิ่งที่เลือกหรือจังหวัดที่โฟกัส',
  'country-map': 'ดูทั้งประเทศ ทุกจังหวัดเท่ากัน',
  'toggle-3d': 'สลับ 3 มิติ / 2 มิติ',
  'toggle-neighborhoods': 'แสดงหรือซ่อนสีและขอบจังหวัด',
  'close-mobile-panel': 'กลับไปแผนที่',
  'sheet-back': 'กลับไปหน้าก่อน',
  'mobile-panel': 'เปิดแผงข้อมูลและตัวกรอง',
  'open-help': 'เปิดวิธีใช้',
  'open-help-sheet': 'เปิดวิธีใช้',
  'toggle-insights': 'เปิดหรือย่อกราฟเปรียบเทียบ',
  'open-table': 'เปิดตารางรายการตามตัวกรอง',
  'toggle-table': 'ปิดตารางและกลับไปแผนที่',
  'search': 'ค้นหาชื่ออาคารชุด แขวง ตำบล อำเภอ หรือจังหวัด',
  'status': 'ดูเฉพาะรายการสถานะนี้',
  'type': 'ดูเฉพาะรายการที่บัญชีระบุการใช้นี้',
  'province': 'กรองตามจังหวัด',
  'prev-page': 'ดูหน้าก่อนหน้าของตาราง',
  'next-page': 'ดูหน้าถัดไปของตาราง',
  'tab-provinces': 'เปรียบเทียบรายการของแต่ละจังหวัด',
  'tab-types': 'เปรียบเทียบตามการใช้ที่บัญชีระบุ',
  'tab-districts': 'เปรียบเทียบเขตและอำเภอ',
};

if (typeof document !== 'undefined') {
  installNavigation({titles: TITLES, pictogramProbe: PICTOGRAM_CONTRACT.glyphs.area});
  installHeader();
}
