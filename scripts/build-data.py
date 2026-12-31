#!/usr/bin/env python3
"""CityMETER · Condominium — the demo's data, built from the research master, the appraisal export and the family's frames.

    python3 -I scripts/build-data.py --master <xlsx export of the research master> --master-sha256 <receipt> \
        --appraisal <csv, the appraisal export> --appraisal-sha256 <receipt> \
        --family <checkout of montri-th/housingestate at the commit of handoff/product-brief.json builtFrom> \
        --family-commit <that commit> --read-on YYYY-MM-DD --links <csv, the building study> --links-sha256 <receipt> \
        --links-read-on YYYY-MM-DD [--alias NAME=COLUMN] [--no-points] [--sheet <folder>] [--out data | --check]

When only scripts/building-checks.json changed, scripts/apply-building-checks.py brings the published files up to date
without the inputs below; a full build reads the same file and gives the same links.

Inputs (none of them enters the repository):
  --master     the research master “CityMETER Condominium Thailand — Research Master” (registry research.TH.condominium)
               as one .xlsx export. Three tabs are read: 07_PRODUCTION (one row per appraisal record id the master read
               from CityMETER's area listings: the area CityMETER shows it in, the master's area and point statuses and
               its second point check), 19_POINT_QUEUE (the ids whose point is under review), MCP_SPATIAL_POLICY
               (the count rule) and 16_PLACE_HISTORY_DOL_CONDO (the Department of Lands' page of each condominium: its
               number of units). No tab of internal analysis is read.
  --appraisal  the appraisal export: the Treasury Department's official appraisal prices of condominium units as
               CityMETER's condominium dataset holds them, one row per record × building × floor × effective date.
               Read as a stream, one pass.
  --links      the study that matched the drawn records with buildings on the map (dataset.json `building`): the method,
               the probability, the distance and one point inside each building. Its building names stay out. The records
               of scripts/building-checks.json, looked at one by one, take the buildings named there instead
               (scripts/building_checks.py).
  --family     the frames of the family (data/area-index.json, data/provinces.geojson), never drawn here.

What it writes: data/condos.json, data/records.json, data/record-points.json, data/floors/<xx>.json (64 files: the prices
of every record floor by floor), the family's frames and data/build-report.json. `--check` builds the same files into a
temporary folder and compares them with the tree byte for byte. `--sheet <folder>` also writes the tables that go back to
the research sheet (building links, price summary, units, floor names that do not read).

What the builder reads is declared in scripts/dataset.json, never in code:
  count     the master's own count rule (MCP_SPATIAL_POLICY count_unit, count_eligibility): a distinct appraisal record
            id, counted in the area CityMETER shows it in (the subdistrict code of 07_PRODUCTION; its first four digits
            are the district, its first two the province), leaving out the ids with an area conflict. An id is an
            appraisal record, never a project: some projects have several ids.
  status    at the owner's request the page shows EVERY record of the appraisal export, each with its status: `counted`
            (passes the count rule), `area_conflict` (the master holds the id: its area statements conflict) or
            `no_area` (an id of the appraisal export that the area listings the master read do not hold). The numbers
            of both are in every total: N records · M that pass the count rule.
  area      where the page shows a record (dataset.json `area`): a counted record in the area of the count rule; a
            waiting record, and a counted one whose list names another district than the register's code while nobody has
            verified the point of that code, in the district and province the appraisal list itself states for it, matched
            to the family's index by the exact official name. Every record is in exactly one province and one district.
  point     the point the appraisal export records for the record id itself. The master has selected no point for
            publication (its points are candidate links observed in the provider's tile); at the owner's request the
            point is drawn with the cue “position not verified”, unless the master holds the point or the record's
            area, the master's queue or second check finds its province in conflict, or it lies outside the record's
            province (2 km of tolerance at a border). A record without a drawn point stays in its area.
  groups    the groups of the page, each an explicit list of the use labels the appraisal base writes (condo_use).

Prices. An appraisal price is the Treasury Department's official appraisal in baht per square metre — never a market
price, a selling price or a transaction. The export holds a record's price rows under one announcement date and up to
four effective dates; each effective date is one set. The set shown first is that of the latest effective date; the
earlier sets are listed under their own effective date and are never read as a trend. The classes of dataset.json
`floorClasses` keep residential units apart from commercial and office units and from private parking, and nothing is
averaged across them. A row without a price or priced 0 enters no range. A median over several records is the median
of their own medians for residential units (latest set), with n and the range of the announcement dates beside it.
Every price is read on one national scale (dataset.json `price`): percentiles of those medians. A record is of the tier
its own median falls in; an area also says its upper level (the 90th percentile of its records' highest residential
price) and how many of its records hold a unit priced in the country's top 10 %.

Floors. scripts/floor_labels.py reads the floor names of a building into levels; dataset.json `section` says what a row
prices (room, two-floor unit, balcony, shop, parking …). Prices that are equal on one floor stand together. A floor name
that does not read is listed as it stands with its price, never dropped.

Not published (dataset.json `notPublished`): the street address, the unclassified second name of the base, the class label
of a price row and the unit numbers some floor names carry, internal area ids, the price percentiles the master copied
from production (they mix every class and set), every source and tile address of the master, the research coordinates and
notes of the point queue, the names buildings have in OpenStreetMap, and every tab of internal analysis.
"""
import argparse, csv, hashlib, importlib.util, json, math, re, sys, tempfile, unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import openpyxl
from shapely.geometry import Point, shape
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((Path(__file__).resolve().parent / 'dataset.json').read_text(encoding='utf-8'))
CHECKS = Path(__file__).resolve().parent / 'building-checks.json'
LINKS = Path(__file__).resolve().parent / 'building-links.json'
PLANS = Path(__file__).resolve().parent / 'building-plans.json'
_spec = importlib.util.spec_from_file_location('building_checks', Path(__file__).resolve().parent / 'building_checks.py')
building_checks = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(building_checks)
_spec = importlib.util.spec_from_file_location('floor_labels', Path(__file__).resolve().parent / 'floor_labels.py')
floor_labels = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(floor_labels)
csv.field_size_limit(10 ** 9)

APPRAISAL_COLUMNS = ['id', 'name_th', 'name_en', 'address', 'building_count', 'floor_count', 'condo_use', 'building_name', 'floor_name',
                     'appraisal_price', 'announced_date', 'effective_date', 'floor_type', 'district_id', 'lat', 'lng', 'condo_type',
                     'floor_condo_type', 'province_id', 'province_name_th', 'district_name_th']
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
ISO = re.compile(r'^\d{4}-\d{2}-\d{2}$')
PHONE = re.compile(r'(?<!\d)(?:\+66|0)\d{1,2}[\s\-.]?\d{3}[\s\-.]?\d{3,4}(?!\d)')
# A listing under a person's own name (a title, a given name and a family name, nothing else) would be shown without it.
PERSON = re.compile(r'^\s*(?:นาย|นางสาว|นาง|น\.ส\.)\s?[ก-๙]{2,20}\s+[ก-๙]{2,25}\s*$|^\s*(?:Mr|Mrs|Ms|Miss)\.?\s+[A-Z][a-z]+\s+[A-Z][a-z]+\s*$')
TH_BOX = (97.0, 5.3, 106.0, 20.8)
COHORTS = ['counted', 'area_conflict', 'no_area']
POINT_CODES = ['verified', 'unverified', 'held', 'conflict', 'outside', 'none']
LINK_METHODS, LINK_STATUS = building_checks.LINK_METHODS, building_checks.LINK_STATUS
SHARDS = 64


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def day(v):
    """A date cell as YYYY-MM-DD ('' when absent or unreadable)."""
    if isinstance(v, (datetime, date)):
        return v.strftime('%Y-%m-%d')
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', text(v))
    return f'{m[1]}-{m[2]}-{m[3]}' if m else ''


def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def whole(v):
    """A count cell as an int, None when the cell is empty (missing is never 0)."""
    x = num(v) if text(v) != '' else None
    return None if x is None else int(round(x))


def clean_name(v):
    """A record's name as the base writes it, with its stray spaces folded."""
    return re.sub(r'\s+', ' ', text(v)).strip()


def median(values):
    """The median of a list, to the whole baht (the half goes up)."""
    v = sorted(values)
    n = len(v)
    if not n:
        return None
    m = v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2
    return int(math.floor(m + 0.5))


def table(wb, tab, columns):
    """Rows of a tab as dicts under the builder's names ({ours: the master's header}); the tab's size and SHA-256."""
    if tab not in wb.sheetnames:
        sys.exit(f'The export has no tab {tab}')
    rows = [list(r) for r in wb[tab].iter_rows(values_only=True)]
    while rows and all(v in (None, '') for v in rows[-1]):
        rows.pop()
    head = [text(h) for h in rows[0]]
    for ours, theirs in columns.items():
        if theirs not in head:
            sys.exit(f'{tab}: the master has no column {theirs!r} (scripts/dataset.json `columns`, or --alias {ours}=…)')
    at = {ours: head.index(theirs) for ours, theirs in columns.items()}
    out = [{ours: (r[i] if i < len(r) else None) for ours, i in at.items()} for r in rows[1:] if any(v not in (None, '') for v in r)]
    digest = hashlib.sha256(json.dumps(rows, ensure_ascii=False, default=str).encode('utf-8')).hexdigest()
    return out, {'rows': len(out), 'columns': len(head), 'sha256': digest}


def floor_class(tokens):
    """The class of a price row (dataset.json `floorClasses`): 'residential', 'nonresidential', 'parking' or ''."""
    fc = CONFIG['floorClasses']
    for name in fc['order']:
        rule = fc[name]
        if 'any' in rule and any(t in tokens for t in rule['any']):
            return name
        if 'exact' in rule and sorted(tokens) == sorted(rule['exact']):
            return name
    return ''


