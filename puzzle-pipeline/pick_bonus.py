"""
Chooses the bonus packs: sets of five that open as a player masters words.

  python3 pick_bonus.py POOL.jsonl [...]

Writes data/bonus.json, a list of packs. Like the starters they are fixed once
shipped, because saved games refer to them by position, so this refuses to
replace packs that exist: new ones are only ever added after them.

Packs get bigger and harder. Within the set SAT words repeat as little as
possible, in the starters not at all if it can be helped: a player opens a pack
because they want new words.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from curate import load_curated, sat_set
from make_puzzles import answers, frequency_rank
from publish_puzzles import CALENDAR, STARTERS, side, validate

OUT = Path(__file__).parent / "data" / "bonus.json"

PACKS = [
    (7, 7, 9, 9, 11),
    (7, 9, 9, 11, 11),
    (9, 9, 11, 11, 15),
    (9, 11, 11, 11, 15),
    (11, 11, 11, 11, 15),
    (11, 11, 11, 15, 15),
]


def main() -> None:
    cur, sat, rank = load_curated(), sat_set(), frequency_rank()
    calendar, starters = json.loads(CALENDAR.read_text()), json.loads(STARTERS.read_text())
    packs = json.loads(OUT.read_text()) if OUT.exists() else []
    taken = {p["g"] for p in calendar + starters + [p for pack in packs for p in pack]}

    pool = []
    for f in sys.argv[1:]:
        for line in Path(f).read_text().splitlines():
            p = json.loads(line)
            if p["g"] in taken or validate(p, cur) or "ASS" in answers(p["g"], side(p)):
                continue
            taken.add(p["g"])
            p["ws"] = answers(p["g"], side(p))
            p["sat"] = {w for w in p["ws"] if w in sat}
            weak = sum(cur[w]["rating"] == "W" for w in p["ws"])
            rarity = sum(math.log10(rank.get(w, 60_000)) for w in p["ws"]) / len(p["ws"])
            p["hard"] = rarity
            p["weak"] = weak
            pool.append(p)

    met = {w for p in starters + [p for pack in packs for p in pack]
           for w in answers(p["g"], side(p))}
    for i in range(len(packs), len(PACKS)):
        pack = []
        for size in PACKS[i]:
            best = min(
                (p for p in pool if side(p) == size),
                key=lambda p: (p["hard"] * (1.5 if i < 2 else 0.8)
                               + 0.3 * p["weak"]
                               + 1.0 * len(p["sat"] & met) / len(p["sat"])
                               + 0.05 * len(met & set(p["ws"]))
                               - 6 * len(p["sat"]) / len(p["ws"])),
            )
            pool.remove(best)
            met |= set(best["ws"])
            pack.append(best)
        packs.append([{"g": p["g"], "f": p["f"]} for p in pack])

    OUT.write_text("[\n" + ",\n".join(
        " [\n" + ",\n".join("  " + json.dumps(p) for p in pack) + "\n ]" for pack in packs) + "\n]\n")

    old = {w for p in starters for w in answers(p["g"], side(p)) if w in sat}
    for i, pack in enumerate(packs, 1):
        words = [w for p in pack for w in answers(p["g"], side(p))]
        s = {w for w in words if w in sat}
        weak = sum(cur[w]["rating"] == "W" for w in words)
        print(f"pack {i}: {[side(p) for p in pack]}  {len(s)} SAT words, {len(s - old)} new, "
              f"{sum(w in sat for w in words) / len(words):.0%} SAT, {weak} weak of {len(words)}")
        old |= s


if __name__ == "__main__":
    main()
