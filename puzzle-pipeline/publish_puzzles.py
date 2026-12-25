"""
Schedules puzzles and packs them into the app as src/data/corpus.json.

  python3 publish_puzzles.py --top-up   schedule up to a month ahead
  python3 publish_puzzles.py            repack, e.g. after editing a clue
  python3 publish_puzzles.py --theme 2027-01-03 FILE.jsonl    a synonym Sunday

Only about a month is scheduled at a time, so later puzzles can still change.
data/reserve.jsonl holds the ones waiting for a date. --add puts more there.

data/calendar.json is the schedule: one filled grid per day from ANCHOR, in
order. It is append-only. A date must keep its puzzle once the app has
shipped, or saved games and shared results would point at a different grid,
so topping up only ever extends the end.

data/starters.json is the starter pack (see make_sets.py): puzzles with no
date that every player has from day one. data/bonus.json holds the packs that
open as a player masters words (see make_sets.py). data/experts.json is a shelf
for strong solvers, open to all, where every puzzle has Expert clues.

Sundays get a 15x15 and other days an 11x11, the way newspapers pace a week.
Nothing is written unless every puzzle passes validate().
"""
from __future__ import annotations

import argparse
import json
import random
import re
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

from curate import expert_problems, load_curated, load_expert, load_extra, load_levels, load_lively, problems, sat_set
from make_puzzles import alike, answers

HERE = Path(__file__).parent
CALENDAR = HERE / "data" / "calendar.json"
STARTERS = HERE / "data" / "starters.json"
BONUS = HERE / "data" / "bonus.json"
EXPERTS = HERE / "data" / "experts.json"
RESERVE = HERE / "data" / "reserve.jsonl"
THEMES = HERE / "data" / "themes.json"
SYNONYMS = HERE / "data" / "synonyms.txt"
OUT = HERE.parent / "src" / "data" / "corpus.json"

SAT = sat_set()
LEVELS = load_levels()

# Day one. Players only ever get dailies from the day they first open the app,
# so nothing before launch is reachable: move this to launch week before the
# first release, by whole weeks to keep the 15x15s on Sundays. Never after.
ANCHOR = date(2026, 12, 17)
THEME_GAP = 60              # days before a theme word may headline again


def side(p: dict) -> int:
    return round(len(p["g"]) ** 0.5)


def alt_of(word: str, cur: dict) -> str:
    return cur[word]["alt"] if "alt" in cur.get(word, {}) else load_extra()[word][1]


def day_of(i: int) -> date:
    return ANCHOR + timedelta(days=i)


def validate(p: dict, cur: dict) -> list[str]:
    g, n = p["g"], side(p)
    errs = []
    if n * n != len(g) or any((x == "#") != (y == "#") for x, y in zip(g, reversed(g))):
        errs.append("not symmetric")
    cap = {7: 8, 9: 13, 11: 20, 15: 42}[n]
    if g.count("#") > cap:
        errs.append(f"{g.count('#')} black squares (max {cap})")
    ws = answers(g, n)
    if len(set(ws)) != len(ws):
        errs.append("repeated answer")
    for w in ws:
        if len(w) < 3:
            errs.append(f"short entry {w}")
        elif w not in cur:
            errs.append(f"{w} has no written clue")
        elif cur[w]["rating"] == "X":
            errs.append(f"{w} is banned")
    # In a synonym Sunday the theme answers share a clue on purpose.
    clues = [cur[w]["clue"].lower() for w in ws if w in cur and not ("t" in p and w in p["f"])]
    if len(set(clues)) != len(clues):
        errs.append("two answers share a clue")
    if not p["f"] or any(w not in ws for w in p["f"]):
        errs.append("theme words missing")
    if sum(w in SAT for w in ws) < 4:
        errs.append("fewer than 4 SAT words")
    if not any(w in SAT for w in p["f"]):
        errs.append("no SAT word in a theme slot")
    return errs


def share(p: dict) -> float:
    """How much of a puzzle is SAT words."""
    ws = answers(p["g"], side(p))
    return sum(w in SAT for w in ws) / len(ws)


POINTS = {1: 0, 2: 0.5, 3: 1.5, 4: 3, 5: 4}


def crossings(g: str) -> list[tuple[str, str]]:
    """Every across and down answer that share a square."""
    n = round(len(g) ** 0.5)
    at: list[dict[int, str]] = [{}, {}]
    for d in (0, 1):
        for a in range(n):
            cells = [a * n + b if d == 0 else b * n + a for b in range(n)]
            b = 0
            while b < n:
                e = b
                while e < n and g[cells[e]] != "#":
                    e += 1
                word = "".join(g[c] for c in cells[b:e])
                at[d] |= {c: word for c in cells[b:e]}
                b = max(e, b + 1)
    return [(at[0][c], at[1][c]) for c in at[0]]