def percentile(ordered, p):
    """The p-th percentile (0–100) of an ascending list by nearest rank: always a value of the list."""
    return ordered[max(0, math.ceil(p / 100 * len(ordered)) - 1)] if ordered else None


# ---- floor by floor ------------------------------------------------------------------------------------------------
KINDS = CONFIG['section']['kinds']
KIND_ORDER = {k['id']: i for i, k in enumerate(KINDS)}
STOREYS = CONFIG['section']['storeys']
ROOMS = re.compile(r'(?:room|penthouse)(?:[*+@]|$)')
VIEWS = [v for v in CONFIG['section']['views'] if v['words']]
LATIN = {'เอ': 'A', 'บี': 'B', 'ซี': 'C', 'จี': 'G', 'เอ็ม': 'M', 'แอล': 'L', 'แอลจี': 'LG', 'พี': 'P', 'เอ็กซ์': 'X', 'ก': 'A'}


def kinds_of(tokens, label):
    """What a price row prices: one main kind, with the kinds priced together with it (dataset.json `section.kinds`)."""
    held, words = set(tokens), re.sub(r'[\s|]+', '', label)
    main, extra = '', []
    for k in KINDS:
        if not held & set(k['any']) or held & set(k.get('unless', [])) or (k.get('with') and not set(k['with']) <= held) or held & set(k.get('without', [])):
            continue
        if k.get('words') and not re.search(k['words'], words):
            continue
        if not main:
            main = k['id']
        elif k.get('adds'):
            extra.append(k['id'])
    return [main or 'other', *extra]


def storeys_of(kind, label):
    """How many floors one unit of the row takes: the number its label states, 1 when it states none (dataset.json `section.storeys`)."""
    words = re.sub(r'[\s|]+', '', label)
    if kind not in STOREYS['of']:
        return 1
    m = re.search(STOREYS['count'], words)
    return int(m[1]) if m else 2 if re.search(STOREYS['two'], words) else 1


def view_of(label, part):
    words = re.sub(r'[\s|]+', '', f'{label} {part}')
    return next((v['id'] for v in VIEWS if re.search(v['words'], words)), '')


def building_label(raw):
    """A building's name as the list means it: '' for the only building. A spreadsheet turned names such as “1-4” into dates and stored their serial numbers: read back."""
    name = floor_labels.tidy(raw)
    if name in ('', '(อาคารเดียว)'):
        return ''
    if re.fullmatch(r'\d{5}', name):
        d = date.fromordinal(date(1899, 12, 30).toordinal() + int(name))
        return f'{d.month}-{d.day}' if d.year >= 2018 else f'{d.month}-{d.year % 100}'
    return name


def default_floor(level):
    """The name a level has when the list's own name says nothing more: '12A', 'G', 'B1', 'roof' (the page words them)."""
    if level >= floor_labels.ATTIC or level in (floor_labels.GROUND, floor_labels.MEZZANINE):
        return ''
    if level < 0:
        return f'B{int(-level)}' if level == int(level) else ''
    return str(int(level)) if level == int(level) else (f'{int(level)}A' if level * 2 == int(level * 2) else '')


def own_floor_name(token):
    """A floor name of one floor as the list writes it, in the letters the page uses: ชั้น12เอ → 12A, พี3 → P3."""
    t = re.sub(r'^(?:สำนักงาน)?(?:ชั้นที่|ชั้น|ที่)\s*', '', floor_labels.public_name(token)).strip()
    t = re.sub(r'(แอลจี|เอ็กซ์|เอ็ม|แอล|เอ|บี|ซี|จี|พี|(?<=\d)ก)', lambda m: LATIN[m[1]], t)
    return re.sub(r'\s+', '', t) if re.fullmatch(r'[A-Z]{0,2}\s*\d{0,3}(?:\.\d)?\s*[A-Z]{0,2}', t) else ''


def class_word(kinds, storeys, views):
    """One class of the drawing as a word: 'room', 'room+balcony', 'penthouse*2' (a unit of two floors), 'room@sea' (one view of the floor)."""
    views = views - {''}
    kinds = sorted(kinds, key=KIND_ORDER.get)
    return '+'.join(kinds) + (f'*{storeys}' if storeys > 1 else '') + (f'@{next(iter(views))}' if len(views) == 1 else '')


def section_of(rows, readers):
    """
    The buildings of one price set, each [name, levels, unpriced, units of several floors, unread, floor names] without its empty tail:
      levels       [level, class, price, class, price …] from the top down: the prices of a floor side by side
      unpriced     [class, from, to]: runs of floors the list names without a price
      units of several floors   [class, price, lowest level, highest level]
      unread       [floor name, class, price]: names no rule reads
      floor names  {level: the list's own name} where it says more than the level (P3, 12B)
    """
    by_name = defaultdict(list)
    for r in rows:
        by_name[r['building']].append(r)
    out, unread = [], Counter()
    for raw, items in by_name.items():
        reader = readers[raw]
        cells, plain, lost, names = defaultdict(lambda: defaultdict(lambda: [set(), set(), 1])), defaultdict(set), Counter(), {}
        tall = defaultdict(lambda: [set(), set(), 2])
        read = []
        for r in items:
            levels, part, placed = reader.read(r['floor'])
            kinds, view = kinds_of(r['tokens'], r['label']), view_of(r['label'], part)
            token = floor_labels.tidy(r['floor'])
            if len(levels) == 2 and levels[1] - levels[0] == 0.5 and re.search(r'ลอย|เอ็ม|M|\.5|ครึ่ง', token, re.I):
                levels, view = levels[:1], view or 'loft'          # “10,ชั้นลอย”: one unit of floor 10 with its own mezzanine
            read.append([r, levels, kinds, storeys_of(kinds[0], r['label']), view, token])
        own = defaultdict(set)                                      # the residential prices a floor has alone
        for r, levels, kinds, storeys, view, token in read:
            if len(levels) == 1 and r['price'] and kinds[0] in ('room', 'penthouse'):
                own[levels[0]].add(r['price'])
        for r, levels, kinds, storeys, view, token in read:
            price = r['price']
            if len(levels) == 1 and price and re.fullmatch(r'(?:ชั้น)?(?:ลอย|เอ็ม|M)', token):
                # A mezzanine named alone at the price of one floor is the mezzanine of that floor's units.
                same = [lv for lv, prices in own.items() if price in prices and lv != levels[0] and lv >= 1]
                if len(same) == 1:
                    levels, view = same, view or 'loft'
            steps = [b - a for a, b in zip(levels, levels[1:])]
            beside = bool(steps) and all(0 < x <= 1.5 for x in steps) and levels[-1] < floor_labels.ATTIC
            if beside and len(levels) == 2 and storeys == 1 and kinds[0] == 'room' and price and not view and all(own.get(lv, set()) - {price} for lv in levels):
                storeys = 2                                         # “10,11” where floors 10 and 11 have their own prices: one unit on two floors
            if not levels:
                shown = floor_labels.public_name(r['floor'])
                lost[(shown, class_word(kinds, storeys, {view}), int(round(price)) if price else 0)] += 1
                unread[shown] += 1
                continue
            one = own_floor_name(r['floor']) if len(levels) == 1 else ''
            if one and one != default_floor(levels[0]) and one not in ('G', 'L', 'M'):
                names.setdefault(levels[0], one)
            if re.search(r'(?:^|[^A-Z])(?:P|พี)\s*\d', token) and len(levels) > 1:
                for lv in levels:
                    if lv >= 2:
                        names.setdefault(lv, f'P{int(lv)}' + ('' if lv == int(lv) else 'B'))
            if beside and price and 2 <= storeys and len(levels) <= 5:
                unit = tall[(levels[0], levels[-1], int(round(price)))]
                unit[0].update(kinds)
                unit[1].add(view)
                unit[2] = len(levels)
                continue
            for lv in levels:
                if price:
                    cell = cells[lv][int(round(price))]
                    cell[0].update(kinds)
                    cell[1].add(view)
                    cell[2] = max(cell[2], storeys)
                else:
                    plain[lv].add(kinds[0])
        # A two-floor unit written once on each of its floors: exactly two floors, one above the other, at one price.
        twice = defaultdict(list)
        for lv in cells:
            for price, (kinds, views, storeys) in cells[lv].items():
                if storeys == 2:
                    twice[(price, class_word(kinds, 2, views))].append(lv)
        for (price, _), lvs in twice.items():
            low, high = min(lvs), max(lvs)
            if len(lvs) == 2 and 0 < high - low <= 1.5:
                kinds, views, _ = cells[low].pop(price)
                cells[high].pop(price)
                tall[(low, high, price)] = [kinds, views, 2]
        rank = {'room': 0, 'penthouse': 2, 'shop': 4, 'office': 5, 'factory': 6, 'balcony': 7, 'parking': 8}
        levels_out = []
        for lv in sorted((lv for lv in cells if cells[lv]), reverse=True):
            row = [lv]
            for price, (kinds, views, storeys) in sorted(cells[lv].items(), key=lambda t: (min(rank.get(k, 9) for k in t[1][0]), t[1][2], -t[0])):
                row += [class_word(kinds, storeys, views), price]
            levels_out.append(row)
        # Floors without a price, as runs of one kind: whole floors one after the other, a floor between two (12A, a mezzanine) alone.
        runs = []
        for kind in KIND_ORDER:
            for lv in sorted(lv for lv, held in plain.items() if kind in held):
                if runs and runs[-1][0] == kind and lv - runs[-1][2] == 1:
                    runs[-1][2] = lv
                elif lv == int(lv) and len(runs) > 1 and runs[-2][0] == kind and lv - runs[-2][2] == 1:
                    runs[-2][2] = lv
                else:
                    runs.append([kind, lv, lv])
        several = [[class_word(kinds, n, views), price, low, high] for (low, high, price), (kinds, views, n) in sorted(tall.items(), key=lambda t: (-t[0][0], -t[0][2]))]
        known = {row[0] for row in levels_out} | set(plain) | {lv for low, high, _ in tall for lv in (low, high)}
        entry = [building_label(raw), levels_out, runs, several, [[a, b, c] for (a, b, c) in sorted(lost)], {f'{lv:g}': n for lv, n in sorted(names.items()) if lv in known}]
        while len(entry) > 2 and not entry[-1]:
            entry.pop()
        out.append(entry)

    def order(entry):
        # The buildings people live in first (those with a residential price), then by name.
        rooms = any(isinstance(c, str) and ROOMS.match(c) for row in entry[1] for c in row[1:]) or any(ROOMS.match(u[0]) for u in (entry[3] if len(entry) > 3 else []))
        num = re.search(r'\d+', entry[0])
        return (0 if rooms else 1, 0 if entry[1] else 1, re.sub(r'\d+.*', '', entry[0]), int(num[0]) if num else 0, entry[0])
    out.sort(key=order)
    return out, unread


