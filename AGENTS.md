# CityMETER Condominium — rules for whoever changes this repository

Release 0.2.0 (2026-12-25): the price first. One national price scale on the map, the reading beyond the average, every record's price floor by floor as a section of its building, and the same floors on the 3D building where the record is tied to one (citymeter-shell 0.8.0, `installPlaceBuildings`). A province opens into its districts and a district into its subdistricts (แขวง/ตำบล), the same reading one level down (citymeter-shell 0.8.0, `js/shell/subareas.js`).

Release 0.2.1 (2026-12-25): citymeter-shell 0.8.1: the dataset picker also lists Resident, in Living.

Release 0.2.2 (2026-12-25): citymeter-shell 0.8.2: the dataset picker also lists Road Accessibility, in Living.

Read `PRODUCT_STATEMENT.md` (who and what), `DATA_METHOD.md` (how each figure is made) and `handoff/VERIFICATION.md` (what was checked and what was not) before a change. Run `npm test` before and after it.

## What this demo is

A member of the CityMETER demo family (group **Land**, registry `research.TH.condominium`, production dataset `condo`), built from CityMETER · Housing Estate 0.4.2 (`montri-th/housingestate` @ `f7e08ebf`). One grain: the **appraisal record id** of the Treasury Department's appraisal price list for condominium units, as CityMETER holds it. The page answers where appraisal prices are high and low, what an area holds beyond its median, and what a building's price is floor by floor.

## The rules of the page (shown at the owner's request)

1. **Every record is in the default view**, each labelled with its status and reason: passes the research register's count rule, or waits (area conflict · not in the area listings the register read).
2. **Every total gives both numbers**: N records of the appraisal list · M that pass the count rule (8,559 · 8,060 in this release). The status filter gives M in one step.
3. **The first finding of every view starts from the price**, never from the count of records (`js/area-insight.js`). Every price is drawn on **one national scale** (`js/scales.js#createPriceScale`): the same price has the same colour on a province, a district, a mark, a slab of the section and a floor of the 3D building.
4. **n stands beside every figure.** A figure about prices counts the records with a residential price (“แห่ง”). One rule for a province, a district and a subdistrict: a figure is shown from one priced record up; from fewer than 5 it keeps its colour, carries a dashed outline and “จาก N แห่ง”, and takes no place in a ranking; from 5 the outline is solid. No area with a price stays without a colour, at the owner's request: never put a minimum number of prices in front of a colour. At the subdistrict level two things alone wait for five prices: the block of price tiers and the line of an upper group a low median hides — below five the panel gives the median with its n and lists the records one by one with their own prices (`js/sublevel.js`). Missing is never 0: “no price” (hatch), “no record” (bare), “ยังไม่ทราบ” (hatch: no record placed in a subdistrict while records of its district have no subdistrict), “ไม่มีในบัญชี” for a floor.
5. **A reading of purchasing power is an inference from a proxy.** It carries the chip “อนุมาน / Inference” and the sentence `PROXY` of `js/reading.js`: the government's appraisal price stands for the price level of the homes, not for what the residents earn. Never write income, income level, spending, spending readiness, willingness to pay or demand of the residents. The sentence “what it means for a decision” is chosen by the figures alone (`js/reading.js`; `tests/reading.test.js` holds a case of each rule) — change a rule and its test together.
6. **A mark says where it stands by its shape**: a solid disc only on a building the data ties to that record alone; a ring (open centre) at the list's reference point, with the words “ตำแหน่งยังไม่ยืนยัน / position not verified”; a number in a ring for records that share the point, never the position of each. Never draw a point the register holds or finds in conflict, or one outside the record's province.
7. **Floors are the list's own.** One slab per level, the price on every priced slab; a floor without a price keeps its word; a floor name no rule reads is listed as written; no window, no size, no guess of a floor's use (`js/section.js`). A floor another price round names and the open one does not is drawn all the same, never with a price or a colour of the scale: “ไม่มีในบัญชีรอบนี้” and what that round calls it; the section lists every floor the building on the map is divided into. On the map a building is drawn by floor only when it is the record's own; a building several records match never is; a height the map does not have is said to be estimated (`js/floor-stack.js`).
8. **No headline, finding or description says the country has N condominiums**, and no record is called open, operating, verified, official or current. A record is an entry of a price list.
9. **A price is an official appraisal** in baht per square metre with its effective round beside it. Never call it a market, asking or transaction price; never read the sets of earlier effective dates as a trend; never mix residential units with another class in one figure.

