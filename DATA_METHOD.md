# CityMETER Condominium — data method

Release 0.3.3 · 2027-01-01 · data read 2026-12-24 (buildings on the base map read 2026-12-25; the whole study read against other evidence on 2026-12-31, 3 records looked at one by one on 2026-12-30) · `data/condos.json` `meta` carries every figure below.

**สรุปภาษาไทย.** หน้านี้แสดง **รายการในบัญชีราคาประเมินห้องชุดของกรมธนารักษ์** ตามที่ CityMETER เก็บ หนึ่งรายการคือหนึ่งรหัสรายการ ไม่ใช่หนึ่งโครงการ และไม่ใช่จำนวนอาคารชุดที่สำรวจในพื้นที่จริง มี **8,559 รายการ** ในจำนวนนี้ **8,060 รายการนับเข้าเขตหรืออำเภอแล้ว** และ **499 รายการรอตรวจพื้นที่** (พื้นที่ขัดแย้ง 286 · ยังไม่อยู่ในรายการรายพื้นที่ที่ทะเบียนวิจัยอ่าน 213) หน้านี้แสดงทุกรายการพร้อมสถานะ รวมรายการที่ยังตรวจไม่เสร็จและจุดอ้างอิงที่ยังไม่ยืนยันตำแหน่ง **ตามที่เจ้าของขอ** ตัวเลข 8,060 ดูได้ด้วยตัวกรองสถานะ ราคาที่แสดงคือราคาประเมินทางราชการ เป็นบาทต่อตารางเมตร พร้อมวันประกาศและวันที่มีผล ไม่ใช่ราคาตลาด

**รุ่น 0.2.0 เริ่มจากราคา.** แผนที่ใช้สเกลราคาเดียวทั้งประเทศ (LDS `price` 41 ระดับ วางตามอันดับราคาของคอนโดทั้งประเทศ) ราคาเท่ากันจึงสีเดียวกันทุกที่ ทั้งจังหวัด เขต·อำเภอ แขวง·ตำบล จุด ชั้นในภาพตัดขวาง และชั้นบนอาคาร 3 มิติ ทุกตัวเลขมีจำนวนคอนโดที่ใช้คำนวณกำกับ พื้นที่ที่มีราคาน้อยกว่า 5 แห่งใช้เส้นประและเขียนว่า “จาก N แห่ง” หน้านี้อ่านให้ไกลกว่าค่ากลาง: ระดับบนของพื้นที่ การกระจายตาม 5 ระดับราคาของประเทศ และพื้นที่ที่ค่ากลางต่ำแต่มีห้องระดับบนสุด ทุกข้อสรุปติดป้าย **อนุมาน** และบอกตัวแทนที่ใช้: ราคาประเมินของรัฐ ใช้แทนระดับราคาที่อยู่อาศัย ไม่ใช่รายได้ของผู้อยู่ แต่ละรายการมีราคาทีละชั้นตามที่บัญชีเขียน และผูกกับอาคารบนแผนที่เฉพาะเมื่อจับคู่ได้ชัดพอ

## 1. Sources

| Source | What is read | Read | Identity |
|---|---|---|---|
| Research master “CityMETER Condominium Thailand — Research Master” (dataset registry `research.TH.condominium`, group Land) | Three tabs: `07_PRODUCTION` (8,346 rows: one per appraisal record id the register read from CityMETER's area listings, with its area, its area status, its point status and its second point check), `19_POINT_QUEUE` (273 rows: the ids whose point is under review), `MCP_SPATIAL_POLICY` (the count rule). No tab of internal analysis is read. | 2026-12-24 | one export, SHA-256 `849d32bde89ae6ea954c0ed987c204ae1352273f23cf27b9f702303e6635aedb` |
| The appraisal export: the Treasury Department's official appraisal prices of condominium units, as CityMETER's condominium dataset holds them | 246,397 rows (one per record × building × floor × effective date) of 8,559 record ids: name, the list's own district and province, use, building and floor counts, announcement and effective dates, prices, and the point the list holds for the record id | 2026-12-24 | SHA-256 `4cb9a6a84010e46bf6caef12b7be5cf83a4798c0ed2bf313495ee7f9526add6a` |
| The same master, tab `16_PLACE_HISTORY_DOL_CONDO` | 21,536 rows of the Department of Lands' pages of registered condominiums: name, district, province, units. Used for the number of units of a record only (§8) | 2026-12-17 (the tab's own read date) | the same export |
| The building study | one row per record it matched to a building of the base map (7,367 rows): the method, the probability, one interior point per building, the distance from the list's point. Base map: OpenStreetMap through OpenFreeMap and the national extract of 24 December 2026 (names), and CityMETER Building V4 (§4) | 2026-12-25 | SHA-256 `f06ad347cbfc537da31df4fe6ed2f9536e55812dd02cb5649e25ff632a6aeeba` |
| The family's frames (`data/area-index.json`, `data/provinces.geojson`) | province and district codes, Thai and English names, province outlines for the country view | as the family carries them | taken from `montri-th/housingestate` at commit `f7e08ebf56b3a3b0732e091d70c994db0bc537c0` (`meta.frames`) |
| CityMETER · Administrative Area (read by the page at run time, by relative URL) | condominiums registered by year and by report month (Department of Lands) and people in the civil register by month | the dates each file states | §13 |
| CityMETER · Administrative Area, outlines (read by the page at run time, by relative URL) | the outlines of a province's districts and subdistricts (`../administrativearea/data/subdistricts/<CODE>.json`, format `citymeter-subdistricts/1`), through the family's shared module `js/shell/subareas.js` | as that demo carries them (its files name their own source and date) | §3 Subdistricts, §11 |

