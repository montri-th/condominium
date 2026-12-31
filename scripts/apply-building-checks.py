#!/usr/bin/env python3
"""Bring the published building links up to date with scripts/building-checks.json, scripts/building-links.json and
scripts/building-plans.json, without the inputs of a full build.

    python3 -I scripts/apply-building-checks.py            write what changed
    python3 -I scripts/apply-building-checks.py --check    write nothing; exit 1 when the files are not up to date

It gives the checked records their buildings, takes back the buildings the evidence contradicts, and works out again who
holds a building, with the rule of the full build (scripts/building_checks.py). It writes `cols.lk`, `cols.lv`, `plans` and `named` of
data/records.json, `meta.counts.links`, `meta.building` and the words of `meta.status` of data/condos.json, and the
matching lines of data/build-report.json. Every other byte stays as the last full build wrote it.

What the published files do not hold is the study's answer for a record nothing is published for. So this stops and asks
for a full build (scripts/build-data.py) when a check was taken away or a building is no longer held back. A building that
OpenStreetMap names as one record's was taken from the others in the last full build; when that record moves off it or it
is taken back, those others stay without it here (`namesTakenBack` counts such records) until the next full build.
"""
import argparse, hashlib, importlib.util, json, sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / 'data'
_spec = importlib.util.spec_from_file_location('building_checks', HERE / 'building_checks.py')
building_checks = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(building_checks)
METHODS, STATUS = building_checks.LINK_METHODS, building_checks.LINK_STATUS


