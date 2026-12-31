#!/usr/bin/env python3
"""Put the buildings of a project's own site plan on the map.

    python3 place_plan.py plan.json --out placed.json [--picture placed.svg] [--entry entry.json]
    python3 place_plan.py --self-test

plan.json holds what was measured on the plan (any pixel frame, y down, the same frame for everything) and what other sources say of
the same ground. examples/format.plan.json shows the form. Needs numpy and shapely.

  scale   from the land area the project states (`landM2` against the plot on the plan), checked by a known length when there is one
  turn    from the road, from two known buildings, from the outline another map has, and from the north arrow
  shift   from the known buildings and that outline; from the gate only when there is neither
  tower   when a tower stands on a wider base (`upper` of a building): its outline is read from the plan of a floor with rooms and laid
          over the base by the stairs and lifts, which both sheets show; the rooms' own areas check its size
  check   every source is measured against the result. Two sources that depend neither on the plan nor on each other have to agree (10 m
          or less, or 80 % of the drawn footprints on the other outline): two pins of one register are one source (`from`). None may
          be more than 20 m off, and the buildings have to stand on the plot, apart from each other and off `keepClear`.

Exit code 0: placed. 1: measured, but not proven: do not publish. 2: the file cannot be read."""
import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

KY, NEAR_M, FAR_M, SHARE, APART_DEG = 110574.0, 10.0, 20.0, 0.8, 8.0
HERE = Path(__file__).resolve().parent


class Stop(Exception):
    pass


def shape_of(b):
    if 'box' in b:
        x0, y0, x1, y1 = b['box']
        return Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    return Polygon(b['px'])


def upper_of(b, say):
    """The tower above the base, in the pixels of the site plan: (shape, metres a pixel of its own sheet by the areas of its rooms)."""
    u = b['upper']
    x0, y0, x1, y1 = shape_of(b).bounds
    cx0, cy0, cx1, cy1 = u['core']
    if u.get('ground'):                                                     # stairs and lifts on the ground-floor sheet, and that sheet's outline
        gx0, gy0, gx1, gy1 = u['ground']['box']
        kx0, ky0, kx1, ky1 = u['ground']['core']
        sx, sy = (kx1 - kx0) / (cx1 - cx0), (ky1 - ky0) / (cy1 - cy0)
        if abs(sx / sy - 1) > 0.08:
            say.append(f"building {b['onPlan']}: the stairs and lifts are not of one shape on the two sheets ({sx:.2f} against {sy:.2f}): measure them again")
        px, py = (x1 - x0) / (gx1 - gx0), (y1 - y0) / (gy1 - gy0)
        ax, ay, tx, ty = sx * px, sy * py, x0 + (kx0 - cx0 * sx - gx0) * px, y0 + (ky0 - cy0 * sy - gy0) * py
    else:                                                                   # the site plan itself shows them
        kx0, ky0, kx1, ky1 = u['coreOnPlan']
        ax, ay = (kx1 - kx0) / (cx1 - cx0), (ky1 - ky0) / (cy1 - cy0)
        tx, ty = kx0 - cx0 * ax, ky0 - cy0 * ay
    by_rooms = float(np.median([math.sqrt(r['m2'] / shape_of(r).area) for r in u['rooms']])) if u.get('rooms') else None
    return affinity.affine_transform(shape_of(u), [ax, 0, 0, ay, tx, ty]), by_rooms


def wrap(d, full=360.0):
    return (d + full / 2) % full - full / 2


class Frame:
    """Plan pixels ↔ metres (east, north) round `near`. Turn t: how many degrees clockwise the plan has to be turned."""

    def __init__(self, near, mpp):
        self.lon0, self.lat0, self.mpp = near[0], near[1], mpp
        self.kx = 111320.0 * math.cos(math.radians(near[1]))

    def metres(self, lon, lat):
        return (lon - self.lon0) * self.kx, (lat - self.lat0) * KY

    def degrees(self, x, y):
        return self.lon0 + x / self.kx, self.lat0 + y / KY

    def put(self, g, t, dx=0.0, dy=0.0):
        a, s = math.radians(t), self.mpp                                   # up on the picture is y−; a turn of 0 leaves up as north
        c, d = math.cos(a), math.sin(a)
        return affinity.affine_transform(g, [c * s, -d * s, -d * s, -c * s, dx, dy])


def bearing(a, b):
    return math.degrees(math.atan2(b[0] - a[0], b[1] - a[1]))


