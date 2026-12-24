"""
Chooses the starter pack: a fixed set every player has from the first launch.

  python3 pick_starters.py output/v2_starter/*.jsonl output/v2_pool/*.jsonl

Writes data/starters.json, easiest first within each size. Like the calendar,
the pack is fixed once the app has shipped: saved games refer to it by
position. The current #12 was swapped in by hand after a real solver singled it
out, so rerunning this would lose it. Candidates for the small sizes come from
make_puzzles.py --max-rank, which sticks to common words.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from curate import load_curated, sat_set
from make_puzzles import answers, frequency_rank
from publish_puzzles import CALENDAR, side, validate

HERE = Path(__file__).parent
OUT = HERE / "data" / "starters.json"

# A gentle ramp: three-minute minis first, one full-size puzzle to finish.
PACK = [(7, 4), (9, 3), (11, 4), (15, 1)]


def main() -> None:
    cur, sat, rank = load_curated(), sat_set(), frequency_rank()
    scheduled = {p["g"] for p in json.loads(CALENDAR.read_text())}
    pool = []
    for f in sys.argv[1:]:
        for line in Path(f).read_text().splitlines():
            p = json.loads(line)
            if p["g"] in scheduled or validate(p, cur):
                continue
            p["ws"] = answers(p["g"], side(p))
            weak = sum(cur[w]["rating"] == "W" for w in p["ws"])
            rarity = sum(math.log10(rank.get(w, 60_000)) for w in p["ws"]) / len(p["ws"])
            p["hard"] = rarity + 0.35 * weak
            p["sat"] = sum(w in sat for w in p["ws"])
            pool.append(p)

    pack, used = [], set()
    for size, count in PACK:
        chosen = []
        for _ in range(count):
            # Every puzzle has to teach something, and feel different.
            best = min(
                (p for p in pool if side(p) == size and p["sat"] >= 5
                 and not used & {w for w in p["ws"] if len(w) > 4}),
                key=lambda p: p["hard"] + 0.12 * len(used & set(p["ws"])) - 0.03 * p["sat"],
            )
            used |= set(best["ws"])
            chosen.append(best)
        pack += sorted(chosen, key=lambda p: p["hard"])

    OUT.write_text("[\n" + ",\n".join(
        json.dumps({"g": p["g"], "f": p["f"]}) for p in pack) + "\n]\n")
    for i, p in enumerate(pack, 1):
        n = side(p)
        print(f"\n{i}. {n}x{n}  difficulty {p['hard']:.2f}  {p['sat']} SAT of {len(p['ws'])}")
        for r in range(n):
            print("   " + " ".join(p["g"][r * n:(r + 1) * n]).replace("#", "."))


if __name__ == "__main__":
    main()
