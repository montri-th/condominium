# Verification record — release 0.3.4 (2027-01-01)

**Release 0.3.4 (2027-01-01, cache tag `20270101-r5`):** A condominium says how many sale and rent listings it has, what they ask and when they were read, and leads to them in Condo for Sale and Condo for Rent (`js/offers.js`); no figure of the appraisal changes. citymeter-shell 0.16.0. The menu lists Condo for Sale, Condo for Rent and House for Sale, a link to a condominium or an estate of theirs opens it, and the list of what opens, grows or closes near a place names the place itself “here”. This demo's own tests pass. Where the basemap maps no building, the grey CityMETER building under the coloured one of the open place is no longer drawn: it flickered through it.

**Release 0.3.3 (2027-01-01, cache tag `20270101-r4`):** citymeter-shell 0.15.0. A map that cannot start says why in plain words, a part of the page whose files a site does not hold leaves itself out, the market section says where a register does not reach, and a new block in it lists what opens, grows or closes near the place, each row with its year and the page it was read from. Otherwise this page looks and works as before. This demo's own tests pass.

**Release 0.3.2 (2027-01-01, cache tag `20270101-r1`):** citymeter-shell 0.14.0. The line under the answer that says use is counted also names the page of terms of use of the data. Otherwise shared code only: this page looks and works as before. This demo's own tests pass.

**Release 0.3.1 (2026-12-31, cache tag `20261231-r7`):** citymeter-shell 0.13.0. 224 more records stand on buildings at least two kinds of evidence agree on (826 in all), 36 records know which of their buildings is which, and Park Origin Thonglor and Supalai Veranda Rattanathibet stand as their own towers, drawn from the plans their projects publish. The page shows the 334 neighbourhoods where 1,637 of its projects gather. This demo's own tests pass.

**Release 0.3.0 (2026-12-31, cache tag `20261231-r6`):** the whole building study is read against evidence that does not depend on its score (`scripts/building-links.json`): 112 records put on or moved to the building the evidence agrees on, 586 buildings taken back, 567 backed twice as they were; the page says one of three things of every record's place. Each of the 112 was read a second time against the name, levels and grounds of its element in the national OpenStreetMap extract (125 proposals and records looked at: 115 right, 3 of them already in `building-checks.json`, 4 on another building, 6 not proven), and every one stands in the district the list names except two, whose district label is older than the present boundary while name and floors or pins agree. Of the 71 files of `data/` three change: `records.json` (`lk`, the new column `lv`), `condos.json` (`meta.counts.links`, `meta.building`, the words of `meta.status`) and `build-report.json`; prices, floors, areas and points are byte for byte those of 0.2.9. The files were made by `scripts/apply-building-checks.py`; a full build with the study was not run, so the records that had lost a building to a name now moved away (35 names) wait for the next one. This demo's own tests pass.

**Release 0.2.9 (2026-12-31, cache tag `20261231-r5`):** citymeter-shell 0.12.0: how much the page is used is counted in totals, without knowing who; a line under the answer says what is counted and turns it off. No data file changes. This demo's own tests pass.

**Release 0.2.8 (2026-12-31, cache tag `20261231-r1`):** citymeter-shell 0.11.0: a name typed opens what it means, every view has a short link to send, a place can be kept and set beside another, and the market section says its findings as cards with the people who live round a point. No data file changes. This demo's own tests pass.

**Release 0.2.7 (2026-12-30, cache tag `20261230-r1`):** three records stand on their own buildings after a check of each one (`scripts/building-checks.json`). Of the 71 files of `data/` three change: `records.json` (the `lk` of three records), `condos.json` (`meta.counts.links`, `meta.building`) and `build-report.json`. The links were worked out twice and are the same: by `scripts/apply-building-checks.py` from the published files, and by the rule of the full build over the whole study put together again from the research sheet's own tables (7,367 rows), which first gave the 8,559 link rows and the counts of release 0.2.6 without a difference. This demo's own tests pass (322).

