/**
 * Floor names of the appraisal list (scripts/floor_labels.py): the builder reads each name into levels — 12A = 12.5, the
 * ground floor = 0.5, a mezzanine = n + 0.5, basements negative, the roof = 900, ranges and lists expanded — and leaves a
 * name it cannot place as it is written (the page lists it under the section, never dropped and never guessed). The worked
 * cases live beside the reader and run in Python; here they are run, and the levels the page draws are held to the same
 * numbers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, readJSON, ROOT} from './helpers.js';
import {floorCode, floorText, sectionsOf, shardOf} from '../js/section.js';

const python = spawnSync('python3', ['-I', 'scripts/floor_labels.py'], {cwd: ROOT, encoding: 'utf8'});

test('the worked cases of the floor-name reader all read as they should', {skip: python.error ? 'python3 is not on this machine' : false}, () => {
  assert.equal(python.status, 0, `${python.stdout}${python.stderr}`);
  const out = JSON.parse(python.stdout);
  assert.deepEqual(out.wrong, []);
  assert.ok(out.cases >= 44, `${out.cases} cases`);
});

test('the cases cover the forms the list writes: 12A, ranges over a missing 13, mezzanines, basements, parking floors, the roof, slips', () => {
  const src = readFileSync(join(ROOT, 'scripts/floor_labels.py'), 'utf8');
  const cases = src.slice(src.indexOf('CASES = ['), src.indexOf('def check'));
  for (const form of ["'12A', [12.5]", "'แอล12', [12]", "'19ลอย', [19.5]", "'7,7.5', [7, 7.5]", "'Ground', [0.5]", "'ต่ำกว่าพื้น,เสมอพื้น,1,2', [-1, 0.5, 1, 2]", "'Podium', [5]", "'1,2,ดาดฟ้า', [1, 2, 900]",
    "(['12A', '14'], '11-14', [11, 12, 12.5, 14]", "(['13', '12A'], '12-14', [12, 13, 14]", "(['1', '2', '3', 'P1'], 'P1', [-1]", "(['P2-P4', '5', '6'], 'P2-P4', [2, 3, 4]", "(['29', '30'], '315', [], '', False)", "'ชั้นสระว่ายน้ำ', [], '', False"]) {
    assert.ok(cases.includes(form), `a worked case for ${form}`);
  }
  // No unit or house number of the list stands in the cases: the two that show the form are made up.
  assert.deepEqual(cases.match(/\d+\/\d+/g), ['999/1', '999/2']);
  // The numbers the reader gives the special floors are the ones the drawing words.
  assert.match(src, /^ROOF, ATTIC, GROUND, MEZZANINE = 900\.0, 890\.0, 0\.5, 1\.5$/m);
  assert.deepEqual([floorText(900), floorText(890), floorText(0.5), floorText(1.5), floorCode(12.5), floorCode(19.5), floorCode(-1)], ['ดาดฟ้า', 'ชั้นใต้หลังคา', 'ชั้นล่าง', 'ชั้นลอย', '12A', '19½', 'B1']);
});

test('the names no rule reads stay in the files as written: 27 names on 95 records, each with what the list prices there', () => {
  const {raw, records, report} = load();
  const names = new Map();
  for (const r of records.records) {
    for (const set of sectionsOf(readJSON(`data/floors/${shardOf(r.id)}.json`), r.id).slice(0, 1)) for (const b of set.buildings) for (const u of b.unread) {
      assert.ok(typeof u.label === 'string' && u.label.trim() === u.label, `${r.id}: an unread name is kept as text ('' = the row states no floor)`);
      assert.ok(u.price === null || u.price > 0, `${r.id}: its price is a price or none, never 0`);
      names.set(u.label, (names.get(u.label) || 0) + 1);
    }
  }
  assert.deepEqual([names.size, raw.meta.counts.floors.unread.names, raw.meta.counts.floors.unread.records], [27, 27, 95]);
  assert.ok(names.has(''), 'a row without a floor name is one of them: the page words it “ไม่ระบุชั้น”');
  assert.ok(['315', '126', '90'].every(n => names.has(n)), 'a number no building of that height has is a slip of the list, not a floor');
  for (const id of report.examples.unreadFloorNames) assert.ok(records.byId.get(id), 'the build report names records to open');
  // Placed floors are numbers the drawing can order; none is a name.
  const shard = readJSON('data/floors/00.json');
  for (const sets of Object.values(shard.records)) for (const [, buildings] of sets) for (const [, levels] of buildings) for (const [level] of levels) assert.ok(Number.isFinite(level) && level * 2 === Math.round(level * 2), 'whole and half levels only');
});
