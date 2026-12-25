# Verification record — release 0.2.0 (2026-12-25)

**Release 0.2.0 (2026-12-25, cache tag `20261225-r3`):** the price first, the section floor by floor, marks tied to buildings, the floors on the 3D building. Everything below was run on the build machine from the files of this release. Nothing here is a check of a public page: the release has not been pushed or published.

## Automated

- `npm test`: 263 tests, 263 pass, 0 fail (run 2026-12-25 on this tree, after the last change).
- `check-new-demo.mjs` of the demo hub (with CityMETER · Hotel as the family for comparison): **10 of 11 checks pass** — files, discovery, languages, versions (0.2.0 three times, one cache tag), identity, trend, trend-files, hygiene, campus, budget (166 files on the portal of a budget of 250). **The shell check fails, as expected for now:** this tree carries citymeter-shell 0.8.0 (25 files, with the final `js/shell/venue-campus.js`), while the family repository and the hub's starter still name 0.7.8. It passes once the family carries 0.8.0.
- LDS parity (`scripts/check-lds-parity.mjs` against the approved LDS 0.9.7 base file, SHA-256 `d3085cbc…5432d96`, and the Location Intelligence Profile, SHA-256 `5d485604…c9efc3b`): 139 values equal, 0 different. The `price` scale is among them, sample by sample.
- Data rebuild (`scripts/build-data.py … --check`): the builder was run again into a scratch folder from the same inputs; the 70 files of `data/` (six files and the 64 floor files) came out byte for byte the same as those of this tree.
- Floor names (`python3 -I scripts/floor_labels.py`): 44 worked cases, none wrong.
- The browser's section model against the builder (`tests/section.test.js`): for every one of the 8,559 records, the floors with a residential price and the top floor computed from `data/floors/` equal the record's row in `data/records.json`.
- Data build (`data/build-report.json`): 246,397 rows of the appraisal export read; 8,559 record ids; every one of the register's 8,346 ids is in the export; the records that pass the count rule equal the 8,060 rows the register's catalogue marks; every record is in one province and one district; every drawn point is within 50 m of the register's copy where the register holds one.

## Rendered locally

Rendered on 2026-12-25 in headless Chrome (Playwright, software rendering) from a local static server, with CityMETER · Administrative Area and CityMETER · Hospital beside it.

Two stand-ins, because the real things were out of reach of the build machine:

- **The base map.** Its tile host cannot be reached, so the map's own layers and the OpenStreetMap buildings did not load. The 3D buildings in these renders come from cached CityMETER building tiles, fed to the page in the place of the base map's building layer. The page's code path is the real one; the footprints and heights are not those a reader will see.
- **The registrations by year and by month.** Administrative Area's three files (`condo-registrations.json` with its second segment, `condo-registrations-month.json`, `condo-registrations-month-units.json`) were built on the same day on a branch of that repository and are not published yet. The first twenty views were rendered with files of the same shape made here; the registrations block was then rendered again with copies of the three branch files (Thai 1440 × 900, the country and Bangkok; English 393 × 740). The page read them without a change on their side. Its figures move with the files: the branch still counts one repeated entry twice (2568: 129, to become 128).

Twenty views, each with no console error, no failed request for a file of its own, no sideways scroll, no text beyond its panel, and — on the English ones — no Thai outside the names the sources give in Thai only:

| View | Size and theme |
|---|---|
| The country by price | Thai 1440 × 900 light and dark · English 393 × 740 · Thai 393 × 740 |
| Bangkok: districts by price, the districts whose median hides top-tier units | Thai 1440 × 900 light and dark · English 393 × 740 · the whole panel · the comparison charts |
| Pathum Wan district | Thai 1440 × 900 light |
| Bangkok Noi and Bang Phli: a low median with top-tier condominiums | Thai 1440 × 900 light · the whole panel of Bangkok Noi |
| 185 ราชดำริ: the section, the floors on the 3D building, a floor read in both | Thai 1440 × 900 light and dark · English 393 × 740 · the whole panel |
| A record with two buildings drawn by floor; a record with three buildings in the colour of its median | Thai 1440 × 900 light |

- Text size: no text under 12 px, apart from the shell's back button on the phone sheet, which the shell shows as an icon with its word hidden.
- Long names on map tags end with an ellipsis; the whole name is in the tag's title.
- Every view ends with the sentence of what the figures mean for a decision, under the chip “อนุมาน / Inference”, and then the one provenance line.
- 185 ราชดำริ again after the floors of another round were added to the section: floors 35 and 34 read “ไม่มีในบัญชีรอบนี้ · รอบปี 2562: ส่วนกลาง”, grey like the two top slabs of the building on the map.
- The pictures were looked at one by one. Three things were corrected after looking: the counter of condominiums on screen left out the open record whose building is drawn; a Thai name on a map tag of an English page carried no language mark; the comparison chart gave a rank to provinces with fewer than five prices.

## Not covered by this local render

- **The real base map**: OpenStreetMap footprints, heights and labels through OpenFreeMap. The links were made on the real tiles (the building study), but the page drawing those buildings by floor has not been seen. It needs a check in a browser that reaches the tile host: a record tied by name, one tied by size, one with several buildings, one whose map height is the default.
- The three registration files once Administrative Area has published them: read here from copies of its branch; the contract is tested with fixtures of the same shape (`tests/trend-view.test.js`).
- The district outlines on the portal (`../hospital/data/frames/`): read locally from the Hospital demo beside this one.
- Touch gestures, a screen reader, and browsers other than headless Chrome.
- The public page, the family's dataset menu and the hub entry.

## Live

Not recorded here yet: the byte check against the live page (`scripts/verify-live.mjs`) and the walk of the live page are written into this file after the release is published.

## Not checked

- Whether a record's building exists, is complete or is still registered (no field visit).
- Each link of a record to a building: the rule was measured on 371 records whose building is known by name (91.6% right at probability 0.5 or more); no link was checked on site.
- The number of units of a record beyond the rule of the join (exact name and district).
- The position of any reference point: every ring is shown as “position not verified”.
- The English of the page beyond a first reading: it is a draft, as the help dialog says.
- Why the registrations file of Administrative Area shows no condominium registered in Phra Nakhon Si Ayutthaya while the appraisal list holds records there.
- The production page of the dataset: no production address was opened in this round.

## Earlier releases

- 0.1.1 (2026-12-25, cache tag `20261225-r2`): citymeter-shell 0.7.8; `npm test` 201 pass; hub checker 10 of 10.
- 0.1.0 (2026-12-25): first release; `npm test` 194 pass; LDS parity 124 values equal; the six data files rebuilt byte for byte; four views rendered locally in two languages and two sizes.