Looked at on the preview, on the real base map (2026-12-30, Chrome, 1710 × 869 and 393 px, Thai and English; data and code of commit `3c7a5b9`):
- the record of 36 floors: 1 of 1 building, drawn by floor (39 levels of the list, 124.8 m, the height said to be estimated: the map states 20 levels, 74 m);
- the record that shares its point in the list: 1 of 1 building, 37 levels on the map's 136 m;
- the project of six buildings: 6 of 6 at once, though it lies across the edge of two map tiles; the tower by its own list on the map's 173 m, the five low buildings at 16 m each, said to be estimated; the tag stands on the tower; the panel says that the map does not tell which low building is which;
- a press on a low building reads its floor in the panel and lights that floor on all five, not on the tower;
- nothing overflows at 393 px.

As a neighbour of another record, the building of 36 floors is still drawn at the map's 74 m: a neighbour takes the map's height. The public page has not been looked at yet.

**Release 0.2.6 (2026-12-26, cache tag `20261226-r1`):** citymeter-shell 0.10.1: the dataset picker lists Non-bank, in Location. No data file changes. This demo's own tests pass.

**Release 0.2.5 (2026-12-25, cache tag `20261225-r10`):** citymeter-shell 0.10.0: See the price level of an area from official appraisals, the number of condominium homes in each price range and asking rents, beside the people it gains or loses by 2030; every price says whether it is an appraisal, an asking price or a recorded one; a flat first map uses the room beside the key, so the area is drawn larger; when a source is waiting for its next round the page says so under its sources, with the date its data reaches; when the main source of an answer is two rounds late, the page keeps the figures and stops giving the answer and the ranking. The whole test suite passes on this release. The data files are those of release 0.2.4; everything below was recorded for that release unless it says otherwise.

**Release 0.2.4 (2026-12-25, cache tag `20261225-r9`):** no link to GitHub on the page or in the documents it opens. No data file changes; this demo's own tests pass. The record of release 0.2.3 follows.

**Release 0.2.3 (2026-12-25, cache tag `20261225-r8`):** citymeter-shell 0.9.0: the 3D scene has the look of its family (`js/look.js` → `js/shell/scene.js`): the opened place opaque and round-cornered among solid neighbours, a modelled height never above what a footprint of that size can have; the basemap's flat building footprints lie beneath the data colours, no longer above them; `js/shell/market.js` with `market.css` (reading the market) and `js/shell/freshness.js` (sources in their rounds) are in the shell, not used by this page yet. The whole test suite passes on this release. The data files are those of release 0.2.2; everything below was recorded for that release unless it says otherwise.

**Release 0.2.2 (2026-12-25, cache tag `20261225-r7`):** citymeter-shell 0.8.2: the dataset picker also lists Road Accessibility, in Living. No page module, data file or asset changes; this demo's own tests pass. The record of release 0.2.1 follows.

**Release 0.2.1 (2026-12-25, cache tag `20261225-r6`):** citymeter-shell 0.8.1: the dataset picker also lists Resident, in Living. No page module, data file or asset changes; this demo's own tests pass. The record of release 0.2.0 follows.

**Release 0.2.0 (2026-12-25, cache tag `20261225-r5`):** the price first, the section floor by floor, marks tied to buildings, the floors on the 3D building; then, before its release, the whole of citymeter-shell 0.8.0 (build 2) and the level province → district → subdistrict; then the rule that a counted record whose appraisal list names another district stands in the list's district (187 records). Everything below was run on the build machine from the files of this release. Nothing here is a check of a public page: the release has not been pushed or published.

## Automated