def place(J):
    P, M, say = J['plan'], J['map'], []
    plot = Polygon(P['plot'])
    if not plot.is_valid or plot.area <= 0:
        raise Stop('the plot on the plan crosses itself')
    if not P.get('landM2') and not P.get('length'):
        raise Stop('no scale: the plan needs the stated land area or a known length')
    by_land = math.sqrt(P['landM2'] / plot.area) if P.get('landM2') else None
    by_length = P['length']['m'] / math.dist(*P['length']['px']) if P.get('length') else None
    mpp = by_land or by_length
    if by_land and by_length and abs(by_land / by_length - 1) > 0.05:
        say.append(f'the scale by land area ({by_land:.4f} m a pixel) and by the known length ({by_length:.4f}) differ by {abs(by_land / by_length - 1) * 100:.0f} %')
    B = {b['onPlan']: shape_of(b) for b in P['buildings']}
    U, rooms = {}, {}
    for b in P['buildings']:
        if b.get('upper'):
            U[b['onPlan']], by = upper_of(b, say)
            if by:
                w = shape_of(b['upper']).area * by * by
                rooms[b['onPlan']] = round(w)
                if abs(U[b['onPlan']].area * mpp * mpp / w - 1) > 0.25:
                    say.append(f"building {b['onPlan']}: the tower is {U[b['onPlan']].area * mpp * mpp:.0f} m² by the land area and {w:.0f} m² by its rooms: measure both sheets again")
    T = {**B, **U}                                                          # what a register of tall buildings pins: the tower where there is one
    F = Frame(M['near'], mpp)
    turns = {}
    if P.get('north') is not None:                                          # clockwise from straight up on the picture to north
        turns['north arrow'] = wrap(-P['north'])
    points = [(p['onPlan'], F.metres(*p['at']), p['what'], p.get('from') or p['what']) for p in M.get('points', [])]
    if len({p[0] for p in points}) >= 2:
        (a, pa, *_), (b, pb, *_) = max(((p, q) for p in points for q in points if p[0] != q[0]), key=lambda e: math.dist(e[0][1], e[1][1]))
        ca, cb = (F.put(T[k], 0).centroid.coords[0] for k in (a, b))
        turns['known buildings'] = wrap(bearing(pa, pb) - bearing(ca, cb))
    guess = turns.get('known buildings', turns.get('north arrow'))
    if P.get('road') and M.get('road'):
        r0, r1 = (F.put(Point(*p), 0).coords[0] for p in P['road'])
        turn = bearing(*(F.metres(*p) for p in M['road'])) - bearing(r0, r1)
        turns['road'] = guess + wrap(turn - guess, 180.0) if guess is not None else wrap(turn)
    other = None
    if M.get('footprints'):
        other = unary_union([Polygon([F.metres(*p) for p in r]).buffer(0) for r in M['footprints']['rings']])
    ground = lambda t, dx=0.0, dy=0.0: unary_union([F.put(g, t, dx, dy) for g in B.values()])

    def overlap(t):
        """The best shift of the buildings onto the other outline at this turn: (share of the drawn footprints on it, dx, dy)."""
        g, best = ground(t), (0.0, 0.0, 0.0)
        c, o = g.centroid, other.centroid
        at, step = np.array([o.x - c.x, o.y - c.y]), 16.0
        value = lambda v: affinity.translate(g, *v).intersection(other).area / g.area
        now = value(at)
        while step > 0.2:
            moves = [at + step * np.array(m) for m in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1))]
            v = [value(m) for m in moves]
            k = int(np.argmax(v))
            if v[k] > now + 1e-6:
                at, now = moves[k], v[k]
            else:
                step /= 2
        return now, *at

    if other is not None:
        middle = np.mean([v for v in turns.values()]) if turns else 0.0
        span = np.arange(-12, 12.1, 1.5) if turns else np.arange(-180, 180, 6.0)
        best = max((overlap(middle + d)[0], middle + d) for d in span)
        turns['other outline'] = float(wrap(max((overlap(best[1] + d)[0], best[1] + d) for d in np.arange(-1.2, 1.21, 0.3))[1]))
    if not turns:
        raise Stop('nothing says how the plan is turned: a road, a north arrow, two known buildings or another outline is needed')
    fine = {k: v for k, v in turns.items() if k != 'north arrow'} or turns
    mid = float(np.median(list(fine.values())))
    kept = [v for v in fine.values() if abs(wrap(v - mid)) <= APART_DEG]
    if len(kept) < len(fine):
        say.append('the sources do not agree on how the plan is turned: ' + ', '.join(f'{k} {v:.1f}°' for k, v in turns.items()))
    turn = float(np.mean(kept))

    shifts = {}
    if points:
        d = [(p[0] - F.put(T[k], turn).centroid.x, p[1] - F.put(T[k], turn).centroid.y) for k, p, *_ in points]
        shifts['known buildings'] = np.mean(d, axis=0)
    if other is not None:
        shifts['other outline'] = np.array(overlap(turn)[1:])
    gate = F.metres(*M['gate']['at']) if M.get('gate') and P.get('gate') else None
    if not shifts and gate:
        g = F.put(Point(*P['gate']), turn)
        shifts['gate'] = np.array([gate[0] - g.x, gate[1] - g.y])
    if not shifts:
        raise Stop('nothing says where the plan stands: a known building, another outline or a gate is needed')
    dx, dy = np.mean(list(shifts.values()), axis=0)

    done, towers = ({k: F.put(g, turn, dx, dy) for k, g in X.items()} for X in (B, U))
    tall = {**done, **towers}
    ring = lambda g: [[round(v, 6) for v in F.degrees(*p)] for p in g.exterior.coords]
    plot_m = F.put(plot, turn, dx, dy)
    proof = []
    for k, p, what, source in points:
        proof.append({'what': f'building {k}: {what}', 'from': source, 'metres': round(math.dist(p, tall[k].centroid.coords[0]))})
    if gate:
        proof.append({'what': M['gate']['what'], 'from': M['gate'].get('from') or M['gate']['what'], 'metres': round(F.put(Point(*P['gate']), turn, dx, dy).distance(Point(*gate)))})
    if other is not None:
        g = ground(turn, dx, dy)
        proof.append({'what': M['footprints']['what'], 'from': M['footprints'].get('from') or M['footprints']['what'], 'share': round(g.intersection(other).area / g.area, 2)})
    holds = [p for p in proof if p.get('metres', 1e9) <= NEAR_M or p.get('share', 0) >= SHARE]
    sources = {p['from'] for p in holds}
    if len(sources) < 2:
        say.append(f'only {len(sources)} source beside the plan puts the buildings here: two that do not lean on each other are needed')
    for p in proof:
        if p.get('metres', 0) > FAR_M:
            say.append(f"{p['what']} is {p['metres']} m off: find out why before anything is drawn")
    for k, g in tall.items():
        if g.intersection(plot_m).area < 0.95 * g.area:
            say.append(f'building {k} does not stand on the plot')
        for q, h in tall.items():
            if k < q and g.intersection(h).area > 1:
                say.append(f'buildings {k} and {q} run into each other')
        for i, r in enumerate(M.get('keepClear', [])):
            clear = (LineString if r[0] != r[-1] else Polygon)([F.metres(*p) for p in r])
            if g.intersects(clear):
                say.append(f'building {k} stands on keepClear {i}')
    within = max([5] + [p['metres'] for p in proof if 'metres' in p])       # every source that gives metres, the one that disagrees most too
    near = Point(*F.metres(*M['listPoint'])) if M.get('listPoint') else None
    return {'project': J.get('project', ''), 'record': J.get('record', ''), 'ok': not say, 'say': say, 'metresPerPixel': round(mpp, 4), 'turnDegrees': round(turn, 1), 'turns': {k: round(v, 1) for k, v in turns.items()},
            'shifts': {k: [round(float(x), 1) for x in v] for k, v in shifts.items()}, 'placedBy': proof, 'withinM': int(within), 'metresFromListPoint': round(min(g.distance(near) for g in done.values())) if near else None,
            'sources': len(sources), 'plot': ring(plot_m), 'buildings': [{**{k: b[k] for k in ('inList', 'onPlan', 'floors') if k in b}, 'areaM2': round(done[b['onPlan']].area), 'at': [round(v, 5) for v in F.degrees(*tall[b['onPlan']].representative_point().coords[0])], 'ring': ring(done[b['onPlan']]),
                **({'upper': {'from': b['upper']['from'], 'areaM2': round(towers[b['onPlan']].area), **({'areaByRoomsM2': rooms[b['onPlan']]} if b['onPlan'] in rooms else {}), 'ring': ring(towers[b['onPlan']])}} if b.get('upper') else {})} for b in P['buildings']]}


