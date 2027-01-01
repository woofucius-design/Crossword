"""
Everything that is wrong with every puzzle, free and sold, by the rules as they are now.

  python3 check_all.py              what breaks a rule
  python3 check_all.py --fills      only weak answers, for puzzles made before fills.py
  python3 check_all.py --used       writes data/used.tsv, how many puzzles have each answer
  python3 check_all.py --older      writes data/older_grids.txt: the free puzzles that may stay
"""
from __future__ import annotations

import json
import sys

from tools import *  # noqa: F403
from casual import WAYS_IN, glances
from tools import CURATED, NAMES, VOCAB
from publish_puzzles import BONUS, CALENDAR, EXPERTS, STARTERS, day_of


def free() -> list[tuple[str, dict, int | None]]:
    """Name, puzzle, and the level it has to have, if it must have a certain one."""
    read = lambda f: json.loads(f.read_text())  # noqa: E731
    return ([(f"{day_of(i)}", p, None) for i, p in enumerate(read(CALENDAR))]
            + [(f"starter {i}", p, None) for i, p in enumerate(read(STARTERS), 1)]
            + [(f"pack {a}.{b}", p, None) for a, x in enumerate(read(BONUS), 1) for b, p in enumerate(x, 1)]
            + [(f"expert {i}", p, 4) for i, p in enumerate(read(EXPERTS), 1)])


def sold() -> list[tuple[str, dict, int]]:
    return [(f"{k} pack {i}", p, level) for level, k in enumerate(private.LEVELS, 1) for i, p in enumerate(private.pool(k), 1)]


def main() -> None:
    only, n = "--fills" in sys.argv, 0
    everything = free() + sold()
    if "--older" in sys.argv:
        keep = [(fills.key(p["g"]), name) for name, p, level in free() if fill_problems(p, level or rating(p))
                or any(CURATED[w]["rating"] == "X" for w in answers(p["g"], side(p)))
                or any(a in NAMES and b in NAMES for a, b in crossings(p["g"]))]
        fills.OLDER.write_text("# Made before the rules in fills.py. Take one out when it is done again.\n"
                               + "".join(f"{k}  {name}\n" for k, name in keep))
        print(f"{len(keep)} may stay as they are")
        return
    if "--used" in sys.argv:
        from collections import Counter
        times = Counter(w for _, p, _ in everything for w in set(answers(p["g"], side(p))))
        fills.USED.write_text(f"# {len(everything)} puzzles, free and sold\n"
                              + "".join(f"{w}\t{n}\n" for w, n in sorted(times.items(), key=lambda x: (-x[1], x[0])) if n > 1))
        print(f"{sum(n > fills.WORN_AT * len(everything) for n in times.values())} are in more than {fills.WORN_AT:.0%} of them")
        return
    for name, p, level in everything:
        level = level or rating(p)
        out = fill_problems(p, level) + [f"{w} is banned" for w in answers(p["g"], side(p)) if CURATED[w]["rating"] == "X"]
        if not only:
            out = list(dict.fromkeys(problems(p, level) + out))
            if level in WAYS_IN and (got := glances(p)) < WAYS_IN[level]:
                out.append(f"only {got:.0%} got at a glance")
            if vocab(p) < VOCAB[side(p)]:
                out.append(f"teaches only {vocab(p)}")
        if out:
            n += 1
            print(f"{name}, {side(p)}x{side(p)} {'EMHX'[level - 1]}: {'; '.join(out)}")
    print(f"{n} of {len(everything)} have something")


if __name__ == "__main__":
    main()
