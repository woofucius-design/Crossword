"""
Reads solve reports and says how each solve went.

  python3 scripts/read_solves.py reports.json        one report, a list, or rows
                                                     exported from Supabase
  python3 scripts/read_solves.py reports.json --all  every pause, not the longest

The format of a trace is described in src/reports/trace.ts.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

CORPUS = json.loads((Path(__file__).parents[1] / "src/data/corpus.json").read_text())


def words_of(grid):
    n = round(len(grid) ** 0.5)
    # One built round a long word is five rows deep, and as wide as the word.
    if n * n != len(grid):
        n = len(grid) // 5
    rows = len(grid) // n
    at = lambda r, c: "#" if not (0 <= r < rows and 0 <= c < n) else grid[r * n + c]
    out, number = {}, 0
    for r in range(rows):
        for c in range(n):
            if at(r, c) == "#":
                continue
            across = at(r, c - 1) == "#" and at(r, c + 1) != "#"
            down = at(r - 1, c) == "#" and at(r + 1, c) != "#"
            number += across or down
            for yes, d, dr, dc in ((across, "A", 0, 1), (down, "D", 1, 0)):
                if yes:
                    cells, y, x = [], r, c
                    while at(y, x) != "#":
                        cells.append(y * n + x)
                        y, x = y + dr, x + dc
                    out[f"{number}{d}"] = ("".join(grid[k] for k in cells), cells)
    return out


def clue_of(report, answer):
    """The clue as it was, if the puzzle is still in the app."""
    puzzles = CORPUS["puzzles"] + CORPUS["starters"] + sum(CORPUS["bonus"], []) + CORPUS["experts"]
    p = next((p for p in puzzles if p["g"] == report["grid"]), {})
    if "c" in p and answer in p["f"]:
        return p["c"]
    if report["expert"] and answer in CORPUS["expert"]:
        return CORPUS["expert"][answer]
    return p.get("k", {}).get(answer) or CORPUS["clues"].get(answer, "?")


def read(report):
    grid, words = report["grid"], words_of(report["grid"])
    held, clock, events = {}, 0.0, []
    # A solve begun before recording did: whatever was never typed right on
    # the record was there at the start.
    typed = {int(m[1], 36) for m in re.finditer(r"\d+[adr](\w\w)(\w)", report["trace"])
             if m[2] == grid[int(m[1], 36)]}
    early = [k for k, ch in enumerate(grid) if ch != "#" and k not in typed] if report["solved"] else []
    held = {k: grid[k] for k in early}
    done, wrong = {}, []
    looked, looks, on = None, Counter(), defaultdict(float)
    for e in report["trace"].split():
        m = re.match(r"(\d+)(?:([adr])(\w\w)(\w)|x(\w\w)|\?(\w+)|!(\w+))$", e)
        wait = int(m[1]) / 10
        clock += wait
        if looked:
            on[looked] += wait
        if m[6]:
            looked = m[6]
            looks[looked] += 1
        elif m[7]:
            events.append((clock, wait, f"hint: {m[7]}"))
        elif m[5]:
            held.pop(int(m[5], 36), None)
        else:
            k = int(m[3], 36)
            held[k] = m[4]
            clue = next((i for i, (_, cells) in words.items()
                         if k in cells and i[-1].lower() == m[2]), None)
            if m[2] != "r" and m[4] != grid[k]:
                wrong.append((clock, words[clue][0] if clue else "?", m[4], grid[k]))
            events.append((clock, wait, f"{m[4]} in {words[clue][0] if clue else 'a reveal'}"))
        for i, (w, cells) in words.items():
            if i not in done and all(held.get(c) == grid[c] for c in cells):
                done[i] = clock
    return dict(early=len(early), words=words, clock=clock, events=events, done=done, wrong=wrong, looks=looks, on=on,
                left=[i for i in words if i not in done], open=sum(c != "#" for c in grid),
                filled=sum(held.get(k) == ch for k, ch in enumerate(grid) if ch != "#"))


def away(report):
    """Seconds probably spent away from the puzzle. A pause is recorded as three
    minutes at most, so what the clock has beyond the trace belongs to those."""
    gaps = [int(re.match(r"\d+", e)[0]) / 10 for e in report["trace"].split()]
    long = [g for g in gaps if g >= 170]
    return sum(long) + max(0, report["seconds"] - sum(gaps)) if long else 0


def mmss(s):
    return f"{int(s // 60)}:{int(s % 60):02}"


def tell(report, everything=False):
    r = read(report)
    said = report.get('said') or {}
    say = lambda i: f"{r['words'][i][0]} ({clue_of(report, r['words'][i][0])})"
    print(f"\n== {report['puzzle']} · {report['difficulty']} · {report['day']}"
          f" · player {report.get('player', '?')}{' · replay' if report['replay'] else ''}")
    print(f"{'Solved' if report['solved'] else 'Left'} at {mmss(report['seconds'])},"
          f" {r['filled']}/{r['open']} squares right, {report['hints']} hints,"
          f" {len(r['wrong'])} wrong letters, {'touch' if report['touch'] else 'keyboard'}")
    if away(report):
        print(f"Up to {mmss(away(report))} of that in pauses of three minutes or more: maybe away")
    for what in ('known', 'guessed'):
        if said.get(what):
            print(f"They say they {'know' if what == 'known' else 'guessed'}: {', '.join(said[what])}")
    if r["early"]:
        print(f"Recorded from partway: {r['early']} squares were already in, and the last {mmss(r['clock'])} is here")
    order = sorted(r["done"].items(), key=lambda x: x[1])
    marks = [next((mmss(t) for n, (_, t) in enumerate(order, 1) if n >= f * len(r["words"])), "never")
             for f in (0.25, 0.5, 0.75, 1)]
    print("Words done by quarter:", " / ".join(marks))
    pauses = sorted(r["events"], key=lambda e: -e[1])
    print("Longest pauses:")
    for t, wait, what in sorted(pauses[: None if everything else 8]):
        print(f"  {mmss(t)}  {wait:.0f}s before {what}")
    print("Most time on:", "; ".join(f"{say(i)} {t:.0f}s, {r['looks'][i]} looks"
                                     for i, t in sorted(r["on"].items(), key=lambda x: -x[1])[:8] if i in r["words"]))
    print("Last to fall:", "; ".join(say(i) for i, _ in order[-6:]))
    if r["left"]:
        print("Never finished:", "; ".join(map(say, r["left"])))
    if r["wrong"]:
        print("Wrong tries:", ", ".join(f"{w} ({a} for {b})" for _, w, a, b in r["wrong"][:14]))
    if report["words"]:
        by = defaultdict(list)
        for w, how in report["words"].items():
            by[how].append(w)
        print("SAT words:", "; ".join(f"{how}: {', '.join(ws)}" for how, ws in by.items()))


def main():
    data = json.loads(Path(sys.argv[1]).read_text())
    rows = data if isinstance(data, list) else data.get("docs", [data])
    reports = []
    for row in rows:
        d = row.get("data", row)
        d = json.loads(d) if isinstance(d, str) else d
        reports.append({**d, "player": d.get("player") or str(row.get("player", "?"))[:6].upper()})
    for r in sorted(reports, key=lambda r: r["day"]):
        tell(r, "--all" in sys.argv)
    days = defaultdict(set)
    for r in reports:
        days[r["player"]].add(r["day"])
    print("\nDays played:", ", ".join(f"{p}: {len(d)}" for p, d in days.items()))


if __name__ == "__main__":
    main()