def entry(J, R):
    """The record as scripts/building-plans.json of CityMETER · Condominium takes it."""
    s = J['source']
    return {'record': R['record'], 'readOn': s['readOn'], 'source': {k: s[k] for k in ('th', 'en', 'url')}, 'landM2': J['plan'].get('landM2'), 'turnDegrees': R['turnDegrees'], 'withinM': R['withinM'], 'metres': R['metresFromListPoint'], 'placedBy': R['placedBy'],
            'buildings': [{**{k: b[k] for k in ('inList', 'onPlan', 'floors', 'at', 'ring') if k in b}, **({'upper': {k: b['upper'][k] for k in ('from', 'ring')}} if b.get('upper') else {})} for b in R['buildings']]}


def picture(J, R, width=900):
    """What was placed over what the other sources say, as SVG: look at it before anything is published."""
    M = J['map']
    every = [p for b in R['buildings'] for p in b['ring']] + R['plot'] + [p for r in M.get('footprints', {}).get('rings', []) for p in r]
    k = math.cos(math.radians(every[0][1]))
    x0, x1, y0, y1 = min(p[0] for p in every), max(p[0] for p in every), min(p[1] for p in every), max(p[1] for p in every)
    pad = 0.12 * max((x1 - x0) * k, y1 - y0)
    s = width / ((x1 - x0) * k + 2 * pad)
    q = lambda p: (((p[0] - x0) * k + pad) * s, ((y1 - p[1]) + pad) * s)
    path = lambda r: ' '.join(f'{x:.1f},{y:.1f}' for x, y in map(q, r))
    h = ((y1 - y0) + 2 * pad) * s
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {h:.0f}" width="{width}" height="{h:.0f}" font-family="sans-serif" font-size="15"><rect width="100%" height="100%" fill="#fff"/>']
    out += [f'<polygon points="{path(r)}" fill="#e8d3b9" stroke="#b9772f"/>' for r in M.get('footprints', {}).get('rings', [])]
    out += [f'<polygon points="{path(R["plot"])}" fill="none" stroke="#3a8f4b" stroke-width="2"/>']
    if M.get('road'):
        out.append(f'<polyline points="{path(M["road"])}" fill="none" stroke="#b8a31c" stroke-width="5"/>')
    for b in R['buildings']:
        x, y = q(b['at'])
        tower = f'<polygon points="{path(b["upper"]["ring"])}" fill="#2f6fb3" fill-opacity=".45" stroke="#1d4f86" stroke-width="2.5"/>' if b.get('upper') else ''
        out.append(f'<polygon points="{path(b["ring"])}" fill="#2f6fb3" fill-opacity=".25" stroke="#1d4f86" stroke-width="{1.2 if tower else 2.5}"/>{tower}<text x="{x:.0f}" y="{y:.0f}" text-anchor="middle">{b["onPlan"]} · {b.get("floors", "")}</text>')
    marks = [(p['at'], p['onPlan']) for p in M.get('points', [])] + ([(M['gate']['at'], 'gate')] if M.get('gate') else [])
    for at, name in marks:
        x, y = q(at)
        out.append(f'<path d="M{x - 9:.0f} {y:.0f}h18M{x:.0f} {y - 9:.0f}v18" stroke="#c22" stroke-width="2.5"/><text x="{x + 12:.0f}" y="{y - 6:.0f}" fill="#c22">{name}</text>')
    m = 20 / KY * s
    out.append(f'<path d="M20 {h - 20:.0f}h{m:.0f}" stroke="#222" stroke-width="4"/><text x="20" y="{h - 28:.0f}">20 m</text><text x="{width - 20}" y="28" text-anchor="end">north is up</text></svg>')
    return '\n'.join(out)