Neither the master, the appraisal export nor the building study is in this repository. A source is named by its title, tab, read date and SHA-256, never by a link.

## 2. The unit, the count rule and both numbers

- **Unit.** One appraisal record id of the appraisal list (`meta.countRule.metricId` `condo_appraisal_record_ids`). A record is not a project: one project may be registered as several condominiums and hold several ids. The page's noun is “รายการในบัญชีราคาประเมิน” / “record in the appraisal list”.
- **The register's count rule** (`MCP_SPATIAL_POLICY`, kept verbatim in `meta.countRule`): distinct record ids, counted in the area CityMETER shows the condominium appraisal in, leaving out the ids with an area conflict.
- **N = 8,559** records: every id of the appraisal export.
- **M = 8,060** pass the count rule: the register's area status is “claim of the provider's scope, conflict screening pending”. Passing the rule therefore means that no area conflict has been found so far; it is not a confirmation of the record. The register's own catalogue marks the same 8,060 rows (`meta.countRule.catalogCheck`).
- **499 wait for a check**, by reason:
  - **286 area conflict** — ids of the register (8,346 − 8,060) whose area statements conflict: the area the appraisal map shows the record in against the name and the list's own labels. For 242 of them the two statements name different provinces.
  - **213 not in the area listings** — ids of the appraisal export (8,559 − 8,346) that the area listings the register read do not hold. The register has no row for them.
- Why three numbers: the appraisal export has 8,559 ids; the register read 8,346 of them from the area listings; its count rule keeps 8,060.

**What the page shows.** At the owner's request the default view shows every record (N), each labelled with its status and the reason, and every total gives both numbers: N records · M that pass the count rule. Area totals, map colours and the first finding use all records; a figure about prices counts the records that carry a residential price (8,423; the page's word is “แห่ง”) and says that number beside it. The status filter gives the 8,060, the 499, or each reason. No record is called open, operating, verified or current: a record is an entry of a price list.

No row is marked by the register as a duplicate or as a component of another, and every record has a province: no “province not stated” group exists in this release. No source of this master is recorded as closed to outside use, and no row is withheld.

## 3. Areas

Every record is shown in exactly one province and one district.