def effort(p: dict) -> float:
    """How hard a puzzle is per answer: its words, hard words that cross each
    other so neither helps with the other, and its playful clues."""
    ws = answers(p["g"], side(p))
    stuck = sum(LEVELS[a] >= 4 and LEVELS[b] >= 4 for a, b in crossings(p["g"]))
    return (sum(POINTS[LEVELS[w]] for w in ws) + 2 * stuck + 0.6 * len(p.get("k", []))) / len(ws)


# The effort to aim for, Monday to Sunday, spread over what the generator makes
# so that no day's kind runs out first. Playful clues come on top.
AIM = [0.43, 0.56, 0.64, 0.72, 0.82, 1.02, 0.68]

# Where Medium and Hard begin. Nothing is capped: a puzzle may be as hard as it
# likes, as long as it says so.
MEDIUM, HARD = 0.66, 0.95


def rating(p: dict) -> int:
    e = effort(p)
    return 3 if e >= HARD else 2 if e >= MEDIUM else 1


def extend(cal: list[dict], pool: list[dict], until: date, cur: dict) -> None:
    """Greedy: each day takes the spare puzzle nearest its weekday's difficulty
    that repeats least of what the last weeks used."""
    have = {p["g"] for p in cal}
    pool = [p for p in pool if p["g"] not in have]
    while day_of(len(cal)) <= until:
        aim = AIM[day_of(len(cal)).weekday()]
        size = 15 if day_of(len(cal)).weekday() == 6 else 11
        themed = Counter(w for p in cal[-THEME_GAP:] for w in p["f"])
        met = Counter(k for p in cal[-THEME_GAP:] for w in answers(p["g"], side(p))
                      if "phrase" in cur[w] for k in alike(w, cur))
        week = Counter(w for p in cal[-10:] for w in answers(p["g"], side(p)))
        best = min(
            (p for p in pool if side(p) == size),
            key=lambda p: 40 * abs(effort(p) - aim)
            + 3 * sum(themed[w] for w in p["f"])
            + 3 * sum(met[k] for w in answers(p["g"], size) if "phrase" in cur[w]
                      for k in alike(w, cur))
            + 0.4 * sum(week[w] for w in answers(p["g"], size)) - 10 * share(p),
            default=None,
        )
        if best is None:
            print(f"out of {size}x{size} puzzles at {day_of(len(cal))}")
            break
        pool.remove(best)
        cal.append({"g": best["g"], "f": best["f"]})


def packed(p: dict) -> dict:
    """A puzzle as the app gets it: rated, and with a synonym Sunday's shared
    clue and notes."""
    p = {**p, "d": rating(p)}
    if "t" not in p:
        return p
    t = next(t for t in json.loads(THEMES.read_text()) if t["title"] == p["t"])
    rest = {k: v for k, v in p.items() if k != "t"}
    return {**rest, "c": t["clue"], "n": [t["notes"][w] for w in p["f"]]}


def synonyms(sat: set[str]) -> list[list[str]]:
    rows = [l.split() for l in SYNONYMS.read_text().splitlines() if l and l[0] != "#"]
    return [g for g in ([w for w in row if w in sat] for row in rows) if len(g) > 1]


def spread(cal: list[dict], first: int, cur: dict, rounds: int = 60_000) -> None:
    """Swaps days from `first` on until phrases, theme words and everything else
    a player would recognise are as far apart as they will go."""
    rng = random.Random(1)
    hard = [effort(p) for p in cal]
    marks = []
    for p in cal:
        ws = answers(p["g"], side(p))
        big = {w for w in ws if "phrase" in cur[w]} | set(p["f"])
        marks.append((big, set(ws) - big))

    def near(i: int, j: int) -> float:
        """How much days i and j, holding these puzzles, get in each other's way."""
        gap = abs(i - j)
        if gap == 0 or gap > THEME_GAP:
            return 0
        (big, small), (big2, small2) = marks[i], marks[j]
        cost = len(big & big2) * (THEME_GAP - gap)
        return cost + (len(small & small2) * (7 - gap) if gap < 7 else 0)

    def around(i: int) -> float:
        return sum(near(i, j) for j in range(max(0, i - THEME_GAP),
                                             min(len(cal), i + THEME_GAP + 1)))

    for _ in range(rounds):
        i, j = rng.randrange(first, len(cal)), rng.randrange(first, len(cal))
        # Only days of about the same difficulty may trade places.
        if i == j or side(cal[i]) != side(cal[j]) or abs(hard[i] - hard[j]) > 0.06:
            continue
        before = around(i) + around(j)
        marks[i], marks[j] = marks[j], marks[i]
        if around(i) + around(j) < before:
            cal[i], cal[j] = cal[j], cal[i]
            hard[i], hard[j] = hard[j], hard[i]
        else:
            marks[i], marks[j] = marks[j], marks[i]