def self_test():
    known = HERE.parent / 'examples' / 'park-origin-thonglor.plan.json'
    if not known.exists():
        print('the known case is not in this package: run it on examples/format.plan.json instead')
        return 2
    J = json.loads(known.read_text(encoding='utf-8'))
    want = json.loads((HERE.parent / 'examples' / 'park-origin-thonglor.placed.json').read_text(encoding='utf-8'))
    R, off = place(J), []
    for b, w in zip(R['buildings'], want['buildings']):
        off.append(math.dist(((b['at'][0] - w['at'][0]) * 108100, (b['at'][1] - w['at'][1]) * KY), (0, 0)))
    bare = json.loads(json.dumps(J))
    for k in ('points', 'footprints'):
        bare['map'].pop(k)
    alone = place(bare)                                   # the gate alone must not pass
    ok = R['ok'] and max(off) < 1.5 and not alone['ok']
    print(json.dumps({'ok': ok, 'offM': [round(x, 1) for x in off], 'placedBy': R['placedBy'], 'gateAlone': alone['say']}, ensure_ascii=False))
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('plan', nargs='?')
    ap.add_argument('--out')
    ap.add_argument('--picture')
    ap.add_argument('--entry')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    try:
        J = json.loads(Path(a.plan).read_text(encoding='utf-8'))
        R = place(J)
    except (Stop, KeyError, TypeError, ValueError, OSError) as e:
        print('cannot place it:', f'{type(e).__name__} {e}' if not isinstance(e, Stop) else e)
        sys.exit(2)
    if a.out:
        Path(a.out).write_text(json.dumps(R, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if a.picture:
        Path(a.picture).write_text(picture(J, R), encoding='utf-8')
    if a.entry and R['ok']:
        Path(a.entry).write_text(json.dumps(entry(J, R), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(json.dumps({k: R[k] for k in ('ok', 'say', 'metresPerPixel', 'turns', 'turnDegrees', 'placedBy', 'sources', 'withinM', 'metresFromListPoint')} | {'at': {b['onPlan']: b['at'] for b in R['buildings']}}, ensure_ascii=False, indent=1))
    sys.exit(0 if R['ok'] else 1)


if __name__ == '__main__':
    main()