- `npm test`: 287 tests, 287 pass, 0 fail (run 2026-12-25 on this tree, after the last change; `tests/shell.test.js` is the family's file of shell 0.8.0 build 2).
- `check-new-demo.mjs` of the demo hub, in the copy whose starter names citymeter-shell 0.8.0 (with CityMETER · Bank 0.3.0 as the family for comparison): **all 11 checks pass** — files, shell (27 files of citymeter-shell 0.8.0), discovery, languages, versions (0.2.0 three times, one cache tag), identity, trend, trend-files, hygiene, campus, budget (170 files on the portal of a budget of 250).
- The shell, byte for byte: every one of the 23 files of `js/shell/` (22 modules and the manifest), `subareas.css` and `tests/shell.test.js` has the SHA-256 of the shell's own folder of build 2 (manifest `babbbedb…4389584`, `subareas.js` `353eb7dd…7c4dfb0`, `venue-campus.js` `c94cf765…875af1`).
- LDS parity (`scripts/check-lds-parity.mjs` against the approved LDS 0.9.7 base file, SHA-256 `d3085cbc…5432d96`, and the Location Intelligence Profile, SHA-256 `5d485604…c9efc3b`): 139 values equal, 0 different. The `price` scale is among them, sample by sample.
- Where the records stand (`js/sublevel.js` over the shell's `assignSubareas`, run for the 51 provinces against Administrative Area's outline files of its branch `subdistricts-20261225`, commit `e8f72c4`): 8,559 records in a district; 7,873 in a subdistrict, every one by the register's code, each of the 524 codes present in the outlines and inside the record's district; 686 in no subdistrict (286 area conflict, 213 not in the area listings, 187 counted records whose list names another district). The 176 districts with records hold 1,670 subdistricts in the outlines: 524 with records; 523 with a price, every one coloured by its median on the national scale — 269 with a solid outline (five prices or more) and 254 with a dashed one (fewer than five) — 1 with a record and no residential price, 494 not known, 652 without a record; 24 subdistricts have a median that hides an upper group.
- Data rebuild (`scripts/build-data.py … --check`): the builder was run again into a scratch folder from the same inputs; the 70 files of `data/` (six files and the 64 floor files) came out byte for byte the same as those of this tree. Run again after the last change to the builder, on 2026-12-25.
- Floor names (`python3 -I scripts/floor_labels.py`): 44 worked cases, none wrong.
- The browser's section model against the builder (`tests/section.test.js`): for every one of the 8,559 records, the floors with a residential price and the top floor computed from `data/floors/` equal the record's row in `data/records.json`.
- Data build (`data/build-report.json`): 246,397 rows of the appraisal export read; 8,559 record ids; every one of the register's 8,346 ids is in the export; the records that pass the count rule equal the 8,060 rows the register's catalogue marks; every record is in one province and one district; every drawn point is within 50 m of the register's copy where the register holds one.

## Rendered locally

Rendered on 2026-12-25 in headless Chrome (Playwright, software rendering) from a local static server, with CityMETER · Administrative Area beside it (its branch `subdistricts-20261225`, commit `e8f72c4`, for the outlines of districts and subdistricts).

One stand-in and two sets of files that are not published yet:

- **The base map.** Its tile host cannot be reached, so the map's own layers and the OpenStreetMap buildings did not load. The 3D buildings in these renders come from cached CityMETER building tiles, fed to the page in the place of the base map's building layer. The page's code path is the real one; the footprints and heights are not those a reader will see.
- **The registrations by year and by month.** Administrative Area's three files (`condo-registrations.json` with its second segment, `condo-registrations-month.json`, `condo-registrations-month-units.json`) are on a branch of that repository and are not published yet. The registrations block was rendered with copies of the three files of that branch at commit `38fba8c` (385 registrations), fed to the page at the address it reads at run time; the copies are not in this repository. The page printed, from the files: “ปี 2567 148 แห่ง · ปี 2568 128 แห่ง · ปี 2569 ยังไม่ครบปี จึงยังไม่มีตัวเลขรายปี”, the reports of January–November 2026 (89 condominiums, 31,426 homes) and the latest 12 reports against the 12 before (103 against 137 condominiums; 37,829 against 57,832 homes); Bangkok: 63, then 48.
- **The outlines.** Administrative Area's outline files are on another branch of that repository and are not published yet either: the page read them from that branch.

Twenty views, each with no console error, no failed request for a file of its own, no sideways scroll, no text beyond its panel, and — on the English ones — no Thai outside the names the sources give in Thai only:

| View | Size and theme |
|---|---|
| The country by price | Thai 1440 × 900 light and dark · English 393 × 740 · Thai 393 × 740 |
| Bangkok: districts by price, the districts whose median hides top-tier units | Thai 1440 × 900 light and dark · English 393 × 740 · the whole panel · the comparison charts |
| Pathum Wan district | Thai 1440 × 900 light |
| Bangkok Noi and Bang Phli: a low median with top-tier condominiums | Thai 1440 × 900 light · the whole panel of Bangkok Noi |
| 185 ราชดำริ: the section, the floors on the 3D building, a floor read in both | Thai 1440 × 900 light and dark · English 393 × 740 · the whole panel |
| A record with two buildings drawn by floor; a record with three buildings in the colour of its median | Thai 1440 × 900 light |

Eighteen more views for the subdistrict level and the whole shell (2026-12-25, the tree of build 2; the views a figure from few prices shows in were rendered again after that rule was made the same at all three levels), under the same checks:

| View | Size and theme |
|---|---|
| Bangkok: districts by price, drawn by the shared module from Administrative Area's outlines | Thai 1440 × 900 light and dark |
| Watthana opened to its three subdistricts (`at=BKK/D/1039`) | Thai 1440 × 900 light and dark · English 393 × 740 |
| Khlong Tan Nuea subdistrict (`at=BKK/S/103902`): the median, the five tiers, the place among its peers, every value with its n | Thai 1440 × 900 light and dark · English 393 × 1180 |
| Pathum Wan subdistrict (`at=BKK/S/100703`), two prices: the median with “จาก 2 แห่ง”, then each record with its own price; no tiers, no rank | Thai 1440 × 900 light and dark · English 393 × 1180 |
| Chatuchak opened to its five subdistricts, one of them with a median that hides an upper group | Thai 1440 × 900 light |
| Pathum Wan district opened to its four subdistricts, two of them below five prices: coloured by their median under a dashed outline, “จาก N แห่ง” on their chips | Thai 1440 × 900 light · English 393 × 740 |
| 185 ราชดำริ: the section and the floors on the 3D building | Thai 1440 × 900 light and dark |
| The registrations block with the three real files: the country and Bangkok | Thai 1440 × 1500 light and dark |

After the rule for a counted record whose list names another district (cache tag `20261225-r5`), four more views were rendered and looked at, with no console error, no failed request and no sideways scroll: Pathum Wan district (Thai 1440 × 900 light), แขวงปทุมวัน with its one price (Thai light), “ควินทารา อาเท่ สุขุมวิท 52” opened from the list of เขตพระโขนง, with the appraisal map’s statement beside the list’s (Thai light), and district 1203 อำเภอบางใหญ่ (English 393 px). The views listed above were rendered before that rule: the figures in them are those of the tree at that time (แขวงปทุมวัน then held two prices).

Walked in the browser as well, without a picture kept: a chip, a row of the district's list and a press on the map each open a subdistrict; the address survives a reload; back and the breadcrumb go up a level; `at=BKK/S/103999` opens Watthana and `at=BKK/D/1099` opens Bangkok; a subdistrict of Phuket reads ตำบล; a waiting status leaves the subdistricts of Watthana hatched as not known; the four measures at the subdistrict level; a site without the outline files (the request answered 404) says so once, keeps the district chips and opens the district for a subdistrict's address; a record open at 75° of pitch with the outlines on the map, zoomed in and out.

- Text size: no text under 12 px, apart from the shell's back button on the phone sheet, which the shell shows as an icon with its word hidden.
- Long names on map tags end with an ellipsis; the whole name is in the tag's title.
- Every view ends with the sentence of what the figures mean for a decision, under the chip “อนุมาน / Inference”, and then the one provenance line.
- 185 ราชดำริ again after the floors of another round were added to the section: floors 35 and 34 read “ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง”, grey like the two top slabs of the building on the map.
- The pictures were looked at one by one. Three things were corrected after looking at the first twenty: the counter of condominiums on screen left out the open record whose building is drawn; a Thai name on a map tag of an English page carried no language mark; the comparison chart gave a rank to provinces with fewer than five prices. Five after looking at the views of the subdistrict level: the camera called for context buildings over the filled subdistricts (they now wait until the base map draws its own buildings, from zoom 13); a narrow subdistrict lost its chip to its neighbours' (a subdistrict's chip has more places to stand); a chip near the right edge of a phone was squeezed and cut its name (a chip keeps the width of its own words); the line of records without a subdistrict wrapped under its icon; an address of a district the page does not know opened the country instead of its province.
- After the rule for a figure from few prices was made the same at all three levels, the views it shows in were rendered and looked at again. Two things were corrected: a line of the page's code had been lost in that change and stopped the page (the tests do not run the page's own script; the render showed it); the dashed outline of a subdistrict was covered by the frame of the open district (the cues now stand over the frame). One thing is left as it is: on the 393 px map of Pathum Wan district in English the chip of the subdistrict with two prices finds no room between its neighbours' chips — its colour and its dashed outline show, and a press opens it.

