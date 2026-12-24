#!/usr/bin/env python3
"""CityMETER · Condominium — the demo's data, built from the research master, the appraisal export and the family's frames.

    python3 -I scripts/build-data.py --master <xlsx export of the research master> --master-sha256 <receipt> \
        --appraisal <csv, the appraisal export> --appraisal-sha256 <receipt> \
        --family <checkout of montri-th/housingestate at the commit of handoff/product-brief.json builtFrom> \
        --family-commit <that commit> --read-on YYYY-MM-DD [--alias NAME=COLUMN] [--no-points] [--out data]

Inputs (none of them enters the repository):
  --master     the research master “CityMETER Condominium Thailand — Research Master” (registry research.TH.condominium)
               as one .xlsx export. Three tabs are read: 07_PRODUCTION (one row per appraisal record id the master read
               from CityMETER's area listings: the area CityMETER shows it in, the master's area and point statuses and
               its second point check), 19_POINT_QUEUE (the ids whose point is under review) and MCP_SPATIAL_POLICY
               (the count rule). No tab of internal analysis is read.
  --appraisal  the appraisal export: the Treasury Department's official appraisal prices of condominium units as
               CityMETER's condominium dataset holds them, one row per record × building × floor × effective date.
               Read as a stream, one pass.
  --family     the frames of the family (data/area-index.json, data/provinces.geojson), never drawn here.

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
            waiting record in the district and province the appraisal list itself states for it, matched to the
            family's index by the exact official name. Every record is in exactly one province and one district.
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
of their own medians for residential units (latest set), shown only from `price.minRecords` records up, with n and the
range of the announcement dates beside it.

Not published (dataset.json `notPublished`): the street address, the unclassified second name of the base, building and
floor labels, internal area ids, the price percentiles the master copied from production (they mix every class and
set), every source and tile address of the master, the research coordinates and notes of the point queue, and every tab
of internal analysis.
"""
import argparse, csv, hashlib, json, math, re, sys
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import openpyxl
from shapely.geometry import Point, shape
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((Path(__file__).resolve().parent / 'dataset.json').read_text(encoding='utf-8'))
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
    ap.add_argument('--no-points', action='store_true', help='publish no point (the counts and the table are unchanged)')
    ap.add_argument('--out', default=str(ROOT / 'data'))
    a = ap.parse_args()
    out = Path(a.out)
    if not ISO.match(a.read_on):
        sys.exit('--read-on is YYYY-MM-DD')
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
                rec = recs[rid] = {'fixed': fixed, 'loads': defaultdict(list)}
            elif rec['fixed'] != fixed:
                sys.exit(f'appraisal export: {rid} changes its name, counts, use, point, announcement date or area between rows')
            tokens = tuple(t for t in row['floor_condo_type'].strip('{}').split(',') if t)
            if any(t not in known_tokens for t in tokens):
                sys.exit(f'appraisal export: a floor class token the config does not name: {row["floor_condo_type"]!r}')
            price = row['appraisal_price'].strip()
            rec['loads'][row['effective_date']].append((tokens, None if price == '' else float(price)))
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
        if cohort == 'counted':
            province, district, sub, sub_name, basis = m['province'], m['district'], m['sub'], m['subName'], 'map'
        else:
            if not list_district:
                sys.exit(f'appraisal export: {rid} waits for a check and its district label {base_district!r} is not a district of {base_province}')
            province, district, sub, sub_name, basis = list_province, list_district, '', '', 'list'

        # Price sets: one per effective date the export holds for the record; the latest is the set shown first.
        def spans(rows, count=False):
            classes = defaultdict(list)
            for tokens, price in rows:
                if count:
                    price_rows['used'] += 1
                if price is None:
                    if count:
                        price_rows['noPrice'] += 1
                    continue
                if price <= 0:
                    if count:
                        price_rows['zero'] += 1
                    continue
                cls = floor_class(tokens)
                if count:
                    price_rows[cls or 'otherClass'] += 1
                if cls:
                    classes[cls].append(int(round(price)))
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
        if cohort == 'counted':
            if list_district != district:
                other = f'|{base_district}|{base_province}'
        elif cohort == 'area_conflict':
            other = f"{m['subName']}|{district_name[m['district']]}|{prov_by_dopa[m['sub'][:2]]['name']}"
        records.append({
            'id': rid, 'name': name, 'cohort': cohort, 'province': province, 'district': district, 'sub': sub, 'subName': sub_name,
            'basis': basis, 'use': use, 'group': known_uses[use], 'buildings': buildings, 'floors': floors,
            'announced': announced, 'effective': effective,
            'res': span('residential', True), 'com': span('nonresidential'), 'park': span('parking'), 'earlier': earlier or None,
            'other': other, 'listProvince': list_province, 'listDistrict': list_district,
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

    # ---- areas: records by status and use group, and the price summaries ---------------------------------------------
    min_n = CONFIG['price']['minRecords']

    def price_summary(rows):
        """[n, median or None below the minimum, first and last announcement date, records without one] of the rows' residential medians."""
        priced = [r for r in rows if r['res']]
        dates = sorted(r['announced'] for r in priced if r['announced'])
        n = len(priced)
        return [n, median([r['res'][2] for r in priced]) if n >= min_n else None, dates[0] if dates else '', dates[-1] if dates else '',
                sum(1 for r in priced if not r['announced'])]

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
    }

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
                  'withEarlierSet': sum(1 for r in records if r['earlier']), 'rows': dict(price_rows)},
        'rounds': {'setsPerId': {str(k): v for k, v in sorted(rounds.items())}, 'announcementDatesPerId': 1,
                   'effectiveBeforeAnnounced': sum(1 for r in records if r['announced'] and r['effective'] and r['effective'] < r['announced']),
                   'noAnnouncementDate': sum(1 for r in records if not r['announced']),
                   'noEffectiveDate': sum(1 for r in records if not r['effective'])},
        'listAreaDiffers': {'district': sum(1 for r in counted if r['listDistrict'] != r['district']),
                            'province': sum(1 for r in counted if r['listProvince'] != r['province']),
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
                   'tabs': {CONFIG['tabs']['records']: tab_records, CONFIG['tabs']['pointQueue']: tab_queue, CONFIG['tabs']['policy']: tab_policy},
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
        'price': {'minRecords': min_n, 'unit': CONFIG['price']['unit'],
                  'rule': 'the residential rows of the latest effective date the export holds for the record; a median over records is the median of their medians',
                  'earlier': 'the sets of earlier effective dates are listed per record under their own date and are never read as a trend'},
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
        'uses': uses, 'dates': dates, 'otherAreas': others, 'cols': cols_out})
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

    def first(pred, n=5):
        return [r['id'] for r in records if pred(r)][:n]
    examples = {
        'no_area': first(lambda r: r['cohort'] == 'no_area'),
        'area_conflict': first(lambda r: r['cohort'] == 'area_conflict'),
        'countedListProvinceDiffers': first(lambda r: r['cohort'] == 'counted' and r['listProvince'] != r['province'], 17),
        'countedListDistrictDiffers': first(lambda r: r['cohort'] == 'counted' and r['listProvince'] == r['province'] and r['listDistrict'] != r['district']),
        'pointHeldStatus': first(lambda r: r['cohort'] == 'counted' and r['point'] == 'held'),
        'pointQueueConflict': first(lambda r: r['cohort'] == 'counted' and r['point'] == 'conflict'),
        'pointOutside': first(lambda r: r['point'] == 'outside', 8),
        'effectiveBeforeAnnounced': first(lambda r: r['announced'] and r['effective'] and r['effective'] < r['announced']),
        'noAnnouncementDate': first(lambda r: not r['announced']),
        'noResidentialPrice': first(lambda r: r['cohort'] == 'counted' and not r['res']),
        'largestSharedPoint': [x['id'] for x in max(at.values(), key=len)][:5] if at else [],
    }
    write(out / 'build-report.json', {
        'builtFor': meta['dataset'], 'readOn': a.read_on, 'counts': counts, 'examples': examples, 'notes': notes,
        'checks': {'everyMasterIdInAppraisalExport': True, 'pointsWithin50mOfTheMaster': True,
                   'countedEqualsCountRule': counts['counted'] == len(counted_ids),
                   'everyRecordInOneProvinceAndDistrict': sum(sum(sum(row) for row in m) for m in districts['m']) == len(records),
                   'everyDrawnPointUnverifiedOrVerified': all(r['point'] in ('verified', 'unverified') for r in drawn)},
        'files': {f'data/{k}': {'bytes': v, 'sha256': sha256_file(out / k)} for k, v in sizes.items()}})
    print(json.dumps({'counts': counts, 'sizes': sizes, 'notes': notes}, ensure_ascii=False, indent=1))


def prov_by_dopa_name(prov_by_dopa, province_id):
    """The Thai name of a province by its page code."""
    return next(p['name'] for p in prov_by_dopa.values() if p['id'] == province_id)


if __name__ == '__main__':
    main()
