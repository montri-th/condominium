# CityMETER Condominium — rules for whoever changes this repository

Release 0.1.1 (2026-12-25): citymeter-shell 0.7.8: the dataset picker lists this demo and the six others that joined with it.

Read `PRODUCT_STATEMENT.md` (who and what), `DATA_METHOD.md` (how each figure is made) and `handoff/VERIFICATION.md` (what was checked and what was not) before a change. Run `npm test` before and after it.

## What this demo is

A member of the CityMETER demo family (group **Land**, registry `research.TH.condominium`, production dataset `condo`), built from CityMETER · Housing Estate 0.4.2 (`montri-th/housingestate` @ `f7e08ebf`) on `citymeter-shell` 0.7.8. One grain: the **appraisal record id** of the Treasury Department's appraisal price list for condominium units, as CityMETER holds it.

## The rule of this release (shown at the owner's request)

1. **Every record is in the default view**, each labelled with its status and reason: passes the research register's count rule, or waits (area conflict · not in the area listings the register read).
2. **Every total gives both numbers**: N records of the appraisal list · M that pass the count rule (8,559 · 8,060 in this release). Area totals, map colours and the first finding use all records; the status filter gives M in one step.
3. **A point is drawn with the cue of a position that is not verified** — a ring without a centre dot and the words “ตำแหน่งยังไม่ยืนยัน / position not verified”. The centre dot is reserved for a position the register has verified; today there is none. Never draw a point the register holds or finds in conflict, or one outside the record's province. A shared point is one mark with its count, never the position of each record.
4. **No headline, finding or description says the country has N condominiums**, and no record is called open, operating, verified, official or current. A record is an entry of a price list.
5. **A price is an official appraisal** in baht per square metre with its announcement and effective dates. Never call it a market, asking or transaction price; never read the sets of earlier effective dates as a trend; never average across classes of unit.

## Numbers

- Never fabricate a number, date, source, name or link. Missing is not zero: a missing count or date reads “not stated”.
- Every figure carries dataset · source · date · boundary: one provenance line per view (`js/panel.js#provenance`).
- Join by id only (record ids, province and district codes). Never by a name, a near spelling or a distance. The one exception is declared in `DATA_METHOD.md` §3: a waiting record's district is the appraisal list's own label matched to the area index by the exact official name; the builder stops when one does not resolve.
- An id is a record, not a project. Do not merge ids into projects, and do not add records to the yearly registrations or the population: those are context from other registers.
- Do not infer sales, occupancy, footfall, income or demand.

## What stays out of every file

Telephone numbers, e-mail addresses, street addresses, personal names, researcher notes, review quotes, and every tab of internal analysis of the research master (brand profiles, offers, resident opportunity, resident and retail links). No link into the research workspace, no path or name of an input file, no production API address. The request behind this release is written as “at the owner's request” / “ตามที่เจ้าของขอ”, never quoted. `tests/publication-hygiene.test.js` enforces this.

## Design

- LDS 0.9.7 only (`design-intent.json`). Colours come from `assets/theme.css`; the data scale uses all 41 samples with the same HEX in the light and the dark theme; no opacity on a data colour; no decorative bracket or coloured left rail.
- Status is told by words and outline (solid: passes · dashed: waits), a use group by its series colour **and** its shape cue. Never by colour alone.
- Thai is the source language. English: text built from data is written in the page's language where it is built (`js/words.js`, `ctx.lang`); the static words of `index.html` and the control titles are in `js/lang-en.js`. Names the sources give in Thai only stay Thai, marked `lang="th"`.
- Areas for Thai readers in ไร่ or ตร.กม. if a release adds them.

## Shared shell

`js/shell/`, `navigation.css`, `trend.css` and the control icons are the family's `citymeter-shell` (`js/shell/manifest.json`). Never edit them here; they change in every repository at once. `tests/shell.test.js` is the family's.

## Over time

The area's context is read by relative URL from CityMETER · Administrative Area (`js/trend-view.js`): condominiums registered by year and people by month. This dataset ships no series of its own. If a later export carries real appraisal rounds per record, add a `citymeter-trend/1` file under `data/trend/` and check it with the hub's `check-trend.mjs`.

## Data changes

Fix data in the research sheet, export it, and rebuild with `scripts/build-data.py` (what is read is declared in `scripts/dataset.json`). Never edit `data/*.json` by hand. `data/build-report.json` lists the counts and example ids to send back to the sheet.

## Release

One version in `package.json`, `design-intent.json` and `handoff/product-brief.json`; one cache tag `YYYYMMDD-rN` on every file of `index.html`, equal to `releaseTag`. A release is not called published or verified from local results: the live check is written into `handoff/VERIFICATION.md` after the page is public (`scripts/verify-live.mjs`).

- Since release 0.1.1 (citymeter-shell 0.7.8, 2026-12-25, at the owner's request) the dataset picker of every demo lists this one and the six others that joined with it — Land: Condominium, Shophouse for Rent, Shophouse for Sale; Location: Market and Food Court; Living: Arts and Edutainment, Park, Temple — and the shell carries `js/shell/venue-campus.js` (a mall's whole campus in 3D). This page draws no mall campus: only the shell files change.