- **A record that passes the count rule** is shown where CityMETER's appraisal map shows it: the subdistrict code of `07_PRODUCTION` (its first four digits are the district, its first two the province). This is the area of the count rule. One exception, below: the appraisal list names another district.
- **A record that waits** is shown in the district and province the appraisal list itself states for it (the export's own labels, matched to the area index by the exact official name; all 499 resolve). The register's area for an area-conflict record comes from the point it holds, so it is not used to place the record; it is shown beside the list's statement on the record.
- **A counted record whose list names another district.** For 187 of the 8,060 the two area statements name different districts: the register's code, which comes from a point nobody has verified, and the appraisal list's own label (17 of them name another province too). Such a record stands in the district and province the list states, because the list is what prices it. It has no subdistrict, no pin (the point is held: “the appraisal list names another district than the one the point stands in”) and therefore no 3D building, and its panel shows both statements. It still passes the register's count rule, so the totals stay 8,559 · 8,060 · 499. Example: a condominium named after Sukhumvit 52 stands in เขตพระโขนง, not in แขวงปทุมวัน. Evidence that the list's label is the better statement: points shared by records of several list districts went from 19 places (92 records) to 0, and the name and district join with the land register (§8) found 19 more registrations (3,658 → 3,677). It is not a verification: the research sheet keeps the 187 to be checked.
- The record's panel names the basis of its area and, where they differ, the other statement.
- Boundaries are CityMETER's administrative frames, for navigation and aggregation — not an official boundary certificate.

### Subdistricts (แขวง/ตำบล)

A province opens into its districts and a district into its subdistricts: the same reading, one level down (`js/sublevel.js`). Addresses: `at=BKK` · `at=BKK/D/1039` · `at=BKK/S/103902` (the official codes; a code names its province, and a code the outlines do not hold opens the level above).

- **Outlines.** The districts and subdistricts of a province come from the file CityMETER · Administrative Area publishes for it, read by relative URL through the family's shared module (`js/shell/subareas.js`); nothing is copied here and this repository has no geometry code for them. They are navigation frames, not an official boundary certificate.
- **Where a record stands.** By the official subdistrict code the research register gives it (the same code that places it in its district, above), checked against the record's own district by the shared module (`assignSubareas`). Never by a name. A point places a record only when someone has verified it, and this release holds no verified point (every drawn point is the list's reference point, “position not verified”), so no record is placed by a point.
- **Counts per level (this release).** 8,559 records stand in a district; 7,873 of them in a subdistrict; 686 in none — the 499 waiting records and the 187 counted records whose list names another district, both placed by the appraisal list's own district label. They stay counted in their district and are named in one line of the district and of each of its subdistricts (“ยังระบุแขวง/ตำบลไม่ได้ N แห่ง”); none is dropped and none is spread over the subdistricts.
- **Checked against the outlines on 2026-12-25** (Administrative Area's branch `subdistricts-20261225`, commit `e8f72c4`, with the shared module's own assignment): every one of the 524 subdistrict codes of the records is in those files and lies in the record's district. The 176 districts with records hold 1,670 subdistricts in the outlines: 524 with records, 523 of them with a residential price; 1,146 without a record, of which 494 lie in the 105 districts that hold a record without a subdistrict.
- **A figure from few prices: the one rule of the page (§6), the same for a province, a district and a subdistrict.** A subdistrict with one priced condominium or more is coloured by its median on the national scale, with “จาก N แห่ง” beside the value; from fewer than 5 its outline is dashed and it takes no place in a ranking; from 5 the outline is solid. No subdistrict with a price stays without a colour: of the 1,670 subdistricts, 523 are coloured — 269 with a solid outline, 254 with a dashed one. Two things alone wait for five prices at this level: the block that reads the price tiers (the median and the upper level on the scale, the five national tiers, the place among the subdistricts of the district) and the line of an upper group a low median hides (24 subdistricts, each with five prices or more). Below five the panel gives the median with its n and lists the records one by one, each with its own price, instead. How many of its condominiums hold a top-tier unit, and how many records it has, are counts at any n.
- **Not known is not zero.** A subdistrict no record is placed in, in a district that holds a record without a subdistrict, is hatched and reads “ยังไม่ทราบ”; in a district without such a record it is bare: the list holds no record there. One subdistrict has a record and no residential price (hatch, “ไม่มีราคา”).
- **Two statements of the district.** The 187 counted records above have no subdistrict: the code that would give one points into another district than the list states.
- **Without the outlines** (a site that does not carry Administrative Area's files) the page says so once, keeps the province's own colour, the district chips and every list, lists a district's subdistricts by the records' own codes without opening them, and an address of a subdistrict opens its district.

Area sizes are not shown in this release; a later one that adds them gives them in ไร่ or ตร.กม. for Thai readers.

## 4. Reference points

The point drawn for a record is **the point the appraisal export records for that record id itself** (for the 8,163 ids whose point the register also holds, the two are within 50 m).

The register has **selected no point for publication**: its spatial policy lists no coordinate field, the role of every point it holds is “candidate link”, its status for them is “observed in the provider's tile, not an independent site confirmation”, and it records no licence for redistributing the geometry. **At the owner's request the page draws the points all the same**, each with the cue of a position that is **not verified**: a ring with an open centre and the words “ตำแหน่งยังไม่ยืนยัน / position not verified” in the legend, on the record and in the provenance line. Since 0.2.0 a record that is tied to a building of its own (below) stands on that building as a solid disc instead; every other record keeps its ring at the list's point.

| Records | Drawn | Why |
|---|---|---|
| 7,774 | yes, not verified | 7,756 that pass the count rule (7,629 observed in the provider's tile; 127 with no unambiguous point in the register, whose point comes from the appraisal export) and 18 not in the area listings |
| 286 | no | the register holds the area of every area-conflict record |
| 187 | no | the appraisal list names another district than the one the point stands in (they pass the count rule, §3) |
| 37 | no | the register holds the point: duplicate name, several candidate points or a floor disagreement |
| 77 | no | the register's point queue (76) or second check (1) finds the point's province in conflict |
| 3 | no | the register's second check: no point can be linked yet |
| 16 | no | the point lies more than 2 km outside the province the appraisal list states (all not in the area listings) |
| 179 | no | the appraisal export holds no point (all not in the area listings) |

A record without a drawn point stays in its area totals and lists.

**What kind of point.** None of the points is the centre of an administrative area standing in for a building. The 7,774 drawn records stand on 5,458 points: 4,353 hold one record; 1,105 are shared by 3,421 records (the largest by 36). A shared point is drawn once, with the number of records it holds, as a shared reference — often the buildings or phases of one project registered as separate condominiums — and never as the position of each record. At every shared point all records name the same district in the list (before the rule of §3, 19 points with 92 records were shared across districts of the list). A point is never an entrance, a sales office or a unit.

### The building of a record (since 0.2.0)

A declared exception to the rule “join by id only”. A study on the base map tiles (read 2026-12-25) compared every drawn record with the buildings round its point in OpenStreetMap (through OpenFreeMap) and in CityMETER Building V4, and wrote one row per record it matched (7,207 of the 7,774 drawn records):

- **by name** — the building in OpenStreetMap carries the record's name (467 rows: 368 from the map tiles, and 99 from the national extract of 24 December 2026, where one building within 450 m of the list's point carries exactly the same name with the same numbers in it, in the record's own district);
- **by position, size and floors** — a score of the distance from the list's point, the footprint against the number of units, the floors and the neighbours, with a probability (6,900 rows). No building taken this way stands farther than 90 m from the list's point.

Since 0.2.7 a third way comes before both:

- **by a check of one record** — the record was looked at alone: its floors and number of buildings in the list, the elements of the map round it, public pages of the project, imagery. The check names the buildings and at least two kinds of facts that agree beside the distance, each with its source, and what does not fit (`scripts/building-checks.json`; 3 records so far, at the owner's request). It is a desk check, never a survey.

Since 0.3.0 the whole study is read against evidence that does not depend on its score (`scripts/building-links.json`, read 2026-12-31): the project's name, the levels and the grounds in OpenStreetMap, the number of buildings of the list, and where the pins of public listing and developer pages stand (read to compare, never published). The distance from the list's point and a modelled height never count as evidence. Three outcomes:

- **put in or put right** — 112 records whose building at least two kinds of facts agree on: 64 moved to it from another building, 48 had none before. Every one was read a second time against the element's own name, levels and grounds; 10 further proposals were turned down in that reading (4 stood on another building, 6 were not proven). Eight of the 112 are one building of a project of several, and the page says how many of the list's buildings are known. Five have no point of their own on the page, because the list names another district than the one their point stands in: they stand on their building;
- **agreed** — 561 records whose building of the study is backed by two of those kinds of facts and contradicted by none;
- **taken back** — 538 records (536 after the plans below) whose building of the study those facts contradict: the public pins stand elsewhere, the levels do not fit, the building carries the name of another place, or it stands outside the project's own grounds. The page shows the list's address and says why there is no building.

In 0.3.1 the search no longer starts at the list's point. The project's name was looked for on every named ground and named building of OpenStreetMap in the record's district, or within 1.5 km of its point (the national extract of 24 November 2026: 1,005 grounds, 8,839 buildings), and for the tallest condominiums without a name there, on public pages of the project and of two listing sites or more. Every pair was read one by one, then checked again by a script against the element itself: it exists and is a building, it stands in the district the list states, its levels are 0.6 to 1.6 times the top floor of the list, every residential building of the list has its own, and no other record holds it. That puts in 224 records: 116 had no building before, 40 stood on another one, 11 gain the rest of their buildings and 57 stay where they are with two kinds of evidence behind them now. `scripts/building-links.json` then holds 336 records.

- **Which building is which.** Where the map labels the buildings of a project (A, B, 1, 2) as the list does, the row keeps the label (`inList`, all of a record or none) and `data/records.json` carries it (`named`, 36 records): each building shows the floors of its own list. A part that holds several of the points is their shared base: it belongs to no list and stays grey.
- **By number alone.** 24 projects are known by name and grounds, and the grounds hold exactly as many home-sized buildings as the list has, but nothing says which is which. The record gets them all; they are coloured floor by floor only when the lists are the same or the storeys tell them apart, else in the record's middle price.
- **Six taken back.** The levels the map now states for them are at least twice the list's top floor (21 against 8, 20 against 7, 25 against 7, 32 against 7, 29 against 14 twice), so the name or the pin that had spoken for them is not enough.
- **Left out:** a project of which only some buildings are labelled, two records that answer to one building, and a building in another district than the list states. They wait for more evidence.

Since 0.3.1 a building no map holds yet can be drawn from **the site plan its project publishes** (`scripts/building-plans.json`; 2 records so far, พาร์ค ออริจิ้น ทองหล่อ, at the owner's request, and ศุภาลัย เวอเรนด้า รัตนาธิเบศร์). The first one shows how:

- the plan is the project's own; its scale follows from the area of the land the project states (5-3-90.9 rai = 9,563.6 m² → 0.285 m a pixel of the picture), and its turn from the road it stands on;
- at least two sources that do not depend on the plan have to put the buildings on the same spot. Two pins of one register are one source. Here three do: towers B and C in a public register of tall buildings, each 3 m from the plan's; the gate on Soi Thong Lo 10 in OpenStreetMap, 9 m from the plan's gate; and the blocks CityMETER Building V4 has on that land, which hold 90 % of the drawn footprints. The page says a building may be about 9 m off, the source that agrees least included;
- a building is drawn by two outlines, both rectangles without their steps: the base from the site plan (about 47 × 23 m) up to the floor below the first one with rooms (counted in the list's own floors, so a half floor such as 0.5 counts too), and the tower from the project's own plan of a floor with rooms (about 37 × 20 m), laid over the base by the stairs and lifts that both sheets show. The areas printed on the rooms give the size of the tower a second time: 671 and 565 m² for B and C against 752 and 631 drawn. Where the base ends is in the appraisal list itself: parking on floors 1–9, 1–14 and 1–15 of the three. The height is the project's number of floors (39, 53 and 59) times the 3.2 m of the page, and the page says it is an estimate: published heights of the tallest tower differ by 40 m, so none is taken;
- what was measured on the plan is kept (`scripts/site-plans/`), and `python3 scripts/site-plans/place_plan.py <plan>.json --entry entry.json` (numpy, shapely) gives the same row again. The method was given to a second reader without the answer: it put the three towers 2 to 4 m from these;
- the second record was measured by another reader with the same steps, then placed again here with the same tool and its outlines laid over the published plan: one L-shaped building of 33 floors, a base up to the fifth and rooms from the sixth, as the appraisal list has them. Three other sources put it there: the pin on the project's own page and the pin of a home portal, 6 m each, and the gate on Rattanathibet Road in OpenStreetMap, 10 m. Seven other plans did not pass and are not used;
- each building carries the name the list gives it, so each shows its own prices floor by floor. The plan's page is linked on the panel. When OpenStreetMap draws the buildings itself, the record leaves this file.

A building taken back is no longer claimed by that record: 77 records that had shared one with such a record now stand on it alone, as a probable building.

The page starts every statement with one of three things it knows of a record's place: **the evidence agrees on the building** (826 records alone on theirs), **the probable building** (2,184: the same name or the study's score, without a second kind of evidence), **the address only** (5,549).

**Why the three were wrong (0.2.7).** The list's point is where its address was found, often the entrance or the road, not the building. For one project the tower stands 105 m from the point, farther than any building the study took by size, and the record of 46 floors got two commercial rows of four floors beside the entrance instead: the floors were one part of the score and could not refuse a building. Two other records share one point; the point stands on one of their two towers, the other tower stands 107 m away, and both records were scored on the first. The same causes reach other records. Of the 889 links whose building has its floors or height stated in OpenStreetMap, 65 (7%) give a building lower than 2.2 m for each floor of the list (read 2026-12-30 from the study's own table). A modelled height cannot refuse a building: at 31 buildings of central Bangkok known by their name and without stated floors, 14 have a modelled height below that line although the building is the right one. The other links are not changed in this release.

**How often a link by size is right.** Of the 4,996 links by position, size and floors of release 0.2.6, 350 had a building known from the project's name in OpenStreetMap, on the building or on its grounds, to compare with (read 2026-12-30): 252 stood on it, 72% (95% range 67 to 76%). The earlier figure, 84%, came from 80 records whose building carries exactly their name; it was too high, and the page no longer says it. The links found wrong, and those other evidence contradicts, have been put right or taken back since, so 72% describes the method and not the buildings shown now.

**Published:** a link by a check, by name, or at probability ≥ 0.5, unless it was taken back. Then two guards: a building that a check gives to a record, or that OpenStreetMap names as one record's, is taken from every other record, and a building that several records match stays with all of them and says so. The rule stands in one place (`scripts/building_checks.py`, with worked cases).

| Link status | Records | On the page |
|---|---|---|
| own — a building no other record matches, two of them drawn from their project's plan | 3,010 | a solid disc on the building; the 3D building is drawn (§12) |
| shared — a building other records match too | 2,025 | the ring stays at the list's point; the panel says how many records match the building |
| taken back — the evidence contradicts the study's building | 536 | ring; “รู้แค่ที่อยู่ · อาคารที่เคยแสดงขัดกับหลักฐาน / address only · the building shown before is contradicted by the evidence” |
| named as another record's in OpenStreetMap | 9 | ring |
| below the threshold | 1,661 | ring; “รู้แค่ที่อยู่ · ยังไม่พบอาคารที่ตรงพอ / address only · no building matches well enough yet” |
| no building near the point | 545 | ring |
| no drawn point | 773 | no mark |

The 5,035 published links (408 by name, 4,286 by size, 339 by a check, 2 from a plan) name 4,642 buildings; 635 records are linked to several buildings. In `data/records.json`, `lk` holds the link, `lv` what backs it (1: at least two kinds of evidence agree; 2: taken back) and `named` which building of a project is which. A link is a match read at the desk, not a survey; the names of buildings in OpenStreetMap are not copied into any file (attribution: © OpenStreetMap contributors).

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
- Each record carries one **announcement date** (the appraisal round) and its price rows under up to four **effective dates**. The set of the latest effective date is the record's price; the sets of earlier effective dates are listed on the record under their own date, as the list states them, and are **never read as a trend**. This dataset therefore has no series of its own. The latest effective year differs by record (2023: 2,733 records · 2021: 2,069 · 2020: 1,643 · 2024: 1,534 · others 444, from 2001), so the round is written beside every price.
- Classes are kept apart: residential units, commercial or office or factory units, private parking. Nothing is averaged across classes. A row without a price or priced 0 enters no figure.
- **A record's price** is the median of its residential rows of the latest set, with their lowest and highest price beside it. 8,423 records carry one (7,936 of those that pass the count rule); 6,019 carry at least one earlier set. 539 records have no announcement date and 7 no effective date: they are shown as “not stated”.
- **An area's figures** (province, district, subdistrict; `condos.json` `pa`/`pc`): the **median** of its records' own medians; the **upper level**, the 90th percentile (nearest rank) of its records' highest residential prices — nine condominiums in ten of the area have their highest price at or below it; and the number of its condominiums that **hold a unit in the country's top 10%** (highest price ≥ 80,500). n stands beside every figure. A figure is shown from one record up; from fewer than 5 it keeps its colour, carries a dashed outline and the words “จาก N แห่ง”, and takes no place in a ranking.
- **One national scale** (`meta.price.scale`): the 8,423 medians in order; 40 cuts at the percentiles 1.25, 3.75 … 98.75 part the 41 samples of the LDS scale `price`; a price takes the sample after the last cut it reaches. Legend ticks in baht: P10 9,800 · P25 15,000 · P50 34,150 · P75 56,500 · P90 80,500 · P99 171,000 (lowest median 3,050, highest 433,500; the highest single price 506,400). Percentiles are by nearest rank, so each is a price of the list.
- **Five national tiers** (`meta.price.tiers`), each from its first price: ล่าง 25% (from 3,050) · กลางล่าง (15,000) · กลางบน (34,150) · บน 25% (56,500) · บนสุด 10% (80,500). A condominium is in the tier of its own median: 2,072 · 2,134 · 2,111 · 1,260 · 846. 1,048 condominiums hold at least one unit priced in the top tier.
- A missing building or floor count is shown as missing, never as zero.

## 7. Floors: the section of a building

- **The rows.** The appraisal export has one row per record × building × floor name × class × effective date. The builder reads each floor name into levels (`scripts/floor_labels.py`, with its worked cases): 12A = 12.5 (and a range such as “11–14” in a building with a 12A has no 13); ล่าง / G / Ground = 0.5; a mezzanine = 1.5 or n + 0.5; basements negative (B1 = −1, “ใต้ดิน 3 ชั้น” = −3…−1); a parking floor P*n* is a basement when the list says so or when the building also has a floor *n*, and a floor above ground otherwise; ดาดฟ้า = 900; lists and ranges are expanded; among a building's numbered floors, a number more than twice the one below it (from floor 10 up — “315” after 30) is a slip of the list and is not placed.
- **Never dropped, never guessed.** A name no rule reads is kept as written with what the list prices there and listed under the drawing as “ชั้นที่ระบุไม่ได้” (27 names on 95 records, among them the row without any floor name). A floor the list names without a price keeps its word (common area, parking, …). A floor the list does not name inside the building it describes reads “ไม่มีในบัญชี”. Nothing is 0.
- **Floors of another round.** A floor that another price round of the record names and the open one does not — above the open round's top floor too — is drawn as a row of its own, without a price and without a colour of the scale: “ไม่มีในบัญชีรอบนี้”, with what that round calls it in small text (“รอบปี 2562: ส่วนกลาง”; where several rounds name it, the latest speaks). The section so lists every floor the building on the map is divided into. 185 ราชดำริ: the 2563 round prices floors 7–33; floors 34–35 and 2–6 are common floors of the 2562 round.
- **Classes** are the list's own labels grouped by explicit lists (`scripts/dataset.json` `section`): residential unit, with balcony, penthouse, shop, office, factory, private parking, common parking, common area, other; a unit of two or more floors (“แบบ 2 ชั้นควบ”) spans its floors; a view (sea, river, pool, …) stays with its price.
- **Files.** `data/floors/<xx>.json`, 64 files by the first two hexadecimal digits of the record id modulo 64 (3.8 MB in all, the largest 73 KB), read when a record opens: per record its sets (latest first), per set its buildings, per building its levels from the top down. They hold 15,395 buildings in the latest sets and 14,699 sets; 8,552 records have a priced floor, 8,423 a residential one, on 115,079 building-floors; the highest floor is 86.
- **The drawing** (`js/section.js`): one slab per level from the roof to the last basement, a ground line between; the price on every priced slab, in the national colour; the classes of a floor side by side; three or more unpriced floors alike fold into one labelled slab; one width — the number of prices of a floor says nothing of the building's shape; no window is drawn. Above it: the highest and the lowest residential price with their floors, and “ชั้นสูงขึ้น 1 ชั้น แพงขึ้นราว N บาท/ตร.ม.” only when a least-squares line over 8 priced floors or more fits (R² ≥ 0.9), said to be computed from the list. “ดูเป็นตาราง” holds every row.
- `data/records.json` carries per record the number of floors with a residential price and the top floor the latest round names (`pf`, `tf`). The export's own floor count is the number of floor names, not the height, so the page reads the top listed floor; an earlier round may name floors above it, and the section shows them.

## 8. Units of the land register

A second declared exception to “join by id only”. The number of units of a record comes from the Department of Lands' page of its condominium (master tab `16_PLACE_HISTORY_DOL_CONDO`, read 2026-12-17; 7,181 registrations): the same name once the words for condominium, spaces and marks are taken out, in the same district — or in the same province where the page states no district — and only where that name is alone on both sides. 3,677 records join (2,220 by name and district, 1,302 by name and province, 155 more once tone marks are left out); 3,674 of them state units. Where more registrations of the district begin with the record's name the page says “อย่างน้อย” (58 records). A record without a sure join shows no number of units. Units are another register's count and are never added to the records.

## 9. Reading beyond the average (an inference)

The page helps to read the purchasing power of a location from the price of its homes — and not from the average alone, because a business can live on a few households in expensive homes. **The proxy is named wherever this is read: “ราคาประเมินของรัฐ ใช้แทนระดับราคาที่อยู่อาศัย ไม่ใช่รายได้ของผู้อยู่”.** Every conclusion carries the chip “อนุมาน / Inference”; the page never states what residents earn, spend or want.

- **The spread**: for any area, its condominiums over the five national tiers with counts, and the units of its top-tier condominiums where known (“ห้องชุดในคอนโดระดับบนสุดอย่างน้อย N ห้อง จาก M แห่งที่รู้จำนวนห้อง”).
- **The upper level beside the median**, and the area's place by each among the areas of its level with 5 prices or more (`js/reading.js#standingOf`): an area can stand in the middle by its median and near the front by its upper level.
- **“พื้นที่ที่ค่ากลางซ่อนกลุ่มบน”**: areas whose median is below the national median and that hold condominiums with top-tier units, ranked by their number of top-tier condominiums, then by those holding a top-tier unit, never by the median. 22 districts today (12 in Bangkok); e.g. บางพลี — median 15,000 from 157, upper level 39,500, 4 condominiums holding top-tier units; บางกอกน้อย — 27,800 from 44, upper level 100,600, 8.
- **Round a building**: the condominiums within 1 km (straight line, by the points the page draws) with their median and how many are in the top tier, and the nearest top-tier condominium.
- **What it means for a decision**: one plain sentence at the end of an area's and a building's view, chosen by the figures alone (`js/reading.js`: areas — few · top · hidden · low · mixed · middle; buildings — no_price · top_alone · top_cluster · top_thin · top_single · beside_top · some_floors · level; `tests/reading.test.js` holds a case of each).
- Not on this page: people, dayparts, competitors, complements and a forecast. They come with the family's shared market module.

## 10. The first finding

Every view starts from the price. The country: the share of the top price tier held by the provinces with most of it (at most three; a tie is never cut) with numerator and denominator — 776 of 846 top-tier condominiums (92%) are in Bangkok, Phuket and Nakhon Ratchasima — then the national median with n (34,150 from 8,423) and the number of districts whose median hides top-tier units (22). A province: its median with n, its highest and lowest district, its top tier. A district: its median and upper level beside the country's. A record: its median, range, tier and place among the 8,423. The appraisal list holds no record in 26 provinces: a measured zero of this list, never “no condominium”.

## 11. Colour and marks

LDS 0.9.7. **Price**: the `price` scale, all 41 samples, the same HEX in the light and the dark theme, no opacity, placed by national percentile (§6) — one colour for one price on provinces, districts, subdistricts, marks, slabs and floors. **Counts** (records; condominiums holding top-tier units): the `count` scale with all 41 samples by rank among the areas being read; zero has its own outline. The districts of a province and the subdistricts of an open district are drawn by the family's shared module from the outlines CityMETER · Administrative Area publishes (§3), filled with the same measure on the same scale — solid, never thinned; the page adds three cues that are not a colour as lines over those outlines (`js/area-cues.js`). What carries the reading goes level by level: the districts until zoom 13, the subdistricts of an open district until zoom 14.5 (the shared module's limit), then — or as soon as a subdistrict or a record is open — the condominiums. Data states: fewer than 5 — the colour of the median under a dashed outline, at every level (§6); records without a residential price, or a subdistrict that is not known — hatch; no record — bare; a count of 0 that was measured — the zero outline. **Marks** carry the colour of the record's own median and an ink edge; the shape says where the mark stands: a solid disc on the record's own building, a ring at the list's reference point (position not verified), a number in a ring for records that share the point; a record without a residential price is a neutral mark. Use groups take a categorical series with a shape cue. Status is told by words and by the outline of its chip (solid: passes; dashed: waits), never by colour alone.

## 12. The 3D building by floor

For a record tied to a building of its own, the shared module `installPlaceBuildings` (citymeter-shell 0.8.0, `js/shell/venue-campus.js`) finds the footprint and the height from the interior points in `records.json` `lk`. The page then draws one slab per floor of the section in the colour of its price, grey where the list prices nothing (`js/floor-stack.js`). The height is the base map's, divided evenly by the floors the section lists — those of the open round and those another round names (grey, like every floor without a price) — so a slab is a floor of the list, not a surveyed floor. Where the map has only a default height, or one that would give less than 2.2 m or more than 6.5 m a floor, the floors are drawn at 3.2 m each and the page says “ความสูงโดยประมาณจากจำนวนชั้น”. Several buildings: each takes its own floors only when their floor counts differ by 15% or more and agree with the heights on the map, or when every list is the same. Lists that price every floor the same are interchangeable: a tower with a stated height takes the list with the most floors, and low buildings without one take the lists left over when those are all the same; the page then says that the map does not tell which of them is which. Otherwise the buildings stay in the colour of the record's median and the page says so. A building that several records match is never drawn by floor. Pressing a slab on the building reads the same floor in the section, and the other way round. A tied record stands in its (main) building: its tag, its camera and the spot from which the tiles are read are there, not at the list's point, which can lie outside the view of a large project. The linked buildings and the floors are drawn before the grey context, so a building standing in front of the open one lies over it as a thin veil and never hides it.

## 13. The area's context over time

Readings published by CityMETER · Administrative Area are read by relative URL and shown under their own headings as the area's context. They are another register and another unit than the appraisal records and are never added to them.

- **Condominiums registered by year** (`../administrativearea/data/trend/condo-registrations.json`, measure `condo-registrations`): condominiums registered with the Department of Lands by registration date; the country and the 77 provinces. A district reads its province's line. Where the file has two segments — the department's page for each condominium, then its monthly registration reports — the shared trend module never joins them, and the page prints each segment's own definition.
- **A year that is not over is never compared with a full year.** The bars, the direction and the table stop at the last full year (a file that marks the year `not_yet` already does; a file that gives it a figure has that figure taken out of every comparison). Under the chart stand two lines whose every figure is read from the files, never typed: the plain counts of the last full years of the file's last segment and the year that is not over — “ปี 2567 N แห่ง · ปี 2568 N แห่ง · ปี 2569 ยังไม่ครบปี” — under that segment's own definition; and, from the two monthly files of the same reports (`condo-registrations-month.json`, measure `condo-registrations-month`; `condo-registrations-month-units.json`, measure `condo-registrations-month-units`), the reports of the year so far and the latest 12 reports against the 12 before, the same months of the year on both sides, with the units. The monthly files count by the month of the report, not of the registration: their own definition stands under the figures. A site that does not carry the monthly files keeps the yearly reading and the first line.
- **People in the civil register by month** (`../administrativearea/data/trend/population-pack/<CODE>.json`): the country, the province and the district.
- **A subdistrict shows no context over time.** The registrations end at the province and the people at the district; the page does not print a district's line under a subdistrict's name.

Each reading names its source and the day it was read in the view's provenance line. Where the registrations file shows no condominium registered in a province in which this list holds records, the view says that the two sources disagree and that the cause has not been checked.

## 14. Not published

The street address; the second, unclassified name field of the appraisal base; unit and house numbers inside floor names; internal area ids; the price percentiles the register copied (they mix every class and set); every source and tile address of the register; the research coordinates and review notes of the point queue; the names of buildings in OpenStreetMap; every tab of internal analysis (brand profiles, offers, resident opportunity, resident and retail links, review evidence and samples). Building and floor names of the appraisal list are published since 0.2.0: the section is made of them. No telephone number, e-mail address, personal name or researcher note is in any file.

## 15. What the data cannot say

- A record is an entry of an appraisal price list: it does not establish that a building is complete, occupied, on sale or still registered.
- The count is not the number of condominium projects, buildings or units in an area, and not a market size.
- A reference point is not a verified position, and a link to a building is a match, not a survey: a probable building, by position, size and floors, comes from a method that was right in 252 of the 350 buildings that could be checked.
- An appraisal price is not a market price. A price level is a proxy for the price level of the homes: not the income of the people who live in them, not their spending, not demand; presence is not sales or footfall.
- The rounds differ by record: two prices in one view may come from different effective years.
- Coverage is what the appraisal export holds on the day it was read.

## 16. Rebuild

```
python3 -I scripts/build-data.py --master <export of the research master> --master-sha256 <its SHA-256> \
  --appraisal <the appraisal export> --appraisal-sha256 <its SHA-256> \
  --links <the building study> --links-sha256 <its SHA-256> --links-read-on <YYYY-MM-DD> \
  --family <checkout of montri-th/housingestate at the pinned commit> --family-commit <that commit> \
  --read-on <YYYY-MM-DD> [--check] [--sheet <folder for the tables that go back to the research sheet>]
```

When only a check was added to `scripts/building-checks.json`, or `scripts/building-links.json` changed, `python3 -I scripts/apply-building-checks.py` brings `data/` up to date without the inputs above: it changes the links, what backs them, their counts and the build report, and nothing else. It stops and asks for a full build when a check was taken away or a building is no longer held back. A building that a name had taken from other records stays theirs to regain at the next full build (35 records moved off such a building in 0.3.0). `--check` writes nothing and says whether the files are up to date.

What is read from each tab and column is declared in `scripts/dataset.json`. The builder stops when a SHA-256 does not match, when an id of the register is missing from the export, or when a waiting record's district label does not resolve. `--check` builds into a temporary folder and compares it with `data/` byte for byte (70 files). `--sheet` writes four tables for the research sheet, one row per record: the building links, the price summary, the units join and the floor names that are not placed. `data/build-report.json` records the counts, the hashes and example ids for the research sheet. `python3 -I scripts/floor_labels.py` runs the worked cases of the floor-name reader.

## Names, links and people round a point (release 0.2.8)

- **A name typed.** The list under the search box is made in the browser from the data of this page (`js/find.js`) and from the names of provinces, districts and subdistricts of CityMETER · Administrative Area (`data/market/names.json`). A name written another way, on the other keyboard layout or with a word one or two keys off is still found; a guess stands apart under its own heading. A press opens the view the name means, and nothing in the data changes.
- **People round a point.** About how many people live within a distance of a point comes from CityMETER · Resident: the registered people of November 2026, shared over the buildings that should be homes, in squares of about 180 m. It is an estimate, rounded to two figures. It says nothing about who passes by, who buys, or tenants and workers registered elsewhere.
- **Kept places.** A place kept with «เก็บ» stays in the reader's own browser; which place it is, is never sent.

## Counting the use of the page (release 0.2.9)

When the page is left, one line of numbers goes to citymeter.pages.dev itself: which page, its language, a small or a wide screen, opened from another page of the site, by a link or by itself, first time, again or often, the seconds it was on screen, and how many times something was opened, found by typing, shared, kept, compared or followed (`js/shell/tally.js` holds the whole list). There is no name of a place in it, no words typed, no address, no code for a reader or a device, and no cookie; nothing ties one line to another. The lines are kept for up to three months, and totals after that. A line under the answer says so and turns it off for that browser; a browser that asks not to be tracked is not counted, and neither is a copy of the page on another site.

## Where they gather, and what stands round them (release 0.3.1)

- **Neighbourhoods.** 334 places where 1,637 of this page's projects stand together, from `data/market/zones/condominium.json` of CityMETER · Administrative Area (its DATA_METHOD, section 28). They are drawn from the points of this page; the outline follows the buildings, about 11 m outside them, and is a draft: no administrative area, and no name of its own unless the registry of neighbourhoods has one. Standing near is an observation, not a cause.
- **What stands round them** (`why`): up to 900 places of this kind, each set against two businesses of another kind in the same district, like it inside or outside a shopping centre. Only what differs clearly is said, with the middle value of either side.
- **Where it is heading.** Registered people of the subdistrict (Department of Provincial Administration) since December 2018, and the middle of a projection to December 2030. Never the people who pass by, and no forecast of this kind of place.