## Numbers

- Never fabricate a number, date, source, name or link. Missing is not zero: a missing count or date reads “not stated”.
- Every figure carries dataset · source · date · boundary: one provenance line per view (`js/panel.js#provenance`).
- Join by id only (record ids, province and district codes). Never by a near spelling or a distance. Three exceptions are declared in `DATA_METHOD.md` and nowhere else: a waiting record's district is the appraisal list's own label matched to the area index by the exact official name (§3); a record's building comes from the building study, published by the same name or at a probability of 0.5 or more and worded with its method (§4); a record's units come from the land register by exact name and district, only where the name is alone on both sides (§8). The builder stops when a label does not resolve; do not widen any of the three.
- **A record's subdistrict** is the official code the research register gives it, checked against the record's own district by the family's shared module (`js/sublevel.js#placeRecords` → `js/shell/subareas.js#assignSubareas`). Never place a record by a name, and never by a point nobody verified (this release holds no verified point). A counted record whose appraisal list names another district than the register's code, while nobody has verified the point of that code, stands in the list's district with no subdistrict, pin or 3D building and shows both statements (187 records; `scripts/build-data.py` `moved`, `js/model.js` `placedByCode`). A record without a subdistrict (the 499 waiting records and those 187) stays counted in its district and is named in one line (“ยังระบุแขวง/ตำบลไม่ได้ N แห่ง”): never dropped, never spread over the subdistricts.
- An id is a record, not a project. Do not merge ids into projects, and do not add records to the yearly registrations, the units or the population: those are other registers.
- Do not infer sales, occupancy, footfall, income or demand. A price level is read only as the labelled proxy of rule 5.
- People, dayparts, competitors, complements and a forecast come with the family's shared market module. Do not build them here.

## What stays out of every file

Telephone numbers, e-mail addresses, street addresses, personal names, researcher notes, review quotes, the names of buildings in OpenStreetMap, unit and house numbers inside floor names, and every tab of internal analysis of the research master (brand profiles, offers, resident opportunity, resident and retail links). No link into the research workspace, no path or name of an input file, no production API address. Building and floor names of the appraisal list are published: the section is made of them. The request behind a release is written as “at the owner's request” / “ตามที่เจ้าของขอ”, never quoted. `tests/publication-hygiene.test.js` enforces this.

## Design

- LDS 0.9.7 only (`design-intent.json`). Colours come from `assets/theme.css`. A price uses the LDS scale `price`, a count the scale `count`: all 41 samples, the same HEX in the light and the dark theme, no opacity on a data colour, no formula for a theme; `scripts/check-lds-parity.mjs` checks both sample by sample. No decorative bracket or coloured left rail.
- Status is told by words and outline (solid: passes · dashed: waits), a use group by its series colour **and** its shape cue, a mark's place by its shape. Never by colour alone.
- Text is 12 px or more and nothing overflows at 393 px. Thai is the source language, written for a reader who is not technical. English: text built from data is written in the page's language where it is built (`js/words.js`, `ctx.lang`); the static words of `index.html` and the control titles are in `js/lang-en.js`. Names the sources give in Thai only stay Thai, marked `lang="th"`.
- Areas for Thai readers in ไร่ or ตร.กม. if a release adds them.

## Shared shell