def section_facts(buildings):
    """What a record's row says of its latest section: floors with a residential price (over its buildings), the top floor, basements, floors in all."""
    priced, top, deep = 0, None, 0
    for entry in buildings:
        rooms = {row[0] for row in entry[1] if any(isinstance(c, str) and ROOMS.match(c) for c in row[1:])}
        levels = {row[0] for row in entry[1]}
        for _, a, b in (entry[2] if len(entry) > 2 else []):
            levels |= {a + i for i in range(int(b - a) + 1)}
        for word, _, a, b in (entry[3] if len(entry) > 3 else []):
            levels |= {a, b}
            if ROOMS.match(word):
                rooms |= {a, b}
        priced += len(rooms)
        over = [lv for lv in levels if 1 <= lv < floor_labels.ATTIC]
        top = max([top or 0, *(int(lv) for lv in over)]) if over or top else top
        deep = max(deep, len({lv for lv in levels if lv <= -1}))
    return {'priced': priced, 'top': top or None, 'basements': deep}


def compact(sections, classes):
    """The class words of a record's sets → indexes into the shard's list."""
    def at(word):
        if word not in classes:
            classes[word] = len(classes)
        return classes[word]
    done = []
    for effective, buildings in sections:
        rows = []
        for b in buildings:
            b = list(b)
            b[1] = [[int(v) if isinstance(v, float) and v == int(v) else at(v) if isinstance(v, str) else v for v in row] for row in b[1]]
            if len(b) > 2:
                b[2] = [[at(k), *(int(v) if v == int(v) else v for v in span)] for k, *span in b[2]]
            if len(b) > 3:
                b[3] = [[at(k), price, *(int(v) if v == int(v) else v for v in span)] for k, price, *span in b[3]]
            if len(b) > 4:
                b[4] = [[label, at(k), price] for label, k, price in b[4]]
            rows.append(b)
        done.append([effective, rows])
    return done


# ---- names of the land register ------------------------------------------------------------------------------------
def plain_name(v, loose=False):
    """A condominium's name without the words for condominium, spaces and marks (`loose`: without tone marks and the word for building)."""
    s = unicodedata.normalize('NFC', str(v or '')).translate(floor_labels.THAI_DIGITS).lower()
    s = re.sub(r'(อาคารชุด|คอนโดมิเนียม|คอนโดมีเนียม|คอนโด|condominium|condo)', ' ', s)
    s = re.sub(r'[\s\.\-–—_,/\'"“”‘’\(\)\[\]&:;|*+#ฯ]+', '', s).replace('เเ', 'แ').replace('ํา', 'ำ')
    return re.sub(r'(อาคาร|เฟส|phase|โครงการ)', '', re.sub(r'[่้๊๋์็]', '', s)) if loose else s


def join_units(records, registrations, dopa_of):
    """
    {record id: {units, rule, atLeast}}: a record and a registration of one name, alone on both sides — in the same district, then in
    the same province where the register's page states no district; the same again without tone marks. Every step takes what the
    step before left. A registration of another district is never taken.
    """
    left = {r['id']: r for r in records}
    free = dict(registrations)
    out = {}
    for rule, loose, by_district in (('name_district', False, True), ('name_province_district_not_stated', False, False),
                                     ('name_without_tone_marks_district', True, True), ('name_without_tone_marks_province_district_not_stated', True, False)):
        mine, theirs = defaultdict(list), defaultdict(list)
        for r in left.values():
            key = plain_name(r['name'], loose)
            if key:
                mine[(dopa_of[r['province']], r['district'] if by_district else '', key)].append(r['id'])
        for k, g in free.items():
            key = plain_name(g['name'], loose)
            if key and (g['district'] or not by_district):
                theirs[(g['province'], g['district'] if by_district else '', key)].append(k)
        for key, ids in mine.items():
            hits = theirs.get(key, [])
            if len(ids) == 1 and len(hits) == 1 and (by_district or not registrations[hits[0]]['district']):
                out[ids[0]] = {'key': hits[0], 'units': registrations[hits[0]]['units'], 'rule': rule}
        for rid, v in out.items():
            left.pop(rid, None)
            free.pop(v['key'], None)
    # More registrations of the place that begin with the record's name and belong to no other record: the number is a lower bound.
    rest = defaultdict(list)
    for g in free.values():
        rest[g['province']].append((g['district'], plain_name(g['name'])))
    by_id = {r['id']: r for r in records}
    for rid, v in out.items():
        r, key = by_id[rid], plain_name(by_id[rid]['name'])
        v['atLeast'] = len(key) >= 6 and any(n.startswith(key) and n != key and d in ('', r['district']) for d, n in rest[dopa_of[r['province']]])
    return out


