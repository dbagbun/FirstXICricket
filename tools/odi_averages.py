#!/usr/bin/env python3
"""Real ODI and Test batting averages by era, from the real scorecards, for the engine's colour blend (03-engine
batColour: odiAvgAt / testAvgAt).

Usage: python3 tools/odi_averages.py [data/world.json] [data/hist.json.gz]
  Run after tools/cricsheet_cards.py (and before extra_odis.py, though it ignores the added ODIs either way).
  WORLD.oavg[pid] = [[year, average], ...]: from that year on (until the next entry), his average over the ODIs in
  the ERA_YEARS before it - the same window as his batting colour (cricsheet_batting.py) - or over his whole career
  so far when that window has fewer than MIN_INN innings; none until he has MIN_CAREER. Averages are whole runs; an
  entry is written only when the value changes.
  WORLD.tavg[pid]: the same for Tests (real Tests only, not the added ones), except that the era average is pulled
  towards his career average as if SHRINK more dismissals at it were added (as format_ratings.py does for the Test
  colours): a tail-ender's 61 and a run of not-outs mustn't make him a middle-order bat for a season.
"""
import gzip, json, sys
from collections import defaultdict

OUT = sys.argv[1] if len(sys.argv) > 1 else 'data/world.json'
HIST = sys.argv[2] if len(sys.argv) > 2 else 'data/hist.json.gz'
ERA_YEARS, MIN_INN, MIN_CAREER, SHRINK = 3, 8, 10, 10


def avg(rows):
    outs = sum(1 for r in rows if r[2])
    return sum(r[1] for r in rows) / max(1, outs)


def eras(rec, shrink=0):
    out_all = {}
    for pid, R in sorted(rec.items()):
        years = sorted({r[0] for r in R})
        career = avg(R)
        out, last = [], None
        for y in range(years[0] + 1, years[-1] + 2):
            before = [r for r in R if r[0] < y]
            if len(before) < MIN_CAREER:
                continue
            win = [r for r in before if r[0] >= y - ERA_YEARS]
            rows = win if len(win) >= MIN_INN else before
            if shrink:
                outs = sum(1 for r in rows if r[2])
                v = round((sum(r[1] for r in rows) + shrink * career) / (outs + shrink))
            else:
                v = round(avg(rows))
            if v != last:
                out.append([y, v]); last = v
        if out:
            out_all[str(pid)] = out
    return out_all


def collect(rows, xis, hist, skip):
    rec = defaultdict(list)   # pid -> [(year, runs, out)]
    for f in rows:
        if f[0] in skip or f[7] not in hist:
            continue
        year = int(f[1][:4])
        for I in hist[f[7]]['i']:
            x = xis.get(f[7], {}).get(str(I[0]))
            if not x:
                continue
            for b in I[6]:
                if 0 <= b[0] < 11:
                    rec[x[b[0]]].append((year, b[1], bool(b[5])))
    return rec


def main():
    world = json.load(open(OUT))
    hist = json.load(gzip.open(HIST))
    world['oavg'] = eras(collect(world['fixtures'], world['xi'], hist, set(world.get('extra', []))))
    world['tavg'] = eras(collect(world.get('tests', []), world.get('txi', {}), hist, set(world.get('textra', []))), SHRINK)
    json.dump(world, open(OUT, 'w'), separators=(',', ':'))
    for k, n in (('oavg', 'ODI'), ('tavg', 'Test')):
        print(n, 'era averages for', len(world[k]), 'players,', sum(len(v) for v in world[k].values()), 'entries')


main()
