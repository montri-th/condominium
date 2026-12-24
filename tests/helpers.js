/** Shared loaders for the node tests (data files are read once per process). */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {decodeDataset, decodeRecords, setProvinces} from '../js/model.js';
import {buildAreaIndex} from '../js/areas.js';
import {decodeRecordPoints} from '../js/record-points.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = new Map();
export const readJSON = path => { if (!cache.has(path)) cache.set(path, JSON.parse(readFileSync(join(ROOT, path), 'utf8'))); return cache.get(path); };
export const readBytes = path => readFileSync(join(ROOT, path));
export const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

let loaded = null;
/** The shipped data set, decoded exactly as the browser does (the optional files too). */
export function load() {
  if (!loaded) {
    const indexJSON = readJSON('data/area-index.json'), provincesGeo = readJSON('data/provinces.geojson');
    setProvinces(indexJSON.provinces);
    const index = buildAreaIndex(indexJSON);
    const raw = readJSON('data/condos.json');
    const data = decodeDataset(raw, index);
    const recordsRaw = readJSON('data/records.json');
    const records = decodeRecords(recordsRaw, data);
    // The reference point of the records that have a drawn one (data/record-points.json), attached as the browser does.
    const pointsRaw = readJSON('data/record-points.json');
    const points = decodeRecordPoints(pointsRaw, records);
    loaded = {raw, data, index, indexJSON, provincesGeo, recordsRaw, records, pointsRaw, points, report: readJSON('data/build-report.json')};
  }
  return loaded;
}
/** The visible text of an HTML string. */
export const textOf = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
