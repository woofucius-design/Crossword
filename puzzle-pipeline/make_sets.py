"""
Makes the starter pack and the bonus packs free of repeats.

  python3 make_sets.py starters
  python3 make_sets.py pack 1        (after the starters: it avoids them too)
  python3 make_sets.py pack 2 ...

These are played back to back, so the same answer twice is jarring in a way it
isn't between dailies a week apart. Within a set no two puzzles share an
answer, a root (AGE, AGED) or a clue. Pack 1 also avoids the starters, since a
keen player reaches it on the first day.

Puzzles that don't clash are kept, and the rest are made afresh, so running it
again on a clean set changes nothing. Both files are fixed once the app has
shipped: saved games refer to puzzles by position.
"""
from __future__ import annotations

import json
import math
import subprocess
import sys
import tempfile
from functools import partial
from itertools import combinations
from pathlib import Path

from curate import load_curated, sat_set
from make_puzzles import alike, answers, frequency_rank
from publish_puzzles import BONUS, CALENDAR, STARTERS, side, validate

HERE = Path(__file__).parent

STARTER_SIZES = [7] * 4 + [9] * 3 + [11] * 4 + [15]
# Solvers singled this one out, so it stays whatever else changes.
LOCKED_STARTERS = [11]
PACK_SIZES = [
    # No minis: they are mostly three-letter words, and the starters took those.
    [9, 9, 9, 11, 11],
    [7, 9, 9, 11, 11],
    [9, 9, 11, 11, 15],
    [9, 11, 11, 11, 15],
    [11, 11, 11, 11, 15],
    [11, 11, 11, 15, 15],
]
SECONDS = {7: 20, 9: 60, 11: 100, 15: 150}
JOBS = 4

cur, sat, rank = load_curated(), sat_set(), frequency_rank()


def words(p: dict) -> list[str]:
    return answers(p["g"], side(p))


def keys(p: dict) -> set[str]:
    return {k for w in words(p) for k in alike(w, cur)}


def keep(pack: list[dict], sizes: list[int], locked: list[int], outside: set[str]) -> list[int]:
    """The most puzzles that don't clash with each other or with `outside`."""
    ks = [keys(p) for p in pack]
    ok = [i for i in range(len(pack))
          if i in locked or (side(pack[i]) == sizes[i] and not ks[i] & outside)]
    for n in range(len(ok), 0, -1):
        for some in combinations(ok, n):
            if set(locked) <= set(some) and all(not ks[i] & ks[j] for i, j in combinations(some, 2)):
                return list(some)
    return list(locked)


def difficulty(p: dict) -> float:
    ws = words(p)
    rarity = sum(math.log10(rank.get(w, 60_000)) for w in ws) / len(ws)
    return rarity + 0.3 * sum(cur[w]["rating"] in "WB" for w in ws)


def score(p: dict) -> float:
    """Lower is better: easy, clean, and rich in vocabulary."""
    ws = words(p)
    return difficulty(p) - 4 * sum(w in sat for w in ws) / len(ws)


def make(size: int, ban: set[str], easy: bool, seed: int, taken: set[str]) -> dict:
    with tempfile.TemporaryDirectory() as d:
        banned, avoid = Path(d) / "ban", Path(d) / "avoid"
        banned.write_text("\n".join(ban))
        avoid.write_text("\n".join(json.dumps(p) for p in json.loads(CALENDAR.read_text())[:60]))
        for attempt in range(8):
            runs = []
            for j in range(JOBS):
                cmd = [sys.executable, "make_puzzles.py", "--size", size, "--count", 40,
                       "--minutes", SECONDS[size] / 60, "--seed", seed * 100 + attempt * 10 + j,
                       "--ban", banned, "--avoid", avoid, "--out", Path(d) / f"{attempt}{j}",
                       "--weak", {7: 0, 9: 0 if easy else 1, 11: 1, 15: 2}[size]]
                if easy and attempt < 3:  # then any word that has been approved
                    cmd += ["--max-rank", 30_000 + 15_000 * attempt]
                if size == 15:
                    cmd += ["--grids", 14, "--node-limit", 500, "--restarts", 10]
                runs.append(subprocess.Popen([str(c) for c in cmd], cwd=HERE,
                                             stdout=subprocess.DEVNULL))
            for r in runs:
                r.wait()
            pool = [json.loads(l) for f in Path(d).glob("[0-9]*") for l in f.read_text().splitlines()]
            pool = [p for p in pool if not validate(p, cur) and p["g"] not in taken
                    and "ASS" not in words(p) and sum(w in sat for w in words(p)) >= (5 if attempt < 2 else 4)]
            if pool:
                best = min(pool, key=score)
                print(f"  {size}x{size}: best of {len(pool)}, theme {','.join(best['f'])}", flush=True)
                return {"g": best["g"], "f": best["f"]}
    raise SystemExit(f"no {size}x{size} found")


def rebuild(pack, sizes, locked, outside, easy, seed, save) -> list[dict]:
    kept = {i: pack[i] for i in keep(pack, sizes, locked, {k for w in outside for k in alike(w, cur)})}
    print(f"keeping {[i + 1 for i in kept]} of {len(sizes)}", flush=True)
    taken = {p["g"] for p in json.loads(CALENDAR.read_text())}
    # Smallest first: the minis are the front door and need the short, common
    # words, which run out. Bigger grids have more to choose from.
    for i in sorted((i for i in range(len(sizes)) if i not in kept), key=lambda i: sizes[i]):
        ban = outside | {w for p in kept.values() for w in words(p)}
        kept[i] = make(sizes[i], ban, easy, seed * 100 + i, taken)
        save([kept.get(j, pack[j]) for j in range(len(sizes))])
    # Easiest first within each size, leaving locked puzzles where they are.
    out = []
    for size in sorted(set(sizes)):
        at = [i for i in range(len(sizes)) if sizes[i] == size]
        out += [kept[i] for i in at] if set(at) & set(locked) else sorted(
            (kept[i] for i in at), key=difficulty)
    return out


def save_starters(out: list[dict]) -> None:
    STARTERS.write_text("[\n" + ",\n".join(json.dumps(p) for p in out) + "\n]\n")


def save_pack(n: int, out: list[dict]) -> None:
    packs = json.loads(BONUS.read_text())  # another run may have saved since
    packs[n - 1] = out
    BONUS.write_text("[\n" + ",\n".join(
        " [\n" + ",\n".join("  " + json.dumps(p) for p in x) + "\n ]" for x in packs) + "\n]\n")


def main() -> None:
    starters = json.loads(STARTERS.read_text())
    if sys.argv[1] == "starters":
        save_starters(rebuild(starters, STARTER_SIZES, LOCKED_STARTERS, set(), True, 1,
                              save_starters))
        return
    for n in map(int, sys.argv[2:]):
        pack = json.loads(BONUS.read_text())[n - 1]
        outside = {w for p in starters for w in words(p)} if n == 1 else set()
        save = partial(save_pack, n)
        save(rebuild(pack, PACK_SIZES[n - 1], [], outside, n == 2, 10 + n, save))


if __name__ == "__main__":
    main()
