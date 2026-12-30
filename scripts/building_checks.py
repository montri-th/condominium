#!/usr/bin/env python3
"""Which building stands for a record: the building study, the checks made one record at a time, and who holds a building.

    python3 -I scripts/building_checks.py            the worked cases, as JSON {cases, wrong}

Two sources, one answer per record:
  study   the match of every drawn record with the buildings round its point (dataset.json `building`): by the same name,
          or by position, size and floors with a probability. Published from `minProbability` up.
  checks  scripts/building-checks.json: records somebody looked at one by one, because the study tied them to a neighbour
          or could not tell two records apart. A check wins over the study. It names the buildings, at least two facts
          that agree beside the distance (a name or an address, the floors, the number of buildings, the shape on
          imagery) and where each was read. It is a desk check, never a survey of the site.

A building belongs to the record a check gives it to; else to the record whose name it carries; else to every record that
matches it, and then it is nobody's own. scripts/build-data.py uses this on a full build; scripts/apply-building-checks.py
uses it to bring the published files up to date when only a check was added.
"""
import json, re
from collections import defaultdict

LINK_METHODS = ['name', 'size', 'checked']
LINK_STATUS = ['own', 'shared', 'named_as_another_record', 'below_threshold', 'no_building_near', 'no_point']
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
ISO = re.compile(r'^\d{4}-\d{2}-\d{2}$')
OSM = re.compile(r'^(way|relation)/\d+$')
FACTS = ('name', 'address', 'floors', 'buildings', 'imagery', 'neighbour')
TH_BOX = (97.0, 5.3, 106.0, 20.8)


def spot_of(lon, lat):
    """An interior point as the data files carry it: degrees × 100,000."""
    return int(round(float(lon) * 1e5)), int(round(float(lat) * 1e5))


def read_checks(doc, known=None):
    """
    The checks of the file as {record id: {points: [spot, …] (the main building first), metres, checkedOn}}. A check that is
    not whole stops the build: an unknown or doubled record, no building, a building without its element of the map, a
    point outside Thailand, fewer than two kinds of facts that agree, no source.
    """
    out = {}
    for row in doc['checks']:
        rid, where = row.get('record', ''), f"building check {row.get('record', '?')}"
        if not UUID.match(rid) or rid in out or (known is not None and rid not in known):
            raise ValueError(f'{where}: an unknown record, or one that stands twice')
        if not ISO.match(row.get('checkedOn', '')):
            raise ValueError(f'{where}: no day')
        spots = []
        for b in row.get('buildings') or []:
            lon, lat = b['at']
            if not OSM.match(b.get('osm', '')) or not (TH_BOX[0] < lon < TH_BOX[2] and TH_BOX[1] < lat < TH_BOX[3]):
                raise ValueError(f'{where}: a building without its map element or outside Thailand')
            spots.append(spot_of(lon, lat))
        if not spots or len(set(spots)) != len(spots):
            raise ValueError(f'{where}: no building, or one that stands twice')
        kinds = {a.get('fact') for a in row.get('agrees') or []}
        if not kinds <= set(FACTS) or len(kinds) < 2 or not all(a.get('says') and a.get('source') for a in row['agrees']):
            raise ValueError(f'{where}: at least two kinds of facts have to agree, each with what it says and its source')
        if not isinstance(row.get('metres'), int) or row['metres'] < 0:
            raise ValueError(f'{where}: how far the nearest of its buildings stands from the list\'s point, in whole metres')
        out[rid] = {'points': spots, 'metres': row['metres'], 'checkedOn': row['checkedOn']}
    return out


def with_checks(study, checks):
    """The study with the checked records' rows in the place of its own."""
    return {**study, **{rid: {'how': 'checked', 'p': 1.0, 'metres': c['metres'], 'points': c['points']} for rid, c in checks.items()}}


