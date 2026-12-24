# Handoff — CityMETER · Condominium

Read in this order: `../AGENTS.md` (rules) → `../PRODUCT_STATEMENT.md` (who and what) → `../DATA_METHOD.md` (how each figure is made) → `product-brief.json` (the same facts for a machine) → `VERIFICATION.md` (what was checked, and what was not).

- `npm test` before any change; one task at a time; keep the family rules of `../AGENTS.md`.
- What belongs to this dataset: `../scripts/dataset.json`, `../scripts/build-data.py`, `../data/`, and in `../js/` the modules `model.js`, `words.js`, `profile-model.js`, `panel.js`, `charts.js`, `area-insight.js`, `record-points.js`, `trend-view.js`, `ask.js`, `lang.js`, `lang-en.js`, `app.js`. The rest of `../js/` is the family's code of this demo kind, and `../js/shell/` is the shared shell (never edited here).
- Data changes are made in the research sheet, then rebuilt with `../scripts/build-data.py`. `../data/build-report.json` lists what to send back to the sheet.
- This release shows every record with its status and draws reference points as “position not verified”, at the owner's request (`../DATA_METHOD.md` §2 and §4).
- Not done here: the repository on GitHub, the live page, the family's dataset menu and hub entry. `handoff-manifest.json` is written by `npm run handoff:manifest` once the tree is a git repository.