def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    return path.stat().st_size


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--master', required=True)
    ap.add_argument('--master-sha256', default='', help='stop unless the export has this SHA-256 (the receipt)')
    ap.add_argument('--appraisal', required=True)
    ap.add_argument('--appraisal-sha256', default='', help='stop unless the appraisal export has this SHA-256')
    ap.add_argument('--family', required=True, help='a checkout of the reference demo at the commit the brief names')
    ap.add_argument('--family-commit', default='', help='that commit, recorded with the frames')
    ap.add_argument('--read-on', required=True, help='the day the master was exported (YYYY-MM-DD)')
    ap.add_argument('--alias', action='append', default=[], metavar='NAME=COLUMN',
                    help="read the master's COLUMN of 07_PRODUCTION under NAME (for a column whose own name stays with the "
                         'master): `level` = the column that marks the rows the research catalog serves, checked against the '
                         'count; `levelReason` = the column that says why the catalog serves a row at that level')
    ap.add_argument('--links', required=True, help='the building study: one row per record it matched (dataset.json `building`)')
    ap.add_argument('--links-sha256', default='', help='stop unless the study has this SHA-256')
    ap.add_argument('--links-read-on', required=True, help='the day the map was read for the study (YYYY-MM-DD)')
    ap.add_argument('--no-points', action='store_true', help='publish no point (the counts and the table are unchanged)')
    ap.add_argument('--sheet', default='', help='also write the tables that go back to the research sheet into this folder')
    ap.add_argument('--out', default=str(ROOT / 'data'))
    ap.add_argument('--check', action='store_true', help='build into a temporary folder and compare it with --out byte for byte')
    a = ap.parse_args()
    out = Path(a.out)
    for day_given in (a.read_on, a.links_read_on):
        if not ISO.match(day_given):
            sys.exit('--read-on and --links-read-on are YYYY-MM-DD')
    links_sha = sha256_file(a.links)
    if a.links_sha256 and a.links_sha256 != links_sha:
        sys.exit(f'The building study is not the one of the receipt: {links_sha}')
    master_sha = sha256_file(a.master)
    if a.master_sha256 and a.master_sha256 != master_sha:
        sys.exit(f'The export is not the one of the receipt: {master_sha}')
    appraisal_sha = sha256_file(a.appraisal)
    if a.appraisal_sha256 and a.appraisal_sha256 != appraisal_sha:
        sys.exit(f'The appraisal export is not the one of the receipt: {appraisal_sha}')
    notes = []

    # ---- frames of the family: provinces and districts (codes, names, label points), never drawn here ----------------
    fam = Path(a.family)
    index_src, frames_src = fam / 'data/area-index.json', fam / 'data/provinces.geojson'
    index = json.loads(index_src.read_text(encoding='utf-8'))
    frames = json.loads(frames_src.read_text(encoding='utf-8'))
    provinces = [{k: p[k] for k in ('id', 'code', 'name', 'nameEn', 'areaSqm', 'districts', 'label', 'bbox')} for p in index['provinces']]
    prov_by_dopa = {p['code']: p for p in provinces}
    prov_by_name = {p['name']: p for p in provinces}
    prov_codes = [p['id'] for p in provinces]
    A = index['areas']
    district_name = dict(zip(A['id'], A['name']))
    district_province = dict(zip(A['id'], A['province']))
    # The district of a province by its exact official name (an administrative label, never a near spelling).
    district_by_label = defaultdict(list)
    for d, n, p in zip(A['id'], A['name'], A['province']):
        district_by_label[(p, n)].append(d)
    shapes = {}
    for f in frames['features']:
        f['properties'] = {k: f['properties'][k] for k in ('id', 'code', 'name', 'nameEn', 'areaSqm', 'districts', 'label', 'bbox') if k in f['properties']}
        shapes[f['properties']['id']] = shape(f['geometry'])
    if set(shapes) != set(prov_codes) or len(prov_codes) != 77:
        sys.exit('The frames and the area index do not name the same 77 provinces')
    prepared = {k: prep(v) for k, v in shapes.items()}
    family_meta = {'repository': 'montri-th/housingestate', 'commit': a.family_commit,
                   'files': {'data/area-index.json': sha256_file(index_src), 'data/provinces.geojson': sha256_file(frames_src)}}
    area_index = {
        'metadata': {'source': 'CityMETER production base: province and district codes, Thai names and areas, as the CityMETER demo family carries them',
                     'from': family_meta, 'retrievedOn': index.get('metadata', {}).get('retrievedOn', ''),
                     'englishNames': 'OpenGISData-Thailand districts.geojson (CC BY 4.0, DOPA-credited)',
                     'areaSqm': 'production value; never recomputed from the simplified outline',
                     'limits': 'Administrative frames for navigation and aggregation of this dataset; not an official boundary certificate.'},
        'provinces': provinces,
        'areas': {k: A[k] for k in ('id', 'name', 'nameEn', 'province', 'areaSqm', 'label', 'bbox')},
    }
    frames_out = {'type': 'FeatureCollection',
                  'metadata': {'source': 'CityMETER production boundaries, dissolved to provinces and simplified for the country view, as the CityMETER demo family carries them',
                               'from': family_meta, 'level': 'PROVINCE', 'features': len(frames['features']),
                               'limits': 'Administrative frames for navigation and aggregation of this dataset; not an official boundary certificate.'},
                  'features': frames['features']}

    def metres_outside(code, lon, lat):
        """How far a point stands outside a province frame (0 inside)."""
        pt = Point(lon, lat)
        return 0.0 if prepared[code].contains(pt) else shapes[code].distance(pt) * 111000

    # ---- the master: the count rule, the ids and their areas, the point statuses and the point review queue ----------
    wb = openpyxl.load_workbook(a.master, read_only=True, data_only=True)
    cols = {k: dict(v) for k, v in CONFIG['columns'].items()}
    alias = dict(x.split('=', 1) for x in a.alias)
    for k in alias:
        if k not in ('level', 'levelReason'):
            sys.exit(f'--alias {k}: only `level` and `levelReason` are read')
    cols['records'].update(alias)
    master_rows, tab_records = table(wb, CONFIG['tabs']['records'], cols['records'])
    queue_rows, tab_queue = table(wb, CONFIG['tabs']['pointQueue'], cols['pointQueue'])
    policy_rows, tab_policy = table(wb, CONFIG['tabs']['policy'], {'key': 'key', 'value': 'value'})
    register_rows, tab_register = table(wb, CONFIG['tabs']['registrations'], cols['registrations'])
    policy = {text(r['key']): text(r['value']) for r in policy_rows}
    for key in ('count_unit', 'count_eligibility', 'metric_id', 'geometry_method', 'rights_gate', 'coordinate_fields'):
        if not policy.get(key):
            sys.exit(f'MCP_SPATIAL_POLICY has no {key}')
    if policy.get('dataset_id') != CONFIG['registryId']:
        sys.exit(f"The master is of {policy.get('dataset_id')}, not {CONFIG['registryId']}")
    try:
        selected_fields = json.loads(policy['coordinate_fields'])
    except ValueError:
        sys.exit('MCP_SPATIAL_POLICY coordinate_fields is not a list')

    count_cfg, point_cfg = CONFIG['count'], CONFIG['point']
    known_area = set(count_cfg['counted']) | set(count_cfg['waiting'])
    st = point_cfg['statuses']
    known_point = set(st['verified']) | set(st['unverified']) | set(st['held'])
    q_conflict, q_nopair = set(point_cfg['queueIssues']['conflict']), set(point_cfg['queueIssues']['noPair'])
    second = point_cfg['secondCheck']
    second_known = set(second['conflict']) | set(second['none']) | set(second['open'])
    master = {}
    checked = Counter()
    level_rows = 0
    level_reasons = Counter()
    for r in master_rows:
        rid = text(r['id'])
        if not UUID.match(rid):
            sys.exit(f'07_PRODUCTION: not a record id: {rid!r}')
        if rid in master:
            sys.exit(f'07_PRODUCTION: the id {rid} stands twice')
        area_status, point_status, role, check2 = text(r['areaStatus']), text(r['pointStatus']), text(r['pointRole']), text(r['secondCheck'])
        if area_status not in known_area:
            sys.exit(f'07_PRODUCTION: an area status the config does not name: {area_status!r}')
        if point_status not in known_point or role not in point_cfg['role']:
            sys.exit(f'07_PRODUCTION: a point status or role the config does not name: {point_status!r} / {role!r}')
        if check2 not in second_known:
            sys.exit(f'07_PRODUCTION: a second point check the config does not name: {check2!r}')
        if text(r['scopeType']) != count_cfg['scopeType']:
            sys.exit(f"07_PRODUCTION: {rid} is listed by {text(r['scopeType'])}, not {count_cfg['scopeType']}")
        code = text(r['scopeCode'])
        if not re.fullmatch(r'\d{6}', code) or code[:2] not in prov_by_dopa or code[:4] not in district_name:
            sys.exit(f'07_PRODUCTION: {rid} has an area code the family index does not hold: {code!r}')
        p = prov_by_dopa[code[:2]]
        if district_province[code[:4]] != p['id'] or p['name'] != text(r['province']):
            sys.exit(f'07_PRODUCTION: {rid}: the area code {code} and the province label {text(r["province"])!r} disagree')
        lon, lat = num(r['longitude']), num(r['latitude'])
        has_point = lon is not None and lat is not None
        if has_point != (point_cfg['role'][role] == 'point'):
            sys.exit(f'07_PRODUCTION: {rid}: the point role {role!r} and its coordinates disagree')
        if 'level' in r and text(r['level']):
            level_rows += 1
            if 'levelReason' in r:
                level_reasons[text(r['levelReason'])] += 1
        checked[day(r['checkedOn'])] += 1
        master[rid] = {'cohort': 'counted' if area_status in count_cfg['counted'] else count_cfg['waiting'][area_status],
                       'areaStatus': area_status, 'pointStatus': point_status, 'check2': check2, 'province': p['id'], 'district': code[:4],
                       'sub': code, 'subName': text(r['scopeName']), 'lon': lon, 'lat': lat, 'name': clean_name(r['name']),
                       'buildings': whole(r['buildings']), 'floors': whole(r['floors']), 'level': bool('level' in r and text(r['level']))}
    queue = {}
    queue_checked = Counter()
    for r in queue_rows:
        rid, issue = text(r['id']), text(r['issue'])
        if rid not in master:
            sys.exit(f'19_POINT_QUEUE: {rid} is not an id of 07_PRODUCTION')
        if issue not in q_conflict and issue not in q_nopair:
            sys.exit(f'19_POINT_QUEUE: an issue the config does not name: {issue!r}')
        queue[rid] = issue
        queue_checked[day(r['checkedOn'])] += 1
    counted_ids = [i for i, m in master.items() if m['cohort'] == 'counted']
    if 'level' in alias:
        mismatch = sum(1 for m in master.values() if m['level'] != (m['cohort'] == 'counted'))
        if mismatch:
            sys.exit(f'The catalog level column and the count rule disagree on {mismatch} rows')

    # The land register: one registration per page of the Department of Lands, with its number of units where the page states it.
    registrations, register_read = {}, Counter()
    for r in register_rows:
        g = registrations.setdefault(text(r['key']), {'name': text(r['name']), 'province': text(r['province']), 'district': text(r['district']), 'units': None})
        if text(r['measure']) == CONFIG['units']['measure']:
            g['units'] = whole(r['value'])
        register_read[day(r['readAt'])] += 1

    # ---- the appraisal export: one streaming pass -------------------------------------------------------------------
    known_uses = {u: g['id'] for g in CONFIG['groups'] for u in g['uses']}
    known_tokens = set(CONFIG['floorClasses']['tokens'])
    recs = {}
    rows_read = 0
    with open(a.appraisal, encoding='utf-8-sig', newline='') as f:
        rd = csv.DictReader(f)
        if rd.fieldnames != APPRAISAL_COLUMNS:
            sys.exit(f'The appraisal export has other columns: {rd.fieldnames}')
        for row in rd:
            rows_read += 1
            rid = row['id']
            fixed = (row['name_th'], row['building_count'], row['floor_count'], row['condo_use'], row['lat'], row['lng'],
                     row['announced_date'], row['province_name_th'], row['district_name_th'])
            rec = recs.get(rid)
            if rec is None:
                if not UUID.match(rid):
                    sys.exit(f'appraisal export: not a record id: {rid!r}')
                rec = recs[rid] = {'fixed': fixed, 'loads': defaultdict(list), 'labels': defaultdict(list)}
            elif rec['fixed'] != fixed:
                sys.exit(f'appraisal export: {rid} changes its name, counts, use, point, announcement date or area between rows')
            tokens = tuple(t for t in row['floor_condo_type'].strip('{}').split(',') if t)
            if any(t not in known_tokens for t in tokens):
                sys.exit(f'appraisal export: a floor class token the config does not name: {row["floor_condo_type"]!r}')
            price = row['appraisal_price'].strip()
            rec['loads'][row['effective_date']].append({'tokens': tokens, 'price': None if price == '' or float(price) <= 0 else float(price), 'zero': price != '' and float(price) <= 0,
                                                        'building': row['building_name'], 'floor': row['floor_name'], 'label': row['floor_type']})
            rec['labels'][row['building_name']].append(row['floor_name'])
    missing = [i for i in master if i not in recs]
    if missing:
        sys.exit(f'{len(missing)} ids of the master are not in the appraisal export, e.g. {missing[:3]}')

    # ---- records ----------------------------------------------------------------------------------------------------
    rounds = Counter()
    price_rows = Counter()
    records = []
    point_far = 0
    count_diff = Counter()
    name_diff = 0
    cleaned = Counter()
    point_why = Counter()
    list_area_unknown = 0
    for rid, rec in recs.items():
        name_th, b, fl, use, lat, lng, announced, base_province, base_district = rec['fixed']
        for d in (announced, *rec['loads']):
            if d and not ISO.match(d):
                sys.exit(f'appraisal export: {rid} has a date that is not YYYY-MM-DD: {d!r}')
        if use not in known_uses:
            sys.exit(f'appraisal export: a use label the config does not name: {use!r} ({rid})')
        if base_province not in prov_by_name:
            sys.exit(f'appraisal export: a province label that is not one of the 77: {base_province!r} ({rid})')
        name = clean_name(name_th)
        if name != name_th:
            cleaned['spaces'] += 1
        if PHONE.search(name):
            sys.exit(f'appraisal export: a telephone number in a name ({rid})')
        if PERSON.match(name):
            sys.exit(f'appraisal export: a name that reads as a person ({rid}); decide in the research sheet how it is shown')
        if not name:
            sys.exit(f'appraisal export: {rid} has no name')
        m = master.get(rid)
        cohort = m['cohort'] if m else count_cfg['notInMaster']
        rounds[len(rec['loads'])] += 1

        # The area the appraisal list itself states: its province label and its district label inside that province.
        list_province = prov_by_name[base_province]['id']
        hits = district_by_label.get((list_province, base_district), [])
        list_district = hits[0] if len(hits) == 1 else ''
        if not list_district:
            list_area_unknown += 1
        # Two statements of the area, and nobody has verified the point the register's code came from: the record stands where
        # the list that prices it says it is. It has no subdistrict and no pin then, and its panel shows both statements.
        moved = cohort == 'counted' and list_district != m['district'] and m['pointStatus'] not in st['verified']
        if cohort == 'counted' and not moved:
            province, district, sub, sub_name, basis = m['province'], m['district'], m['sub'], m['subName'], 'map'
        else:
            if not list_district:
                sys.exit(f'appraisal export: {rid} waits for a check and its district label {base_district!r} is not a district of {base_province}')
            province, district, sub, sub_name, basis = list_province, list_district, '', '', 'list'

        # Price sets: one per effective date the export holds for the record; the latest is the set shown first.
        def spans(rows, count=False):
            classes = defaultdict(list)
            for row in rows:
                if count:
                    price_rows['used'] += 1
                if row['price'] is None:
                    if count:
                        price_rows['zero' if row['zero'] else 'noPrice'] += 1
                    continue
                cls = floor_class(row['tokens'])
                if count:
                    price_rows[cls or 'otherClass'] += 1
                if cls:
                    classes[cls].append(int(round(row['price'])))
            return classes
        effective = max(rec['loads'])
        classes = spans(rec['loads'][effective], count=True)
        price_rows['olderSets'] += sum(len(v) for k, v in rec['loads'].items() if k != effective)

        def span(cls, with_median=False, of=classes):
            v = of.get(cls)
            if not v:
                return None
            return [min(v), max(v), median(v), len(v)] if with_median else [min(v), max(v), len(v)]
        earlier = []
        for eff in sorted(k for k in rec['loads'] if k != effective):
            s = span('residential', True, spans(rec['loads'][eff]))
            if s:
                earlier.append([eff, *s])

        # The section: every set of the record, building by building and floor by floor, the latest set first.
        readers = {k: floor_labels.Building(labels) for k, labels in rec['labels'].items()}
        sections, unread = [], Counter()
        for eff in sorted(rec['loads'], reverse=True):
            built, lost = section_of(rec['loads'][eff], readers)
            sections.append([eff, built])
            if eff == effective:
                unread = lost
        facts = section_facts(sections[0][1])

        buildings, floors = whole(b), whole(fl)
        lon_c, lat_c = num(lng), num(lat)
        has_point = lon_c is not None and lat_c is not None
        if m:
            if m['name'] != name:
                name_diff += 1
            # The master writes 0 where the base has no count: that is the base's missing value, not a count of 0.
            for key, mine in (('buildings', buildings), ('floors', floors)):
                if m[key] != mine:
                    count_diff[f'{key}:masterZeroForMissing' if (m[key] == 0 and mine is None) else key] += 1
            if m['lon'] is not None:
                if not has_point:
                    sys.exit(f'{rid}: the master holds a point and the appraisal export none')
                metres = math.hypot((lat_c - m['lat']) * 110574, (lon_c - m['lon']) * 111320 * math.cos(math.radians(lat_c)))
                if metres > 50:
                    point_far += 1

        # The point: the export's own point for the id; the master's marks decide whether it is drawn (dataset.json `point`).
        xy = None
        if not has_point:
            point, why = 'none', 'no point in the appraisal export'
        elif cohort == 'area_conflict':
            point, why = 'held', 'the master holds the record for an area conflict'
        elif moved:
            point, why = 'held', 'the appraisal list names another district than the one the point stands in'
        elif m and m['pointStatus'] in st['held']:
            point, why = 'held', f"the master holds the point: {m['pointStatus']}"
        elif m and queue.get(rid) in q_conflict:
            point, why = 'conflict', f'point queue: {queue[rid]}'
        elif m and m['check2'] in second['conflict']:
            point, why = 'conflict', 'second point check: province conflict or differing point'
        elif m and m['check2'] in second['none']:
            point, why = 'none', 'second point check: no point can be linked yet'
        else:
            inside_box = TH_BOX[0] <= lon_c <= TH_BOX[2] and TH_BOX[1] <= lat_c <= TH_BOX[3]
            tol = point_cfg['borderToleranceM']
            if not inside_box or metres_outside(province, lon_c, lat_c) > tol:
                point, why = 'outside', "outside the province the page shows the record in"
            elif list_province != province and metres_outside(list_province, lon_c, lat_c) > tol:
                point, why = 'outside', "outside the province the appraisal list states"
            else:
                verified = bool(m) and m['pointStatus'] in st['verified']
                point, why = ('verified' if verified else 'unverified'), ('selected by the master' if verified else
                                                                           ('not in the master' if not m else f"not verified: {m['pointStatus']}"))
                xy = (int(round(lon_c * 1e5)), int(round(lat_c * 1e5)))
        point_why[(cohort, point, why)] += 1

        # The other area statement, shown beside the page's area when the two differ.
        other = ''
        if moved or cohort == 'area_conflict':
            other = f"{m['subName']}|{district_name[m['district']]}|{prov_by_dopa[m['sub'][:2]]['name']}"
        elif cohort == 'counted' and list_district != district:
            other = f'|{base_district}|{base_province}'
        records.append({
            'id': rid, 'name': name, 'cohort': cohort, 'province': province, 'district': district, 'sub': sub, 'subName': sub_name,
            'basis': basis, 'use': use, 'group': known_uses[use], 'buildings': buildings, 'floors': floors,
            'announced': announced, 'effective': effective,
            'res': span('residential', True), 'com': span('nonresidential'), 'park': span('parking'), 'earlier': earlier or None,
            'other': other, 'listProvince': list_province, 'listDistrict': list_district, 'moved': moved,
            'codeProvince': m['province'] if moved else province,
            'sections': sections, 'facts': facts, 'unread': unread, 'pricedRows': sum(1 for r in rec['loads'][effective] if r['price']),
            'point': point, 'xy': xy, 'queue': queue.get(rid, ''), 'pointStatus': m['pointStatus'] if m else ''})
    if point_far:
        sys.exit(f'{point_far} ids carry a point in the appraisal export more than 50 m from the point of the master')
    if name_diff:
        notes.append(f'{name_diff} names differ between the master and the appraisal export (the export is shown)')
    if count_diff:
        notes.append(f'building or floor counts differ between the master and the appraisal export: {dict(count_diff)}')
    if a.no_points:
        for r in records:
            r['xy'] = None

    group_ids = [g['id'] for g in CONFIG['groups']]
    prov_order = {c: i for i, c in enumerate(prov_codes)}
    records.sort(key=lambda r: (prov_order[r['province']], r['district'], r['name'], r['id']))

    # ---- the national scale: percentiles of the records' own medians ------------------------------------------------
    price_cfg = CONFIG['price']
    medians = sorted(r['res'][2] for r in records if r['res'])
    tiers = [{'id': t['id'], 'from': t['from'], 'value': percentile(medians, t['from']) if t['from'] else medians[0], 'th': t['th'], 'en': t['en']} for t in price_cfg['tiers']]
    top_from = tiers[-1]['value']
    scale = {'of': len(medians), 'cuts': [percentile(medians, (i + 0.5) / 40 * 100) for i in range(40)],
             'ticks': [[p, percentile(medians, p)] for p in price_cfg['ticks']], 'lowest': medians[0], 'highest': medians[-1],
             'highestPrice': max(r['res'][1] for r in records if r['res'])}

    def tier_of(price):
        return max(i for i, t in enumerate(tiers) if i == 0 or price >= t['value'])

    # ---- units of the land register --------------------------------------------------------------------------------
    dopa_of = {p['id']: p['code'] for p in provinces}
    joined = join_units(records, registrations, dopa_of)
    for r in records:
        hit = joined.get(r['id'])
        r['units'] = hit['units'] if hit else None
        r['unitsAtLeast'] = bool(hit and hit['units'] and hit['atLeast'])

    # ---- the building of a record: the study, one row per record --------------------------------------------------
    build_cfg = CONFIG['building']
    by_id = {r['id']: r for r in records}
    study = {}
    with open(a.links, encoding='utf-8-sig', newline='') as f:
        for row in csv.DictReader(f):
            rid, how = row['record_id'], {'name': 'name', 'position_size_floors': 'size'}.get(row['how'])
            if rid not in by_id or not how or rid in study:
                sys.exit(f'building study: a row the builder cannot place: {rid} {row["how"]!r}')
            spots = list(dict.fromkeys(building_checks.spot_of(*pt.split()) for pt in row['points_lon_lat'].split(';') if pt.strip()))
            study[rid] = {'how': how, 'p': float(row['p']), 'metres': whole(row['nearest_m']), 'points': spots}
    # The records looked at one by one, and those two kinds of facts agree on, take the buildings of their check; a building
    # the facts contradict is taken back; who holds a building is worked out in one place.
    checks_sha = sha256_file(CHECKS)
    checks = building_checks.read_checks(json.loads(CHECKS.read_text(encoding='utf-8')), known=by_id)
    links_doc = json.loads(LINKS.read_text(encoding='utf-8'))
    found, agreed, taken = building_checks.read_links(links_doc, known=by_id, checks=checks)
    plans = building_checks.read_plans(json.loads(PLANS.read_text(encoding='utf-8')), known=by_id, checks={**found, **checks})
    taken = taken - set(plans)
    study = building_checks.with_plans(building_checks.with_checks(study, {**found, **checks}, taken), plans)
    links, link_status = building_checks.resolve([r['id'] for r in records], {r['id'] for r in records if r['xy']}, study, build_cfg['minProbability'], taken)
    named = building_checks.names_of(found, links)
    for r in records:
        r['link'] = links[r['id']]
        r['level'] = building_checks.level_of(r['id'], r['link'], agreed, taken)

    # ---- areas: records by status and use group, and the price summaries ---------------------------------------------
    def price_summary(rows):
        """
        [] for no price, else [records with a residential price, median of their medians, first and last announcement date, records without
        one, upper level (percentile of their highest prices), records holding a unit in the country's top tier, records per tier (five
        numbers), units of the records of the top tier, of how many of them the units are known].
        """
        priced = [r for r in rows if r['res']]
        if not priced:
            return []
        dates = sorted(r['announced'] for r in priced if r['announced'])
        per_tier = Counter(tier_of(r['res'][2]) for r in priced)
        known = [r['units'] for r in priced if tier_of(r['res'][2]) == len(tiers) - 1 and r['units']]
        return [len(priced), median([r['res'][2] for r in priced]), dates[0] if dates else '', dates[-1] if dates else '',
                sum(1 for r in priced if not r['announced']), percentile(sorted(r['res'][1] for r in priced), price_cfg['upperPercentile']),
                sum(1 for r in priced if r['res'][1] >= top_from), *(per_tier[i] for i in range(len(tiers))), sum(known), len(known)]

    def area_block(rows):
        """m: records by status (row) and use group (column); pa / pc: price summaries of all and of the counted, [any group, each group]."""
        m = [[sum(1 for r in rows if r['cohort'] == c and r['group'] == g) for g in group_ids] for c in COHORTS]
        counted = [r for r in rows if r['cohort'] == 'counted']
        pa = [price_summary(rows)] + [price_summary([r for r in rows if r['group'] == g]) for g in group_ids]
        pc = [price_summary(counted)] + [price_summary([r for r in counted if r['group'] == g]) for g in group_ids]
        return {'m': m, 'pa': pa, 'pc': pc}

    by_province, by_district = defaultdict(list), defaultdict(list)
    for r in records:
        by_province[r['province']].append(r)
        by_district[r['district']].append(r)
    district_ids = sorted(by_district)
    areas = {k: [] for k in ('m', 'pa', 'pc')}
    for c in prov_codes:
        blk = area_block(by_province.get(c, []))
        for k in areas:
            areas[k].append(blk[k])
    districts = {'id': district_ids, 'province': [prov_codes.index(district_province[d]) for d in district_ids]}
    for k in ('m', 'pa', 'pc'):
        districts[k] = [area_block(by_district[d])[k] for d in district_ids]
    country = area_block(records)
    counted = [r for r in records if r['cohort'] == 'counted']

    # ---- points -----------------------------------------------------------------------------------------------------
    drawn = [r for r in records if r['xy']]
    at = defaultdict(list)
    for r in drawn:
        at[r['xy']].append(r)
    shared_one = [v for v in at.values() if len(v) > 1 and len({(x['listProvince'], x['listDistrict']) for x in v}) == 1]
    shared_many = [v for v in at.values() if len(v) > 1 and len({(x['listProvince'], x['listDistrict']) for x in v}) > 1]
    point_counts = {c: {k: sum(1 for r in records if r['cohort'] == c and r['point'] == k) for k in POINT_CODES} for c in COHORTS}

    # ---- columnar records file --------------------------------------------------------------------------------------
    def dictionary(values):
        seen = {}
        for v in values:
            if v not in seen:
                seen[v] = len(seen)
        return list(seen), seen
    uses, use_at = dictionary([u for g in CONFIG['groups'] for u in g['uses']])
    dates, date_at = dictionary([''] + sorted({d for r in records for d in (r['announced'], r['effective'], *(e[0] for e in r['earlier'] or [])) if d}))
    subs = sorted({(r['sub'], r['subName']) for r in records if r['sub']})
    if len({s for s, _ in subs}) != len(subs):
        sys.exit('A subdistrict code carries two names in 07_PRODUCTION')
    sub_at = {s: i for i, (s, _) in enumerate(subs)}
    others, other_at = dictionary(sorted({r['other'] for r in records if r['other']}))
    district_at = {d: i for i, d in enumerate(district_ids)}
    cols_out = {
        'id': [r['id'] for r in records], 'name': [r['name'] for r in records],
        'c': [COHORTS.index(r['cohort']) for r in records],
        'p': [prov_order[r['province']] for r in records],
        'd': [district_at[r['district']] for r in records],
        's': [sub_at[r['sub']] if r['sub'] else -1 for r in records],
        'u': [use_at[r['use']] for r in records], 'g': [group_ids.index(r['group']) for r in records],
        'b': [r['buildings'] for r in records], 'f': [r['floors'] for r in records],
        'an': [date_at[r['announced']] for r in records], 'ef': [date_at[r['effective']] for r in records],
        'res': [r['res'] for r in records], 'com': [r['com'] for r in records], 'park': [r['park'] for r in records],
        'old': [[[date_at[e[0]], *e[1:]] for e in r['earlier']] if r['earlier'] else None for r in records],
        'oa': [other_at[r['other']] if r['other'] else -1 for r in records],
        'pt': [POINT_CODES.index(r['point']) for r in records],
        'pf': [r['facts']['priced'] for r in records], 'tf': [r['facts']['top'] for r in records],
        'un': [r['units'] for r in records],
        'lk': [building_checks.row_of(r['link']) for r in records],
        'lv': [r['level'] for r in records],
    }

    # ---- the prices floor by floor: 64 files by the first letters of the record id -----------------------------------
    shards = {f'{i:02x}': {'classes': {}, 'records': {}} for i in range(SHARDS)}
    for r in sorted(records, key=lambda r: r['id']):
        shard = shards[f"{int(r['id'][:2], 16) % SHARDS:02x}"]
        shard['records'][r['id']] = compact(r['sections'], shard['classes'])

    # ---- meta ---------------------------------------------------------------------------------------------------------
    announced_dates = sorted(r['announced'] for r in records if r['announced'])
    checked_on = max(checked) if checked else ''
    waiting = {c: sum(1 for r in records if r['cohort'] == c) for c in COHORTS[1:]}
    counts = {
        'appraisalRows': rows_read, 'appraisalIds': len(recs), 'masterIds': len(master),
        'records': len(records), 'counted': len(counted), 'waiting': waiting,
        'provinces': len(by_province), 'districts': len(by_district), 'subdistricts': len(subs),
        'countedAreas': {'provinces': len({r['province'] for r in counted}), 'districts': len({r['district'] for r in counted}),
                         'subdistricts': len({r['sub'] for r in counted})},
        'groups': dict(zip(group_ids, [sum(col) for col in zip(*country['m'])])),
        'groupsCounted': dict(zip(group_ids, country['m'][0])),
        'points': {'drawn': len(drawn), 'verified': sum(1 for r in drawn if r['point'] == 'verified'),
                   'unverified': sum(1 for r in drawn if r['point'] == 'unverified'), 'places': len(at),
                   'alone': sum(1 for v in at.values() if len(v) == 1),
                   'sharedPlaces': sum(1 for v in at.values() if len(v) > 1), 'sharedRecords': sum(len(v) for v in at.values() if len(v) > 1),
                   'sharedOneListDistrict': {'places': len(shared_one), 'records': sum(len(v) for v in shared_one)},
                   'sharedSeveralListDistricts': {'places': len(shared_many), 'records': sum(len(v) for v in shared_many)},
                   'largestShare': max((len(v) for v in at.values()), default=0),
                   'byStatus': point_counts,
                   'why': [{'status': c, 'point': p, 'why': w, 'records': n} for (c, p, w), n in sorted(point_why.items(), key=lambda t: (-t[1], t[0]))]},
        'master': {'pointRole': dict(Counter(text(r['pointRole']) for r in master_rows)),
                   'pointStatus': dict(Counter(m['pointStatus'] for m in master.values())),
                   'selectedCoordinateFields': len(selected_fields)},
        'pointQueue': dict(Counter(queue.values())),
        'price': {'withResidential': country['pa'][0][0], 'countedWithResidential': country['pc'][0][0],
                  'withEarlierSet': sum(1 for r in records if r['earlier']), 'rows': dict(price_rows),
                  'tiers': country['pa'][0][7:7 + len(tiers)], 'holdingTop': country['pa'][0][6],
                  'effectiveYears': dict(sorted(Counter(r['effective'][:4] for r in records if r['res']).items()))},
        'floors': {'recordsWithPrice': sum(1 for r in records if any(entry[1] or len(entry) > 3 and entry[3] for entry in r['sections'][0][1])),
                   'recordsWithResidentialFloor': sum(1 for r in records if r['facts']['priced']),
                   'pricedFloors': sum(r['facts']['priced'] for r in records), 'buildings': sum(len(r['sections'][0][1]) for r in records),
                   'sets': sum(len(r['sections']) for r in records), 'highestFloor': max(r['facts']['top'] or 0 for r in records),
                   'unread': {'names': len({n for r in records for n in r['unread']}), 'rows': sum(sum(r['unread'].values()) for r in records),
                              'records': sum(1 for r in records if r['unread'])}},
        'links': building_checks.link_counts([building_checks.row_of(r['link']) for r in records], Counter(link_status.values()), [r['level'] for r in records]),
        'units': {'registrations': len(registrations), 'joined': len(joined), 'withUnits': sum(1 for r in records if r['units']),
                  'atLeast': sum(1 for r in records if r['unitsAtLeast']), 'rules': dict(Counter(v['rule'] for v in joined.values()))},
        'rounds': {'setsPerId': {str(k): v for k, v in sorted(rounds.items())}, 'announcementDatesPerId': 1,
                   'effectiveBeforeAnnounced': sum(1 for r in records if r['announced'] and r['effective'] and r['effective'] < r['announced']),
                   'noAnnouncementDate': sum(1 for r in records if not r['announced']),
                   'noEffectiveDate': sum(1 for r in records if not r['effective'])},
        # Counted records whose list names another district (or province) than the register's code: they stand in the list's district.
        'listAreaDiffers': {'district': sum(1 for r in counted if r['moved']),
                            'province': sum(1 for r in counted if r['moved'] and r['listProvince'] != r['codeProvince']),
                            'areaConflictProvince': sum(1 for r in records if r['cohort'] == 'area_conflict' and r['other'].split('|')[2] != prov_by_dopa_name(prov_by_dopa, r['province']))},
        'listDistrictUnknown': list_area_unknown,
        'namesCleaned': dict(cleaned),
    }
    if counts['counted'] != len(counted_ids):
        sys.exit('The counted records and the counted ids of the master differ')
    if 'level' in alias and level_rows != counts['counted']:
        sys.exit(f'The catalog level column marks {level_rows} rows, the count rule {counts["counted"]}')
    if sum(sum(row) for row in country['m']) != len(records) or sum(sum(sum(row) for row in m) for m in areas['m']) != len(records):
        sys.exit('The area totals do not hold every record once')
    meta = {
        'dataset': 'CityMETER Condominium', 'registryId': CONFIG['registryId'], 'registryGroup': CONFIG['registryGroup'],
        'productionDataset': CONFIG['productionDataset'],
        'master': {'title': CONFIG['masterTitle'], 'exportedOn': a.read_on, 'exportSha256': master_sha,
                   'tabs': {CONFIG['tabs']['records']: tab_records, CONFIG['tabs']['pointQueue']: tab_queue, CONFIG['tabs']['policy']: tab_policy,
                            CONFIG['tabs']['registrations']: tab_register},
                   'rows': tab_records['rows']},
        'appraisal': {'what': 'the appraisal export: the Treasury Department’s official appraisal prices of condominium units, as CityMETER’s condominium dataset holds them',
                      'whatTh': 'บัญชีราคาประเมินห้องชุดของกรมธนารักษ์ ตามที่ชุดข้อมูลอาคารชุดของ CityMETER เก็บ',
                      'readOn': a.read_on, 'sha256': appraisal_sha, 'rows': rows_read, 'ids': len(recs),
                      'announced': [announced_dates[0], announced_dates[-1]] if announced_dates else []},
        'readOn': a.read_on, 'checkedOn': checked_on, 'pointQueueCheckedOn': max(queue_checked) if queue_checked else '',
        'show': {'rule': 'every record of the appraisal export, each with its status; shown at the owner’s request',
                 'ruleTh': 'แสดงทุกรายการของบัญชีราคาประเมิน พร้อมสถานะของแต่ละรายการ ตามที่เจ้าของขอ',
                 'records': len(records), 'counted': len(counted), 'waiting': waiting},
        'countRule': {'metricId': policy['metric_id'], 'unit': policy['count_unit'], 'eligibility': policy['count_eligibility'],
                      'unitEn': 'appraisal record ids of condominiums in the appraisal price base',
                      'eligibilityEn': 'Distinct record ids, counted in the area CityMETER shows the condominium appraisal in, leaving out the ids with an area conflict.',
                      'countedStatuses': count_cfg['counted'], 'waitingStatuses': count_cfg['waiting'],
                      'catalogCheck': ({'levelRows': level_rows, 'levelReasons': dict(level_reasons)} if 'level' in alias else None)},
        'status': CONFIG['status'], 'cohorts': COHORTS,
        'area': CONFIG['area'],
        'geometry': {'method': policy['geometry_method'], 'rightsGate': policy['rights_gate'],
                     'masterSelectedCoordinateFields': len(selected_fields),
                     'pointsPublished': not a.no_points,
                     'source': 'the point the appraisal export records for the record id',
                     'drawn': 'at the owner’s request, with the cue of a position that is not verified; the master has selected no point for publication',
                     'verifiedStatuses': st['verified'], 'unverifiedStatuses': st['unverified'], 'heldStatuses': st['held'],
                     'queueConflict': point_cfg['queueIssues']['conflict'], 'borderToleranceM': point_cfg['borderToleranceM'],
                     'words': point_cfg['words']},
        'pointCodes': POINT_CODES,
        'groups': [{'id': g['id'], 'th': g['th'], 'en': g['en'], 'short': g.get('short', g['th']), 'shortEn': g.get('shortEn', g['en']), 'uses': g['uses']} for g in CONFIG['groups']],
        'floorClasses': {k: {'th': CONFIG['floorClasses'][k]['th'], 'en': CONFIG['floorClasses'][k]['en']} for k in CONFIG['floorClasses']['order']},
        'price': {'unit': price_cfg['unit'], 'fewBelow': price_cfg['fewBelow'], 'upperPercentile': price_cfg['upperPercentile'], 'scale': scale, 'tiers': tiers,
                  'summary': ['records', 'median', 'announcedFrom', 'announcedTo', 'noAnnouncementDate', 'upper', 'holdingTop',
                              *(f"tier:{t['id']}" for t in tiers), 'topUnits', 'topUnitsKnown'],
                  'rule': 'the residential rows of the latest effective date the export holds for the record; a median over records is the median of their medians',
                  'earlier': 'the sets of earlier effective dates are listed per record under their own date and are never read as a trend'},
        'section': {'kinds': [{k: v for k, v in kind.items() if k in ('id', 'th', 'en', 'short', 'shortEn')} for kind in KINDS],
                    'views': [{k: v for k, v in view.items() if k != 'words'} for view in CONFIG['section']['views']],
                    'levels': {'ground': floor_labels.GROUND, 'mezzanine': floor_labels.MEZZANINE, 'attic': floor_labels.ATTIC, 'roof': floor_labels.ROOF}},
        'building': {'readOn': a.links_read_on, 'studySha256': links_sha, 'minProbability': build_cfg['minProbability'], 'checked': build_cfg['checked'],
                     'method': LINK_METHODS, 'status': LINK_STATUS, 'words': build_cfg['methods'], 'sources': build_cfg['sources'],
                     'checks': building_checks.checks_meta(checks, checks_sha),
                     'links': building_checks.links_meta((found, agreed, taken), links_doc, sha256_file(LINKS)),
                     'plans': building_checks.plans_meta(plans, sha256_file(PLANS))},
        'units': {'th': CONFIG['units']['th'], 'en': CONFIG['units']['en'], 'tab': CONFIG['tabs']['registrations'], 'readOn': max(register_read) if register_read else ''},
        'counts': counts,
        'frames': family_meta,
        'notPublished': CONFIG['notPublished'],
    }

    sizes = {}
    ids_sha = hashlib.sha256('\n'.join(cols_out['id']).encode()).hexdigest()
    sizes['condos.json'] = write(out / 'condos.json', {'meta': meta, 'provinces': prov_codes, 'country': country, 'areas': areas, 'districts': districts})
    sizes['records.json'] = write(out / 'records.json', {
        'meta': {'dataset': meta['dataset'], 'part': 'records', 'readOn': a.read_on, 'exportSha256': master_sha, 'appraisalSha256': appraisal_sha,
                 'records': len(records), 'counted': len(counted), 'order': 'by province, district, name and id', 'idsSha256': ids_sha},
        'provinces': prov_codes, 'districts': district_ids,
        'subdistricts': {'code': [s for s, _ in subs], 'name': [n for _, n in subs]},
        'uses': uses, 'dates': dates, 'otherAreas': others, 'unitsAtLeast': [i for i, r in enumerate(records) if r['unitsAtLeast']],
        **({'plans': building_checks.shapes_of(plans)} if plans else {}), **({'named': named} if named else {}), 'cols': cols_out})
    floor_files = {}
    for name, shard in shards.items():
        floor_files[f'{name}.json'] = write(out / 'floors' / f'{name}.json', {
            'meta': {'dataset': meta['dataset'], 'part': 'floors', 'shard': name, 'readOn': a.read_on, 'appraisalSha256': appraisal_sha, 'records': len(shard['records'])},
            'classes': list(shard['classes']), 'records': shard['records']})
    sizes['record-points.json'] = write(out / 'record-points.json', {
        'meta': {'dataset': meta['dataset'], 'part': 'record-points', 'readOn': a.read_on,
                 'source': meta['geometry']['source'], 'drawn': meta['geometry']['drawn'],
                 'method': policy['geometry_method'], 'rightsGate': policy['rights_gate'],
                 'published': not a.no_points, 'unit': 'degrees × 100,000 (about 1.1 m)', 'order': 'data/records.json cols.id',
                 'records': len(records), 'points': len(drawn) if not a.no_points else 0, 'verified': counts['points']['verified'],
                 'unverified': counts['points']['unverified'], 'places': len(at), 'alone': counts['points']['alone'],
                 'shared': counts['points']['sharedRecords'], 'largestShare': counts['points']['largestShare'], 'idsSha256': ids_sha},
        'x': [r['xy'][0] if r['xy'] else None for r in records], 'y': [r['xy'][1] if r['xy'] else None for r in records]})
    sizes['area-index.json'] = write(out / 'area-index.json', area_index)
    sizes['provinces.geojson'] = write(out / 'provinces.geojson', frames_out)

    district_median = {d: (blk[0][1] if blk[0] else None) for d, blk in zip(district_ids, districts['pa'])}

    def first(pred, n=5):
        return [r['id'] for r in records if pred(r)][:n]
    examples = {
        'no_area': first(lambda r: r['cohort'] == 'no_area'),
        'area_conflict': first(lambda r: r['cohort'] == 'area_conflict'),
        'countedListProvinceDiffers': first(lambda r: r['moved'] and r['listProvince'] != r['codeProvince'], 17),
        'countedListDistrictDiffers': first(lambda r: r['moved'] and r['listProvince'] == r['codeProvince']),
        'pointHeldStatus': first(lambda r: r['cohort'] == 'counted' and r['point'] == 'held'),
        'pointQueueConflict': first(lambda r: r['cohort'] == 'counted' and r['point'] == 'conflict'),
        'pointOutside': first(lambda r: r['point'] == 'outside', 8),
        'effectiveBeforeAnnounced': first(lambda r: r['announced'] and r['effective'] and r['effective'] < r['announced']),
        'noAnnouncementDate': first(lambda r: not r['announced']),
        'noResidentialPrice': first(lambda r: r['cohort'] == 'counted' and not r['res']),
        'highestPrice': [r['id'] for r in sorted((r for r in records if r['res']), key=lambda r: (-r['res'][1], r['id']))[:5]],
        'mostBuildings': [r['id'] for r in sorted(records, key=lambda r: (-len(r['sections'][0][1]), r['id']))[:5]],
        'unitsOfSeveralFloors': first(lambda r: any(len(entry) > 3 and entry[3] for entry in r['sections'][0][1])),
        'unreadFloorNames': first(lambda r: r['unread']),
        'linkedByName': first(lambda r: r['link'] and r['link']['how'] == 'name' and not r['link']['shared']),
        'linkedBySize': first(lambda r: r['link'] and r['link']['how'] == 'size' and not r['link']['shared']),
        'linkedByCheck': first(lambda r: r['id'] in checks),
        'linkShared': first(lambda r: r['link'] and r['link']['shared']),
        'linkSeveralBuildings': first(lambda r: r['link'] and len(r['link']['points']) > 1 and not r['link']['shared']),
        'topTierInLowMedianDistrict': first(lambda r: r['res'] and tier_of(r['res'][2]) == len(tiers) - 1 and district_median[r['district']] < tiers[2]['value'], 12),
        'largestSharedPoint': [x['id'] for x in max(at.values(), key=len)][:5] if at else [],
    }
    write(out / 'build-report.json', {
        'builtFor': meta['dataset'], 'readOn': a.read_on, 'counts': counts, 'examples': examples, 'notes': notes,
        'checks': {'everyMasterIdInAppraisalExport': True, 'pointsWithin50mOfTheMaster': True,
                   'countedEqualsCountRule': counts['counted'] == len(counted_ids),
                   'everyRecordInOneProvinceAndDistrict': sum(sum(sum(row) for row in m) for m in districts['m']) == len(records),
                   'everyDrawnPointUnverifiedOrVerified': all(r['point'] in ('verified', 'unverified') for r in drawn)},
        'files': {f'data/{k}': {'bytes': v, 'sha256': sha256_file(out / k)} for k, v in sizes.items()},
        'floorFiles': {'files': len(floor_files), 'bytes': sum(floor_files.values()), 'largest': max(floor_files.values()),
                       'sha256': hashlib.sha256('\n'.join(f"{k} {sha256_file(out / 'floors' / k)}" for k in sorted(floor_files)).encode()).hexdigest()}})
    if a.sheet:
        sheet_tables(Path(a.sheet), records, joined, study, link_status, tiers, tier_of, a.links_read_on, build_cfg)
    print(json.dumps({'sizes': {**sizes, 'floors': {'files': len(floor_files), 'bytes': sum(floor_files.values()), 'largest': max(floor_files.values())}},
                      'counts': {k: counts[k] for k in ('records', 'counted', 'price', 'floors', 'links', 'units')}, 'scale': scale['ticks'],
                      'tiers': [t['value'] for t in tiers], 'notes': notes}, ensure_ascii=False))