def resolve(order, drawn, study, min_probability):
    """
    (links, status) of the records `order` (ids): links {id: {how, p, metres, points, shared} | None}, status {id: one of
    LINK_STATUS}. drawn: the ids with a drawn point. study: {id: {how, p, metres, points: [(x, y), …]}}, checks included.
    """
    passes = {rid: v for rid, v in study.items() if v['points'] and rid in drawn and (v['how'] in ('name', 'checked') or v['p'] >= min_probability)}
    by = {how: defaultdict(set) for how in LINK_METHODS}
    claims = defaultdict(set)
    for rid, v in passes.items():
        for spot in v['points']:
            claims[spot].add(rid)
            by[v['how']][spot].add(rid)

    def owners(spot):
        return next((by[how][spot] for how in ('checked', 'name') if spot in by[how]), claims[spot])

    links, status = {}, {}
    for rid in order:
        v = study.get(rid)
        links[rid] = None
        if rid not in drawn:
            status[rid] = 'no_point'
        elif not v or not v['points']:
            status[rid] = 'no_building_near'
        elif rid not in passes:
            status[rid] = 'below_threshold'
        else:
            # A building a check gives to a record, or that carries a record's name in OpenStreetMap, is not another record's.
            mine = [spot for spot in v['points'] if rid in owners(spot)]
            if not mine:
                status[rid] = 'named_as_another_record'
                continue
            sharing = set().union(*(owners(spot) for spot in mine))
            status[rid] = 'shared' if len(sharing) > 1 else 'own'
            links[rid] = {'how': v['how'], 'p': v['p'], 'metres': v['metres'], 'points': mine, 'shared': len(sharing) if len(sharing) > 1 else 0}
    return links, status


def row_of(link):
    """A link as data/records.json `lk` carries it: numbers only."""
    return [LINK_METHODS.index(link['how']), link['metres'], int(round(link['p'] * 100)), link['shared'], *(v for spot in link['points'] for v in spot)] if link else None


def link_counts(rows, status_counts):
    """meta.counts.links: the records of each status, then the published links by method, the buildings they name, the records with several."""
    rows = [r for r in rows if r]
    spots = lambda r: list(zip(r[4::2], r[5::2]))
    return {**{k: status_counts.get(k, 0) for k in LINK_STATUS},
            'byName': sum(1 for r in rows if r[0] == 0), 'bySize': sum(1 for r in rows if r[0] == 1), 'byCheck': sum(1 for r in rows if r[0] == 2),
            'buildings': len({s for r in rows for s in spots(r)}), 'severalBuildings': sum(1 for r in rows if len(r) > 6)}


def checks_meta(checks, sha256):
    """meta.building.checks: how many records were looked at one by one, the last day, and the file they stand in."""
    return {'records': len(checks), 'checkedOn': max((c['checkedOn'] for c in checks.values()), default=''), 'file': 'scripts/building-checks.json', 'sha256': sha256}


def check():
    """The worked cases: who holds a building."""
    size = lambda p, *pts: {'how': 'size', 'p': p, 'metres': 5, 'points': list(pts)}
    name = lambda *pts: {'how': 'name', 'p': 1.0, 'metres': 0, 'points': list(pts)}
    A, B, C = (1, 1), (2, 2), (3, 3)
    cases = [
        ('alone', {'r': size(.8, A)}, {}, {'r': ('own', [A])}),
        ('two records match one building: nobody\'s own', {'r': size(.8, A), 's': size(.7, A)}, {}, {'r': ('shared', [A]), 's': ('shared', [A])}),
        ('the name wins over the size', {'r': size(.8, A), 's': name(A)}, {}, {'r': ('named_as_another_record', None), 's': ('own', [A])}),
        ('below the threshold', {'r': size(.49, A)}, {}, {'r': ('below_threshold', None)}),
        ('a check publishes what the study could not tell apart', {'r': size(.48, A), 's': size(.49, A)}, {'r': [A], 's': [B]}, {'r': ('own', [A]), 's': ('own', [B])}),
        ('a check moves a record off its neighbour, all its buildings', {'r': size(.78, A)}, {'r': [B, C]}, {'r': ('own', [B, C])}),
        ('a check takes a building from a record that matched it by name', {'r': name(A)}, {'s': [A]}, {'r': ('named_as_another_record', None), 's': ('own', [A])}),
        ('a check for a record the study has no row of', {}, {'r': [A]}, {'r': ('own', [A])}),
    ]
    wrong = []
    for label, study, checks, want in cases:
        links, status = resolve(sorted(want), set(want), with_checks(study, {k: {'points': v, 'metres': 9} for k, v in checks.items()}), .5)
        got = {k: (status[k], links[k]['points'] if links[k] else None) for k in want}
        if got != want:
            wrong.append([label, str(got), str(want)])
    return {'cases': len(cases), 'wrong': wrong}


if __name__ == '__main__':
    print(json.dumps(check(), ensure_ascii=False))
