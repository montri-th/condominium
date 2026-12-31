#!/usr/bin/env python3
"""Which building stands for a record: the building study, the checks made one record at a time, and who holds a building.

    python3 -I scripts/building_checks.py            the worked cases, as JSON {cases, wrong}

Four sources, one answer per record:
  study   the match of every drawn record with the buildings round its point (dataset.json `building`): by the same name,
          or by position, size and floors with a probability. Published from `minProbability` up.
  checks  scripts/building-checks.json: records somebody looked at one by one, because the study tied them to a neighbour
          or could not tell two records apart. A check wins over the study. It names the buildings, at least two facts
          that agree beside the distance (a name or an address, the floors, the number of buildings, the shape on
          imagery) and where each was read. It is a desk check, never a survey of the site.
  links   scripts/building-links.json: the whole study read against facts that do not depend on its score (the name, levels
          and grounds in OpenStreetMap, and where public pages put their pin). Its `links` give a record the building at
          least two kinds of facts agree on, as a check does; its `agreed` keep the study's building and say that two kinds
          of facts back it; its `held` take the study's building back, because those facts contradict it.
  plans   scripts/building-plans.json: buildings no map holds yet, drawn from the site plan their project publishes and put
          on the map by at least two sources that do not depend on the plan. A plan wins over everything else.

A building belongs to the record a plan or a check gives it to; else to the record whose name it carries; else to every record that
matches it, and then it is nobody's own. A building taken back is no longer claimed by that record. scripts/build-data.py
uses this on a full build; scripts/apply-building-checks.py
uses it to bring the published files up to date when only a check was added.
"""
import json, re
from collections import defaultdict

LINK_METHODS = ['name', 'size', 'checked', 'plan']
LINK_STATUS = ['own', 'shared', 'held', 'named_as_another_record', 'below_threshold', 'no_building_near', 'no_point']
# What backs the building of a record (data/records.json `lv`): two kinds of facts agree on it, or they contradict the study's.
LEVELS = {'agreed': 1, 'held': 2}
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
ISO = re.compile(r'^\d{4}-\d{2}-\d{2}$')
OSM = re.compile(r'^(way|relation)/\d+$')
FACTS = ('name', 'address', 'floors', 'buildings', 'imagery', 'neighbour')
LINK_FACTS = ('name', 'floors', 'pin', 'site', 'buildings')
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


def read_links(doc, known=None, checks=()):
    """
    scripts/building-links.json as (checks to add, agreed ids, held ids). A record stands in one of the three parts, and in
    none when a check of its own names its building. The first has the form of read_checks; `metres` is null for a record
    whose own point the page does not show. `inList`: the name the list gives a building, where the evidence says which is
    which; it is given for every building of a record or for none, so that each takes its own floors.
    """
    seen, out, agreed, held = set(checks), {}, set(), set()

    def once(rid, where):
        if not UUID.match(rid) or rid in seen or (known is not None and rid not in known):
            raise ValueError(f'building links, {where}: {rid} is unknown or stands twice')
        seen.add(rid)

    if not ISO.match(doc.get('readOn', '')):
        raise ValueError('building links: no day')
    for row in doc['links']:
        rid = row['record']
        once(rid, 'links')
        if len(set(row['facts'])) < 2 or not set(row['facts']) <= set(LINK_FACTS):
            raise ValueError(f'building links: at least two kinds of facts have to agree on {rid}')
        spots = [spot_of(*b['at']) for b in row['buildings']]
        if not spots or len(set(spots)) != len(spots) or not all(OSM.match(b['osm']) and TH_BOX[0] < b['at'][0] < TH_BOX[2] and TH_BOX[1] < b['at'][1] < TH_BOX[3] for b in row['buildings']):
            raise ValueError(f'building links: {rid} has no building, one that stands twice, or one without its map element')
        if row['metres'] is not None and (not isinstance(row['metres'], int) or row['metres'] < 0):
            raise ValueError(f'building links: the distance of {rid} is not in whole metres')
        names = [b['inList'] for b in row['buildings'] if 'inList' in b]
        if names and (len(names) != len(spots) or len(set(names)) != len(names) or not all(names)):
            raise ValueError(f'building links: either every building of {rid} carries its own name in the list, or none does')
        out[rid] = {'points': spots, 'metres': row['metres'], 'checkedOn': doc['readOn'], **({'names': names} if names else {})}
    for part, into in (('agreed', agreed), ('held', held)):
        for ids in doc[part].values():
            for rid in ids:
                once(rid, part)
                into.add(rid)
    return out, agreed, held