def dumps(obj):
    """As scripts/build-data.py writes a data file."""
    return (json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true', help='write nothing; exit 1 when the files are not up to date')
    a = ap.parse_args()
    dataset = json.loads((HERE / 'dataset.json').read_text(encoding='utf-8'))
    config = dataset['building']
    checks_bytes = (HERE / 'building-checks.json').read_bytes()
    checks_doc = json.loads(checks_bytes)
    links_bytes = (HERE / 'building-links.json').read_bytes()
    links_doc = json.loads(links_bytes)
    names = ['records.json', 'record-points.json', 'condos.json', 'build-report.json']
    before = {n: (DATA / n).read_bytes() for n in names}
    records, points, condos, report = (json.loads(before[n]) for n in names)
    for n, doc in zip(names, (records, points, condos, report)):
        if dumps(doc) != before[n]:
            sys.exit(f'data/{n} is not as the builder writes it: a full build is needed')
    ids, rows, meta = records['cols']['id'], records['cols']['lk'], condos['meta']
    drawn = {rid for rid, x in zip(ids, points['x']) if x is not None}
    checks = building_checks.read_checks(checks_doc, known=set(ids))
    found, agreed, taken = building_checks.read_links(links_doc, known=set(ids), checks=checks)
    one_by_one = checks
    checks = {**found, **checks}
    plans_bytes = (HERE / 'building-plans.json').read_bytes()
    plans = building_checks.read_plans(json.loads(plans_bytes), known=set(ids), checks=checks)
    taken = taken - set(plans)
    levels_before = records['cols'].get('lv') or [None] * len(ids)

    # The study as far as it is published: the rows of the records that have a link.
    published, held = {}, {}
    for rid, v in zip(ids, rows):
        if v:
            published[rid] = {'how': METHODS[v[0]], 'metres': v[1], 'p': v[2] / 100, 'points': list(zip(v[4::2], v[5::2]))}
            held[rid] = published[rid]
    names_back = 0
    for rid, v in held.items():
        if v['how'] == 'checked' and rid not in checks or v['how'] == 'plan' and rid not in plans:
            sys.exit(f'{rid}: its check was taken away, and the study\'s answer is not published: a full build is needed')
        if v['how'] == 'name' and (rid in taken or rid in checks and not set(v['points']) <= set(checks[rid]['points'])):
            names_back += 1
    for rid, level in zip(ids, levels_before):
        if level == building_checks.LEVELS['held'] and rid not in taken and rid not in plans and rid not in checks:
            sys.exit(f'{rid}: its building is no longer held back, and the study\'s answer is not published: a full build is needed')
    for rid in agreed:
        if rid not in published:
            sys.exit(f'{rid}: agreed on, but the study publishes no building for it')
    for rid, c in {**checks, **plans}.items():
        if (rid not in drawn) != (c['metres'] is None):
            sys.exit(f'{rid}: a distance is stated for a record with a drawn point, and only for one')

    links, status = building_checks.resolve(ids, drawn, building_checks.with_plans(building_checks.with_checks(published, checks, taken), plans), config['minProbability'], taken)
    after = [building_checks.row_of(links[rid]) for rid in ids]
    levels = [building_checks.level_of(rid, links[rid], agreed, taken) for rid in ids]
    # Records without a link keep the study's status: known one by one for the checked ones, as counts for the rest.
    told = {**{row['record']: row['study'] for row in links_doc['links'] if 'study' in row}, **{row['record']: row['study']['status'] for row in checks_doc['checks']},
            **{rid: STATUS[2] for rid, level in zip(ids, levels_before) if level == building_checks.LEVELS['held']}}
    count = Counter({k: meta['counts']['links'].get(k, 0) for k in STATUS if k not in ('own', 'shared')})
    for rid, was, now in zip(ids, rows, after):
        if now and not was:
            count[told[rid]] -= 1
        elif was and not now:
            count[status[rid]] += 1
        if now:
            count[status[rid]] += 1
    if min(count.values()) < 0 or sum(count.values()) != len(ids):
        sys.exit('the counts do not add up: a check states another status than the study gave')

    records['cols']['lk'] = after
    records['cols']['lv'] = levels
    named = building_checks.names_of(found, links)
    records = {**{k: v for k, v in records.items() if k not in ('cols', 'plans', 'named')}, **({'plans': building_checks.shapes_of(plans)} if plans else {}), **({'named': named} if named else {}), 'cols': records['cols']}
    counts = building_checks.link_counts(after, count, levels)
    meta['counts']['links'] = counts
    meta['status'] = dataset['status']
    building = meta['building']
    meta['building'] = {'readOn': building['readOn'], 'studySha256': building['studySha256'], 'minProbability': config['minProbability'], 'checked': config['checked'],
                        'method': METHODS, 'status': STATUS, 'words': config['methods'], 'sources': config['sources'],
                        'checks': building_checks.checks_meta(one_by_one, sha256(checks_bytes)),
                        'links': building_checks.links_meta((found, agreed, taken), links_doc, sha256(links_bytes)),
                        'plans': building_checks.plans_meta(plans, sha256(plans_bytes))}
    data = {'records.json': dumps(records), 'condos.json': dumps(condos)}

    report['counts']['links'] = counts
    def first(pred, n=5):
        return [rid for rid in ids if links[rid] and pred(links[rid])][:n]
    examples = {
        'linkedByName': first(lambda v: v['how'] == 'name' and not v['shared']),
        'linkedBySize': first(lambda v: v['how'] == 'size' and not v['shared']),
        'linkedByCheck': [rid for rid in ids if rid in one_by_one and links[rid]][:5],
        'linkShared': first(lambda v: v['shared']),
        'linkSeveralBuildings': first(lambda v: len(v['points']) > 1 and not v['shared']),
    }
    keys = [k for k in report['examples'] if k != 'linkedByCheck']
    keys.insert(keys.index('linkedBySize') + 1, 'linkedByCheck')
    report['examples'] = {k: examples.get(k, report['examples'].get(k)) for k in keys}
    for n, b in data.items():
        report['files'][f'data/{n}'] = {'bytes': len(b), 'sha256': sha256(b)}
    data['build-report.json'] = dumps(report)

    changed = [n for n, b in data.items() if b != before[n]]
    moved = sum(1 for was, now in zip(rows, after) if was != now)
    if not a.check:
        for n in changed:
            (DATA / n).write_bytes(data[n])
    print(json.dumps({'upToDate': not changed, 'files': changed, 'records': moved, 'namesTakenBack': names_back, 'links': counts}, ensure_ascii=False))
    if a.check and changed:
        sys.exit(1)


if __name__ == '__main__':
    main()