`js/shell/`, `navigation.css`, `trend.css`, `subareas.css` and the control icons are the family's `citymeter-shell` (`js/shell/manifest.json`). Never edit them here; they change in every repository at once. `tests/shell.test.js` is the family's. This tree carries the whole of shell 0.8.0 (build 2), byte for byte: the place-building part (`js/shell/venue-campus.js`) and the district → subdistrict part (`js/shell/subareas.js`: the store of outlines, the assignment of rows, the map layers). The page writes no geometry code of its own for districts or subdistricts: `js/sublevel.js` makes the price reading one level down, `js/area-cues.js` adds the three cues that are not a colour (zero, fewer than five, a hidden upper group) as lines over the shell's own outlines, and the chips are the page's (the price, its colour and the n). Every GeoJSON source of the page and of the shell sets `GEOJSON_MAXZOOM` (`tests/release.test.js`).

## Other demos this page reads (by relative URL, never copied)

- CityMETER · Administrative Area: condominiums registered by year (`condo-registrations.json`), the department's monthly registration reports by the month of the report (`condo-registrations-month.json`, `condo-registrations-month-units.json`) and people by month (`js/trend-view.js`). A year that is not over is never compared with a full year; the plain counts under the chart are read from the files with the files' own definitions, never typed; the yearly segments and the monthly files are never joined into one line. This dataset ships no series of its own; the sets of earlier effective dates are not one.
- CityMETER · Administrative Area: the outlines of a province's districts and subdistricts (`data/subdistricts/<CODE>.json`, through `js/shell/subareas.js`). A site without them says so once, keeps the province's own colour, the district chips and every list, and does not open the subdistrict level.

## Data changes

Fix data in the research sheet, export it, and rebuild with `scripts/build-data.py` (what is read is declared in `scripts/dataset.json`; the command is in `DATA_METHOD.md` §16). `--check` proves the tree holds the builder's bytes; `--sheet` writes the tables that go back to the research sheet. Never edit `data/*.json` or `data/floors/*.json` by hand. A new form of floor name gets a worked case in `scripts/floor_labels.py` first. `data/build-report.json` lists the counts and example ids to send back to the sheet.

## Release

One version in `package.json`, `design-intent.json` and `handoff/product-brief.json`; one cache tag `YYYYMMDD-rN` on every file of `index.html`, equal to `releaseTag`; every module of `js/` in the import map. A release is not called published or verified from local results: the live check is written into `handoff/VERIFICATION.md` after the page is public (`scripts/verify-live.mjs`).

- 0.1.1 (citymeter-shell 0.7.8, 2026-12-25, at the owner's request): the dataset picker of every demo lists this one and the six others that joined with it.
- 0.2.0 (2026-12-25, at the owner's request): price first, the section floor by floor, marks tied to buildings, the floors on the 3D building; data files `data/floors/*.json` (64) and four new columns in `data/records.json`. Before its release the tree took the whole of citymeter-shell 0.8.0 and the subdistrict level (cache tag `20261225-r4`, the data files unchanged). Then, at the owner's request, the 187 records whose list names another district moved to the list's district (cache tag `20261225-r5`, data rebuilt). The same tag also carries: 99 records linked to the building that carries exactly their name in the national OpenStreetMap extract; the corrected accuracy of the links by size (about 8 of 10, not 9: `DATA_METHOD.md` §4); and the drawing order — the linked buildings and the floors are installed before the grey context (`beforeId: CITY_LAYER`), because a see-through building writes its depth and hides whatever is drawn after it. Keep that order (`tests/floor-stack.test.js`).
- Since release 0.2.1 (citymeter-shell 0.8.1, 2026-12-25, at the owner's request) the dataset picker also lists Resident, in Living.
- Since release 0.2.2 (citymeter-shell 0.8.2, 2026-12-25, at the owner's request) the dataset picker also lists Road Accessibility, in Living.