def read_plans(doc, known=None, checks=()):
    """
    scripts/building-plans.json as {record id: {points, metres, checkedOn, source, withinM, buildings: [(name in the list,
    floors, [lon × 1e6, lat × 1e6, …] of the closed ring, (the floor a tower starts on, its own ring) or None)]}}. A plan that
    is not whole stops the build: an unknown or doubled record, one with a check of its own, no page of the project, fewer than
    two sources that place it (two pins of one register are one source), a building without its name in the list (a list of one
    building may leave it without one: ''), its floors or a closed ring inside Thailand that holds its point.
    """
    def holds(ring, x, y):
        inside = False
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                inside = not inside
        return inside

    whole = lambda ring: len(ring) >= 4 and ring[0] == ring[-1] and all(TH_BOX[0] < x < TH_BOX[2] and TH_BOX[1] < y < TH_BOX[3] for x, y in ring)
    flat = lambda ring: [v for x, y in ring for v in (int(round(x * 1e6)), int(round(y * 1e6)))]
    out = {}
    for row in doc['plans']:
        rid, where = row.get('record', ''), f"building plan {row.get('record', '?')}"
        if not UUID.match(rid) or rid in out or rid in checks or (known is not None and rid not in known):
            raise ValueError(f'{where}: an unknown record, one that stands twice, or one with a check of its own')
        source = row.get('source') or {}
        if not ISO.match(row.get('readOn', '')) or not source.get('th') or not source.get('en') or not str(source.get('url', '')).startswith('https://'):
            raise ValueError(f'{where}: no day, or no page of the project')
        if len({p.get('from') for p in row.get('placedBy') or [] if p.get('from') and p.get('what') and (p.get('metres') is not None or p.get('share') is not None)}) < 2 or not isinstance(row.get('withinM'), int):
            raise ValueError(f'{where}: at least two sources beside the plan have to place it')
        if row['metres'] is not None and (not isinstance(row['metres'], int) or row['metres'] < 0):
            raise ValueError(f'{where}: the distance from the list\'s point is not in whole metres')
        spots, shapes = [], []
        for b in row.get('buildings') or []:
            ring, (lon, lat), up = b.get('ring') or [], b['at'], b.get('upper')
            if not isinstance(b.get('inList'), str) or (not b['inList'] and len(row['buildings']) > 1) or not isinstance(b.get('floors'), int) or b['floors'] < 1 or not whole(ring) or not holds(up['ring'] if up else ring, lon, lat):
                raise ValueError(f'{where}: a building without its name in the list, its floors, or a closed ring round its point')
            if up and (not isinstance(up.get('from'), int) or not 1 < up['from'] <= b['floors'] or not whole(up['ring'])):
                raise ValueError(f'{where}: a tower without the floor it starts on or a closed ring')
            spots.append(spot_of(lon, lat))
            shapes.append((b['inList'], b['floors'], flat(ring), (up['from'], flat(up['ring'])) if up else None))
        if not spots or len(set(spots)) != len(spots) or len({s[0] for s in shapes}) != len(shapes):
            raise ValueError(f'{where}: no building, or one that stands twice')
        out[rid] = {'points': spots, 'metres': row['metres'], 'checkedOn': row['readOn'], 'source': source, 'withinM': row['withinM'], 'buildings': shapes}
    return out


def with_plans(study, plans):
    """The study with the buildings of the plans in the place of any other answer."""
    return {**study, **{rid: {'how': 'plan', 'p': 1.0, 'metres': p['metres'], 'points': p['points']} for rid, p in plans.items()}}


def with_checks(study, checks, held=()):
    """The study with the checked records' rows in the place of its own, without the buildings taken back."""
    return {**{rid: v for rid, v in study.items() if rid not in held},
            **{rid: {'how': 'checked', 'p': 1.0, 'metres': c['metres'], 'points': c['points']} for rid, c in checks.items()}}


def resolve(order, drawn, study, min_probability, held=()):
    """
    (links, status) of the records `order` (ids): links {id: {how, p, metres, points, shared} | None}, status {id: one of
    LINK_STATUS}. drawn: the ids with a drawn point; a check names a building without one. study: {id: {how, p, metres,
    points: [(x, y), …]}}, checks and plans included, the held ones left out. held: the ids whose building was taken back
    and that no plan gives another one.
    """
    passes = {rid: v for rid, v in study.items() if v['points'] and (v['how'] in ('checked', 'plan') or rid in drawn and (v['how'] == 'name' or v['p'] >= min_probability))}
    by = {how: defaultdict(set) for how in LINK_METHODS}
    claims = defaultdict(set)
    for rid, v in passes.items():
        for spot in v['points']:
            claims[spot].add(rid)
            by[v['how']][spot].add(rid)

    def owners(spot):
        return next((by[how][spot] for how in ('plan', 'checked', 'name') if spot in by[how]), claims[spot])

    links, status = {}, {}
    for rid in order:
        v = study.get(rid)
        links[rid] = None
        if rid in held:
            status[rid] = 'held'
        elif rid not in drawn and rid not in passes:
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


