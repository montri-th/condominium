# CityMETER Condominium — data method

Release 0.1.0 · 2026-12-25 · data read 2026-12-24 · `data/condos.json` `meta` carries every figure below.

**สรุปภาษาไทย.** หน้านี้แสดง **รายการในบัญชีราคาประเมินห้องชุดของกรมธนารักษ์** ตามที่ CityMETER เก็บ หนึ่งรายการคือหนึ่งรหัสรายการ ไม่ใช่หนึ่งโครงการ และไม่ใช่จำนวนอาคารชุดที่สำรวจในพื้นที่จริง มี **8,559 รายการ** ในจำนวนนี้ **8,060 รายการผ่านเกณฑ์นับของทะเบียนวิจัย** และ **499 รายการรอตรวจ** (พื้นที่ขัดแย้ง 286 · ยังไม่อยู่ในรายการรายพื้นที่ที่ทะเบียนวิจัยอ่าน 213) หน้านี้แสดงทุกรายการพร้อมสถานะ รวมรายการที่ยังตรวจไม่เสร็จและจุดอ้างอิงที่ยังไม่ยืนยันตำแหน่ง **ตามที่เจ้าของขอ** ตัวเลข 8,060 ดูได้ด้วยตัวกรองสถานะ ราคาที่แสดงคือราคาประเมินทางราชการ เป็นบาทต่อตารางเมตร พร้อมวันประกาศและวันที่มีผล ไม่ใช่ราคาตลาด

## 1. Sources