After the names of the national extract and the drawing order (2026-12-25, 14:10): เดอะ ไพรเวซี่ จตุจักร and ไนท์บริดจ์ สเปซ พระราม 9 on the building of their name, 185 ราชดำริ with its lower floors visible through the building in front of it. No console error, no failed request.

## Not covered by this local render

- **The real base map**: OpenStreetMap footprints, heights and labels through OpenFreeMap. The links were made on the real tiles (the building study), but the page drawing those buildings by floor has not been seen. It needs a check in a browser that reaches the tile host: a record tied by name, one tied by size, one with several buildings, one whose map height is the default.
- The three registration files once Administrative Area has published them: read here from copies of its branch (commit `38fba8c`); the contract is tested with fixtures of the same shape (`tests/trend-view.test.js`).
- The outlines of districts and subdistricts once Administrative Area has published them (`../administrativearea/data/subdistricts/`): read here from its branch (commit `e8f72c4`). Until that demo carries the files on the portal, this page says once that the outlines are missing and shows no district or subdistrict colours there.
- The production deep links of the subdistrict crumbs: the shared breadcrumb writes them; no production page was opened.
- Touch gestures, a screen reader, and browsers other than headless Chrome.
- The public page, the family's dataset menu and the hub entry.

## Live

Not recorded here yet: the byte check against the live page (`scripts/verify-live.mjs`) and the walk of the live page are written into this file after the release is published.

