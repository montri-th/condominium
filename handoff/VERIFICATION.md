# Verification record — release 0.1.1 (2026-12-25)

**Release 0.1.1 (2026-12-25, cache tag `20261225-r2`):** citymeter-shell 0.7.8 (25 files; the picker lists 47 demos). `npm test`: 201 pass, 0 fail. The data files are those of release 0.1.0; everything below was recorded for that release unless it says otherwise.

Everything below was run on the build machine from the files of this release. Nothing here is a check of a public page: the release has not been published.

## Automated

- `npm test`: 194 tests, 194 pass, 0 fail (run 2026-12-25 on this tree).
- `check-new-demo.mjs` of the demo hub (with the family's shell for comparison): all 10 checks pass — files, shell (24 files of citymeter-shell 0.7.7), discovery, languages, versions, identity, trend, trend-files, hygiene, budget (92 files on the portal of a budget of 250).
- LDS parity (`scripts/check-lds-parity.mjs` against the approved LDS 0.9.7 base file, SHA-256 `d3085cbc…5432d96`, and the Location Intelligence Profile, SHA-256 `5d485604…c9efc3b`): 124 values equal, 0 different.
- Data rebuild: the builder was run again into a scratch folder from the same two inputs; the six files of `data/` came out byte for byte the same as those of this tree.
- Data build (`data/build-report.json`): 246,397 rows of the appraisal export read; 8,559 record ids; every one of the register's 8,346 ids is in the export; the records that pass the count rule equal the 8,060 rows the register's catalogue marks; every record is in one province and one district; every drawn point is within 50 m of the register's copy where the register holds one.

## Rendered locally

Rendered on 2026-12-25 in headless Chrome (Playwright) from a local static server, with CityMETER · Administrative Area beside it for the area's context. The basemap's tile host cannot be reached from the build machine, so the base map was blank and only the page's own layers drew.

| View | Ready after | Console errors | Failed requests for own files | `__citymeterI18n.missing` |
|---|---|---|---|---|
| Thai, light theme, 1440 × 900 | 3.2 s | 0 | 0 | — |
| English, dark theme, 1440 × 900 | 3.3 s | 0 | 0 | empty |
| Thai, light theme, 393 × 740 | 1.2 s | 0 | 0 | — |
| English, dark theme, 393 × 740 | 1.0 s | 0 | 0 | empty |

- An earlier run of the same four views on the same day became ready in 0.7–1.1 s; the machine was shared with other work during the run recorded above.
- In all four: no sideways scroll, no text beyond its panel, no text cut by its box, no text smaller than 12 px, no notice of a missing file; the map canvas was on the page. On the two desktop views the two area-context charts (condominiums registered by year, people by month) were in the panel.
- The first screen says what is counted and how many wait. Thai desktop: “8,559 รายการในบัญชีราคาประเมิน · 8,060 ผ่านเกณฑ์นับของทะเบียนวิจัย … รอตรวจ 499 รายการ: พื้นที่ขัดแย้ง 286 · ไม่อยู่ในรายการรายพื้นที่ 213”. English phone dock: “8,559 appraisal records · 8,060 pass the count rule · 499 wait”.
- English pages: no Thai text was left outside the names the sources give in Thai only. The one Thai attribute is the title of the shell's link to the Thai page.
- Twelve more views were rendered the same way with no console error, no failed request, no text beyond its panel and an empty `missing` list on the English ones: Bangkok (`?at=BKK`); Chatuchak district in Thai and in English dark; Chatuchak on a phone in English; a record with a shared reference point (desktop and phone); a waiting record in English; the table under the “waits” filter; the phone sheet in both languages; Phra Nakhon Si Ayutthaya, where the view states that the two sources disagree; the record list of a district.
- The screenshots of the four views were looked at after this run. Those of the extra views were looked at during the work; after the last change the record view, the Bangkok chip on a phone and the district view on a phone were looked at again.

## Not covered by this local render

- The base map, its 3D buildings and every label the map itself draws from the basemap's fonts: the names of single records at high zoom and the number inside the ring of a shared point. The rings, the province colours and the area chips were seen.
- Touch gestures, a screen reader, and browsers other than headless Chrome.
- The public page, the family's dataset menu and the hub entry.

## Live

Not recorded here yet: the byte check against the live page (`scripts/verify-live.mjs`) and the walk of the live page are written into this file after the release is published.

## Not checked

- Whether a record's building exists, is complete or is still registered (no field visit, no check against the land register per record).
- The position of any reference point: every point is shown as “position not verified”.
- The English of the page beyond a first reading: it is a draft, as the help dialog says.
- Why the registrations file of Administrative Area shows no condominium registered in Phra Nakhon Si Ayutthaya while the appraisal list holds 41 records there.
- The production page of the dataset: no production address was opened in this round.