# How many clues in a puzzle are playful rather than plain, Monday to Sunday.
LIVELY = [5, 7, 9, 11, 14, 17, 22]
LIVELY_FROM = date(2026, 12, 28)


def enliven(cal: list[dict], cur: dict, lively: dict[str, str], expert: dict[str, str]) -> None:
    """Picks which answers get a playful clue, for days still to come. The
    choice is kept with the day, so later clue writing never changes it."""
    for i, p in enumerate(cal):
        day = day_of(i)
        if day <= date.today() or day < LIVELY_FROM or "k" in p:
            continue
        recent = Counter(w for q in cal[max(0, i - 14):i] for w in q.get("k", []))
        ws = answers(p["g"], side(p))
        own = set(p["f"]) if "t" in p else set()
        rng = random.Random(day.isoformat())
        # Expert clues are for the back half of the week.
        pool = [w for w in ws if w not in own and "phrase" not in cur[w] and w not in SAT
                and (w in lively or (w in expert and day.weekday() >= 3))]
        rng.shuffle(pool)
        pool.sort(key=lambda w: (recent[w], w not in lively))
        said = {cur[w]["clue"].lower() for w in ws}
        picks: list[str] = []
        for w in pool:
            clue = lively.get(w) or expert[w]
            hit = {x.upper() for x in re.findall(r"[a-z]+", clue.lower())} & set(ws)
            if len(picks) < LIVELY[day.weekday()] and clue.lower() not in said \
                    and not any(len(x) > 3 for x in hit):
                picks.append(w)
                said.add(clue.lower())
        p["k"] = sorted(picks)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--add", nargs="*", default=[],
                    help="jsonl from make_puzzles.py, to put in reserve")
    ap.add_argument("--top-up", action="store_true", help="schedule from the reserve")
    ap.add_argument("--theme", nargs=2, metavar=("DATE", "FILE"),
                    help="put the first puzzle of a make_theme.py file on a day not played yet")
    ap.add_argument("--replace-from", type=date.fromisoformat,
                    help="drop the schedule from this day on first. Before release only")
    ap.add_argument("--until", type=date.fromisoformat, 
                    default=date.today() + timedelta(days=31))
    a = ap.parse_args()

    cur, sat = load_curated(), sat_set()
    cal = json.loads(CALENDAR.read_text()) if CALENDAR.exists() else []
    if a.replace_from:
        cal = cal[:(a.replace_from - ANCHOR).days]
    reserve = {p["g"]: p for f in [RESERVE, *map(Path, a.add)] if f.exists()
               for p in map(json.loads, f.read_text().splitlines())}
    if a.theme:
        day = date.fromisoformat(a.theme[0])
        if day <= date.today():
            raise SystemExit("that day has been played")
        p = json.loads(Path(a.theme[1]).read_text().splitlines()[0])
        i = (day - ANCHOR).days
        reserve[cal[i]["g"]] = cal[i]
        cal[i] = {k: p[k] for k in "gft"}
    if a.top_up:
        pool = [p for p in reserve.values() if not validate(p, cur)]
        first = len(cal)
        # Whole weeks, so each can build from Monday to Saturday.
        extend(cal, pool, a.until + timedelta(days=6 - a.until.weekday()), cur)
        spread(cal, first, cur)

    lively, expert = load_lively(), load_expert()
    enliven(cal, cur, lively, expert)
    starters = json.loads(STARTERS.read_text())
    packs = json.loads(BONUS.read_text()) if BONUS.exists() else []
    bonus = [p for pack in packs for p in pack]
    experts = json.loads(EXPERTS.read_text()) if EXPERTS.exists() else []
    everything = cal + starters + bonus + experts
    bad = [f"{day_of(i)}: {e}" for i, p in enumerate(cal) for e in validate(p, cur)]
    bad += [f"starter {i}: {e}" for i, p in enumerate(starters, 1) for e in validate(p, cur)]
    bad += [f"bonus {i}: {e}" for i, p in enumerate(bonus, 1) for e in validate(p, cur)]
    bad += [f"expert {i}: {e}" for i, p in enumerate(experts, 1) for e in validate(p, cur)]
    grids = [p["g"] for p in everything]
    bad += [f"used twice: {g}" for g in set(grids) if grids.count(g) > 1]
    bad += [f"{day_of(i)}: wrong size for the day" for i, p in enumerate(cal)
            if (side(p) == 15) != (day_of(i).weekday() == 6)]
    # Played back to back, so nothing may come up twice: the first day's binge
    # of starters and pack 1, then each later pack.
    for name, run in [("starters and pack 1", starters + sum(packs[:1], []))] + [
            (f"pack {i}", pack) for i, pack in enumerate(packs[1:], 2)]:
        met: set[str] = set()
        for p in run:
            now = {k for w in answers(p["g"], side(p)) for k in alike(w, cur)}
            bad += [f"{name} repeats {k}" for k in now & met]
            met |= now
    used = sorted({w for p in everything for w in answers(p["g"], side(p))})
    for w in used:
        r = cur.get(w)
        if r and "phrase" not in r:
            row = [w, r["rating"], r["clue"]] + ([r["definition"], r["alt"]] if "alt" in r else [])
            bad += [f"{w}: {e}" for e in problems("\t".join(row), w in sat)]
    for w in lively:
        bad += [f"{w} (lively): {e}" for e in expert_problems(w, lively[w], cur[w]["clue"])]
    for w in expert:
        if "phrase" not in cur[w]:
            bad += [f"{w} (expert): {e}" for e in expert_problems(w, expert[w], cur[w]["clue"])]
    # Expert mode needs every clue of a puzzle, each different from the others.
    ready = set()
    for p in everything:
        ws = answers(p["g"], side(p))
        if p in experts and not all(w in expert for w in ws):
            bad.append(f"no Expert clue: {[w for w in ws if w not in expert]}")
        if all(w in expert for w in ws):
            ready |= set(ws)
            if len({expert[w].lower() for w in ws}) != len(ws):
                bad.append(f"two answers share an expert clue in {p['f']}")
    if bad:
        raise SystemExit("not published:\n  " + "\n  ".join(bad[:40]))

    taken = {p["g"] for p in everything}
    reserve = [{"g": g, "f": p["f"]} for g, p in reserve.items() if g not in taken]
    RESERVE.write_text("".join(json.dumps(p) + "\n" for p in reserve))
    CALENDAR.write_text("[\n" + ",\n".join(json.dumps(p) for p in cal) + "\n]\n")
    OUT.write_text(json.dumps({
        "anchor": ANCHOR.isoformat(),
        "clues": {w: cur[w]["clue"] for w in used},
        # Including words met only as the clue to a phrase.
        "sat": {**{w: [cur[w]["definition"], cur[w]["alt"]]
                   for w in used if w in sat and "phrase" not in cur[w]},
                **{cur[w]["teaches"]: [cur[w]["definition"], alt_of(cur[w]["teaches"], cur)]
                   for w in used if "phrase" in cur[w]}},
        "phrases": {w: [cur[w]["phrase"], cur[w]["teaches"]] for w in used if "phrase" in cur[w]},
        "lively": {w: lively.get(w) or expert[w] for w in sorted({w for p in cal for w in p.get("k", [])})},
        "expert": {w: expert[w] for w in used if w in ready},
        "synonyms": synonyms(sat),
        "levels": {w: LEVELS[w] for w in used if LEVELS[w] > 2},
        "puzzles": [packed(p) for p in cal],
        "starters": [packed(p) for p in starters],
        "bonus": [[packed(p) for p in pack] for pack in packs],
        "experts": [packed(p) for p in experts],
    }, separators=(",", ":"), ensure_ascii=False))

    short = [f"{day_of(i):%b %d} {len(p['k'])}/{LIVELY[day_of(i).weekday()]}" for i, p in enumerate(cal)
             if "k" in p and len(p["k"]) < LIVELY[day_of(i).weekday()]]
    print(f"playful clues: {sum(len(p.get('k', [])) for p in cal)}. Days wanting more: {short or 'none'}")
    print("difficulty from " + f"{day_of(0):%b %d}: " + "".join(" EMH"[rating(p)] + (" " if day_of(i).weekday() == 6 else "") for i, p in enumerate(cal)))
    entries = [w for p in cal for w in answers(p["g"], side(p))]
    n_sat = sum(w in sat for w in entries)
    n_weak = sum(cur[w]["rating"] == "W" for w in entries)
    print(f"{len(starters)} starters, {len(packs)} bonus packs, "
          f"{sum(all(w in expert for w in answers(p['g'], side(p))) for p in everything)} with Expert clues, {len(cal)} dailies, {day_of(0)} to {day_of(len(cal) - 1)}, "
          f"{OUT.stat().st_size / 1e6:.2f} MB")
    print(f"{len(reserve)} in reserve, {sum(side(p) == 15 for p in reserve)} of them Sundays")
    print(f"{len(entries):,} entries, {len(used):,} distinct answers")
    print(f"{n_sat / len(entries):.1%} SAT, {n_weak / len(entries):.1%} weak, "
          f"{len({w for w in used if w in sat}):,} different SAT words")


if __name__ == "__main__":
    main()