def sheet_tables(folder, records, joined, study, link_status, tiers, tier_of, read_on, build_cfg):
    """The tables that go back to the research sheet: one row per record (floor names: one per name), UTF-8, tab separated, a header row."""
    folder.mkdir(parents=True, exist_ok=True)

    def save(name, head, rows):
        clean = lambda v: '' if v is None else re.sub(r'[\t\r\n]+', ' ', str(v))
        (folder / name).write_text('\n'.join('\t'.join(clean(v) for v in row) for row in [head, *rows]) + '\n', encoding='utf-8')

    links = []
    for r in records:
        v, status = study.get(r['id']), link_status[r['id']]
        spots = r['link']['points'] if r['link'] else []
        links.append([r['id'], status, {'name': 'same_name_in_openstreetmap', 'size': 'position_size_floors', 'checked': 'checked_one_by_one'}[v['how']] if v else '', f"{v['p']:.3f}" if v else '',
                      v['metres'] if v else '', len(spots), '; '.join(f'{x / 1e5:.5f} {y / 1e5:.5f}' for x, y in spots), r['link']['shared'] if r['link'] else '',
                      'OpenStreetMap via OpenFreeMap / CityMETER Building V4', read_on])
    save('building_links.tsv', ['record_id', 'link_status', 'method', 'probability', 'nearest_m', 'buildings_linked', 'points_lon_lat', 'records_on_the_same_building', 'source', 'read_on'], links)
    save('price_summary.tsv', ['record_id', 'effective_date', 'announced_date', 'priced_rows', 'priced_floors', 'top_floor', 'basement_levels', 'unplaced_labels',
                               'min', 'median', 'max', 'tier_of_median', 'tier_of_max'],
         [[r['id'], r['effective'], r['announced'], r['pricedRows'], r['facts']['priced'], r['facts']['top'], r['facts']['basements'], len(r['unread']),
           *([r['res'][0], r['res'][2], r['res'][1], tiers[tier_of(r['res'][2])]['id'], tiers[tier_of(r['res'][1])]['id']] if r['res'] else ['', '', '', '', ''])] for r in records])
    save('units_join.tsv', ['record_id', 'units', 'registrations_joined', 'match_rule', 'at_least'],
         [[r['id'], r['units'], 1 if r['id'] in joined else 0, joined[r['id']]['rule'] if r['id'] in joined else 'no_sure_match', 'yes' if r['unitsAtLeast'] else ('no' if r['units'] else '')] for r in records])
    save('floor_labels_unplaced.tsv', ['record_id', 'effective_date', 'floor_name', 'rows'],
         [[r['id'], r['effective'], name, n] for r in records for name, n in sorted(r['unread'].items())])


def prov_by_dopa_name(prov_by_dopa, province_id):
    """The Thai name of a province by its page code."""
    return next(p['name'] for p in prov_by_dopa.values() if p['id'] == province_id)


def run():
    """Build, or with --check build beside the tree and compare: the same files, byte for byte."""
    if '--check' not in sys.argv:
        return main()
    argv, tree = sys.argv[:], ROOT / 'data'
    if '--out' in argv:
        i = argv.index('--out')
        tree = Path(argv[i + 1])
        del argv[i:i + 2]
    with tempfile.TemporaryDirectory() as folder:
        sys.argv = [*argv, '--out', folder]
        main()
        built = {str(f.relative_to(folder)): f.read_bytes() for f in Path(folder).rglob('*') if f.is_file()}
        held = {str(f.relative_to(tree)): f.read_bytes() for f in tree.rglob('*') if f.is_file()}
        differ = sorted(k for k in set(built) | set(held) if built.get(k) != held.get(k))
        if differ:
            sys.exit(f'--check: {len(differ)} of {len(built)} files differ from {tree.name}/: {differ[:6]}')
        print(f'--check: {len(built)} files, the same bytes as {tree.name}/')


if __name__ == '__main__':
    run()