def level_of(rid, link, agreed, held):
    """What data/records.json `lv` says of a record: 1 when at least two kinds of facts agree on its building, 2 when its building was taken back, else null."""
    if rid in held:
        return LEVELS['held']
    return LEVELS['agreed'] if link and (link['how'] in ('checked', 'plan') or rid in agreed) else None


def link_counts(rows, status_counts, levels=()):
    """
    meta.counts.links: the records of each status; `agreed`, the records alone on their building with at least two kinds of
    facts behind it; then the published links by method, the buildings they name, the records with several.
    """
    alone = sum(1 for r, level in zip(rows, levels) if r and not r[3] and level == LEVELS['agreed'])
    rows = [r for r in rows if r]
    spots = lambda r: list(zip(r[4::2], r[5::2]))
    return {**{k: status_counts.get(k, 0) for k in LINK_STATUS},
            'agreed': alone, 'byName': sum(1 for r in rows if r[0] == 0), 'bySize': sum(1 for r in rows if r[0] == 1), 'byCheck': sum(1 for r in rows if r[0] == 2), 'byPlan': sum(1 for r in rows if r[0] == 3),
            'buildings': len({s for r in rows for s in spots(r)}), 'severalBuildings': sum(1 for r in rows if len(r) > 6)}


def checks_meta(checks, sha256):
    """meta.building.checks: how many records were looked at one by one, the last day, and the file they stand in."""
    return {'records': len(checks), 'checkedOn': max((c['checkedOn'] for c in checks.values()), default=''), 'file': 'scripts/building-checks.json', 'sha256': sha256}


def links_meta(read, doc, sha256):
    """meta.building.links: how many buildings were put in, agreed on and taken back in the reading of the whole study, its day and file."""
    found, agreed, held = read
    return {'found': len(found), 'agreed': len(agreed), 'held': len(held), 'readOn': doc['readOn'], 'file': 'scripts/building-links.json', 'sha256': sha256}


def plans_meta(plans, sha256):
    """meta.building.plans: the records whose buildings are drawn from their project's plan: its page, the day it was read, how far a building may be off; and the file."""
    return {'records': {rid: {'th': p['source']['th'], 'en': p['source']['en'], 'url': p['source']['url'], 'readOn': p['checkedOn'], 'withinM': p['withinM']} for rid, p in plans.items()},
            'file': 'scripts/building-plans.json', 'sha256': sha256}


def shapes_of(plans):
    """`plans` of data/records.json, in the order of the points in `lk`: {record id: [[name in the list, floors, lon × 1e6, lat × 1e6, …], …]}; a tower on a
    wider base is [name, floors, [the base], the floor the tower starts on, [the tower]]."""
    return {rid: [[name, floors, ring, *up] if up else [name, floors, *ring] for name, floors, ring, up in p['buildings']] for rid, p in plans.items()}


def names_of(found, links):
    """`named` of data/records.json: {record id: [the name the list gives each building, in the order of the points in `lk`]}, for the links whose evidence says
    which building is which."""
    out = {}
    for rid, c in found.items():
        if c.get('names') and links.get(rid) and not links[rid]['shared']:
            by = dict(zip(c['points'], c['names']))
            out[rid] = [by[spot] for spot in links[rid]['points']]
    return out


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
        ('a building taken back is no longer claimed: the other record holds it alone', {'r': size(.8, A), 's': size(.7, A)}, {}, {'r': ('held', None), 's': ('own', [A])}, {'r'}),
        ('a check gives a building to a record without a drawn point', {}, {'r': [A]}, {'r': ('own', [A])}, (), {'r'}),
        ('a plan gives a record the buildings no map holds, after its old one was taken back', {'r': size(.8, A)}, {}, {'r': ('own', [B, C])}, (), (), {'r': [B, C]}),
    ]
    wrong = []
    for label, study, checks, want, *more in cases:
        held, undrawn, plans = [*more, *((), (), {})[len(more):]]
        rows = lambda d: {k: {'points': v, 'metres': 9} for k, v in d.items()}
        links, status = resolve(sorted(want), set(want) - set(undrawn), with_plans(with_checks(study, rows(checks), held), rows(plans)), .5, held)
        got = {k: (status[k], links[k]['points'] if links[k] else None) for k in want}
        if got != want:
            wrong.append([label, str(got), str(want)])
    return {'cases': len(cases), 'wrong': wrong}


if __name__ == '__main__':
    print(json.dumps(check(), ensure_ascii=False))