| Source | What is read | Read | Identity |
|---|---|---|---|
| Research master “CityMETER Condominium Thailand — Research Master” (dataset registry `research.TH.condominium`, group Land) | Three tabs: `07_PRODUCTION` (8,346 rows: one per appraisal record id the register read from CityMETER's area listings, with its area, its area status, its point status and its second point check), `19_POINT_QUEUE` (273 rows: the ids whose point is under review), `MCP_SPATIAL_POLICY` (the count rule). No tab of internal analysis is read. | 2026-12-24 | one export, SHA-256 `849d32bde89ae6ea954c0ed987c204ae1352273f23cf27b9f702303e6635aedb` |
| The appraisal export: the Treasury Department's official appraisal prices of condominium units, as CityMETER's condominium dataset holds them | 246,397 rows (one per record × building × floor × effective date) of 8,559 record ids: name, the list's own district and province, use, building and floor counts, announcement and effective dates, prices, and the point the list holds for the record id | 2026-12-24 | SHA-256 `4cb9a6a84010e46bf6caef12b7be5cf83a4798c0ed2bf313495ee7f9526add6a` |
| The family's frames (`data/area-index.json`, `data/provinces.geojson`) | province and district codes, Thai and English names, province outlines for the country view | as the family carries them | taken from `montri-th/housingestate` at commit `f7e08ebf56b3a3b0732e091d70c994db0bc537c0` (`meta.frames`) |
| CityMETER · Administrative Area (read by the page at run time, by relative URL) | condominiums registered by year (Department of Lands) and people in the civil register by month | the dates each file states | §9 |

Neither the master nor the appraisal export is in this repository. A source is named by its title, tab, read date and SHA-256, never by a link.

## 2. The unit, the count rule and both numbers

- **Unit.** One appraisal record id of the appraisal list (`meta.countRule.metricId` `condo_appraisal_record_ids`). A record is not a project: one project may be registered as several condominiums and hold several ids. The page's noun is “รายการในบัญชีราคาประเมิน” / “record in the appraisal list”.
- **The register's count rule** (`MCP_SPATIAL_POLICY`, kept verbatim in `meta.countRule`): distinct record ids, counted in the area CityMETER shows the condominium appraisal in, leaving out the ids with an area conflict.
- **N = 8,559** records: every id of the appraisal export.
- **M = 8,060** pass the count rule: the register's area status is “claim of the provider's scope, conflict screening pending”. Passing the rule therefore means that no area conflict has been found so far; it is not a confirmation of the record. The register's own catalogue marks the same 8,060 rows (`meta.countRule.catalogCheck`).
- **499 wait for a check**, by reason:
  - **286 area conflict** — ids of the register (8,346 − 8,060) whose area statements conflict: the area the appraisal map shows the record in against the name and the list's own labels. For 242 of them the two statements name different provinces.
  - **213 not in the area listings** — ids of the appraisal export (8,559 − 8,346) that the area listings the register read do not hold. The register has no row for them.
- Why three numbers: the appraisal export has 8,559 ids; the register read 8,346 of them from the area listings; its count rule keeps 8,060.

**What the page shows.** At the owner's request the default view shows every record (N), each labelled with its status and the reason, and every total gives both numbers: N records · M that pass the count rule. Area totals, map colours and the first finding use all records. The status filter gives the 8,060, the 499, or each reason. No record is called open, operating, verified or current: a record is an entry of a price list.

No row is marked by the register as a duplicate or as a component of another, and every record has a province: no “province not stated” group exists in this release. No source of this master is recorded as closed to outside use, and no row is withheld.

## 3. Areas

Every record is shown in exactly one province and one district.

- **A record that passes the count rule** is shown where CityMETER's appraisal map shows it: the subdistrict code of `07_PRODUCTION` (its first four digits are the district, its first two the province). This is the area of the count rule.
- **A record that waits** is shown in the district and province the appraisal list itself states for it (the export's own labels, matched to the area index by the exact official name; all 499 resolve). The register's area for an area-conflict record comes from the point it holds, so it is not used to place the record; it is shown beside the list's statement on the record.
- The record's panel names the basis of its area and, where they differ, the other statement. Among the 8,060 the list's province differs from the map's for 17 records and the list's district for 187; they stay in the area of the count rule and the difference is shown.
- Boundaries are CityMETER's administrative frames, for navigation and aggregation — not an official boundary certificate.

Area sizes are not shown in this release; a later one that adds them gives them in ไร่ or ตร.กม. for Thai readers.

## 4. Reference points

The point drawn for a record is **the point the appraisal export records for that record id itself** (for the 8,163 ids whose point the register also holds, the two are within 50 m).

The register has **selected no point for publication**: its spatial policy lists no coordinate field, the role of every point it holds is “candidate link”, its status for them is “observed in the provider's tile, not an independent site confirmation”, and it records no licence for redistributing the geometry. **At the owner's request the page draws the points all the same**, each with the cue of a position that is **not verified**: a ring without a centre dot (the dot is the mark of a verified position; this data has none) and the words “ตำแหน่งยังไม่ยืนยัน / position not verified” in the legend, on the record and in the provenance line.

| Records | Drawn | Why |
|---|---|---|
| 7,950 | yes, not verified | 7,932 that pass the count rule (7,805 observed in the provider's tile; 127 with no unambiguous point in the register, whose point comes from the appraisal export) and 18 not in the area listings |
| 286 | no | the register holds the area of every area-conflict record |
| 42 | no | the register holds the point: duplicate name, several candidate points or a floor disagreement |
| 80 | no | the register's point queue (79) or second check (1) finds the point's province in conflict |
| 3 | no | the register's second check: no point can be linked yet |
| 19 | no | the point lies more than 2 km outside the province the appraisal list states (3 that pass the count rule, 16 not in the area listings) |
| 179 | no | the appraisal export holds no point (all not in the area listings) |

A record without a drawn point stays in its area totals and lists.

**What kind of point.** None of the points is the centre of an administrative area standing in for a building. The 7,950 drawn records stand on 5,566 points: 4,436 hold one record; 1,130 are shared by 3,514 records (the largest by 36). A shared point is drawn once, with the number of records it holds, as a shared reference — often the buildings or phases of one project registered as separate condominiums — and never as the position of each record. For 1,111 shared points (3,422 records) every record names the same district in the list; 19 points (92 records) are shared across districts of the list. A point is never an entrance, a sales office or a unit.

## 5. Use groups

The appraisal list writes a use label on each record. The page groups the labels by explicit lists (`meta.groups[].uses`), never by a keyword:

| Group | Records | Pass the count rule |
|---|---|---|
| Residential | 5,661 | 5,274 |
| Resort residential | 600 | 584 |
| Residential with commercial or office | 1,661 | 1,652 |
| No residential part | 127 | 124 |
| Use not stated | 510 | 426 |

## 6. Appraisal prices and dates

- A price is the **Treasury Department's official appraisal in baht per square metre** (บาทต่อตารางเมตร). It is never a market price, an asking price or a transaction, and the page never calls it one.
- Each record carries one **announcement date** (the appraisal round) and its price rows under up to four **effective dates**. The set of the latest effective date is shown first; the sets of earlier effective dates are listed on the record under their own date, as the list states them, and are **never read as a trend**. This dataset therefore has no series of its own.
- Classes are kept apart: residential units, commercial or office or factory units, private parking. Nothing is averaged across classes. A row without a price or priced 0 enters no range.
- An area's figure is the **median of the records' own medians** for residential units (latest set), shown only from 5 records up, with n and the range of the announcement dates beside it; below 5 the median is left out, never estimated.
- 8,423 records carry a residential price (7,936 of those that pass the count rule); 6,019 carry at least one earlier set. 539 records have no announcement date and 7 no effective date: they are shown as “not stated”. For 595 records the latest effective date is earlier than the announcement date; both dates are shown as the list states them.
- A missing building or floor count is shown as missing, never as zero.

## 7. The first finding

The share of the records held by the provinces with the most of them (at most three; a tie is never cut, and not every province that holds records is named), with numerator and denominator: 5,559 of 8,559 records (65%) are in Bangkok, Chon Buri and Samut Prakan. In a province, the same for its districts. The appraisal list holds no record in 26 provinces: a measured zero of this list, never “no condominium”.

## 8. Colour and marks

LDS 0.9.7: the `count` scale with all 41 samples, the same HEX in the light and the dark theme, by rank among the provinces with a record; zero has its own outline. Use groups take a categorical series with a shape cue. Status is told by words and by the outline of its chip (solid: passes; dashed: waits), never by colour alone. Reference points are neutral rings, not a data colour.

## 9. The area's context over time

Two readings published by CityMETER · Administrative Area are read by relative URL and shown under their own headings as the area's context. They are another register and another unit than the appraisal records and are never added to them.

- **Condominiums registered by year** (`../administrativearea/data/trend/condo-registrations.json`): condominiums registered with the Department of Lands, by the registration date and the province on the department's page for each condominium; the country and the 77 provinces, 1980–2024 (2025 is not yet complete in the file and is not drawn). A district reads its province's line.
- **People in the civil register by month** (`../administrativearea/data/trend/population-pack/<CODE>.json`): the country, the province and the district.

Each reading names its source and the day it was read in the view's provenance line. Where the registrations file shows no condominium registered in a province in which this list holds records, the view says that the two sources disagree and that the cause has not been checked.

## 10. Not published

The street address; the second, unclassified name field of the appraisal base; building and floor labels; internal area ids; the price percentiles the register copied (they mix every class and set); every source and tile address of the register; the research coordinates and review notes of the point queue; every tab of internal analysis (brand profiles, offers, resident opportunity, resident and retail links, review evidence and samples). No telephone number, e-mail address, personal name or researcher note is in any file.

## 11. What the data cannot say

- A record is an entry of an appraisal price list: it does not establish that a building is complete, occupied, on sale or still registered.
- The count is not the number of condominium projects, buildings or units in an area, and not a market size.
- A reference point is not a verified position.
- An appraisal price is not a market price, and presence is not sales, footfall, income or demand.
- Coverage is what the appraisal export holds on the day it was read.

## 12. Rebuild

```
python3 -I scripts/build-data.py --master <export of the research master> --master-sha256 <its SHA-256> \
  --appraisal <the appraisal export> --appraisal-sha256 <its SHA-256> \
  --family <checkout of montri-th/housingestate at the pinned commit> --family-commit <that commit> \
  --read-on <YYYY-MM-DD>
```

What is read from each tab and column is declared in `scripts/dataset.json`. The builder stops when a SHA-256 does not match, when an id of the register is missing from the export, or when a waiting record's district label does not resolve; `data/build-report.json` records the counts and example ids for the research sheet.