## Not checked

- Whether a record's building exists, is complete or is still registered (no field visit).
- Each link of a record to a building: a link by size was checked against 80 records whose building carries exactly their name in the national OpenStreetMap extract: 67 on the same building, 84% (95% range 74 to 90%); no link was checked on site.
- The number of units of a record beyond the rule of the join (exact name and district).
- The position of any reference point: every ring is shown as “position not verified”.
- Whether a record's subdistrict is right beyond the register's own code: the page checks the code against the record's district and the outlines, nothing more. For 187 of the 8,060 placed records the appraisal list itself names another district; they stand where the code puts them and the record's panel shows both statements.
- The outlines themselves: they are Administrative Area's navigation frames; no boundary was checked here.
- The English of the page beyond a first reading: it is a draft, as the help dialog says.
- Why the registrations file of Administrative Area shows no condominium registered in Phra Nakhon Si Ayutthaya while the appraisal list holds records there.
- The production page of the dataset: no production address was opened in this round.

## Earlier releases

- 0.1.1 (2026-12-25, cache tag `20261225-r2`): citymeter-shell 0.7.8; `npm test` 201 pass; hub checker 10 of 10.
- 0.1.0 (2026-12-25): first release; `npm test` 194 pass; LDS parity 124 values equal; the six data files rebuilt byte for byte; four views rendered locally in two languages and two sizes.
