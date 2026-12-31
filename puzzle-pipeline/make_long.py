"""
Makes a 15x15 around a mirrored pair of very long answers (data/long.txt).

  python3 make_long.py --minutes 2 --seed 1 --out FILE.jsonl

The random grids of make_puzzles.py almost never leave a gap of 13 or more, so
here the pair goes in first, as in make_theme.py. Black squares then move to
wherever the crossings are easiest, and the solver fills the rest. (Fixing a
second pair as well was tried on 2,000 grids and never filled.)
"""
from __future__ import annotations

import argparse
import json
import random
import subprocess
import tempfile
import time
from pathlib import Path

from curate import load_curated, sat_set
from make_puzzles import answers, clash, family, solver
from make_theme import N, Room, place, settle
from morphology import _stem
from nyt_grid import make_nyt_grid
from publish_puzzles import validate

HERE = Path(__file__).parent


def long_words() -> list[str]:
    rows = (HERE / "data/long.txt").read_text().splitlines()
    return [w for r in rows if not r.startswith("#") for w in r.split()]


def layout(pair: tuple[str, str], rng: random.Random):
    """The pair in mirrored rows. None if it won't sit cleanly."""
    a, b = pair
    grid = [["."] * N for _ in range(N)]
    r, c = rng.choice([2, 3, 3, 4, 4, 5]), rng.choice([c for c in (0, 1, 2) if c <= N - len(a)])
    if not (place(grid, r, c, a) and place(grid, N - 1 - r, N - c - len(b), b)):
        return None
    flat = [grid[r][c] == "#" for r in range(N) for c in range(N)]
    return grid if flat == flat[::-1] else None


def theme_of(ws: list[str], pair: tuple[str, str], sat: set[str]) -> list[str]:
    """The pair, and the next longest SAT words."""
    rest = sorted((w for w in ws if w in sat and w not in pair), key=len, reverse=True)
    return [*pair, *rest[:2]]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--minutes", type=float, default=2)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--weak", type=int, default=3)
    ap.add_argument("--nodes", type=int, default=3000)
    ap.add_argument("--length", type=int, choices=(13, 14, 15), help="only this length")
    ap.add_argument("--pair", nargs=2, help="only these two answers")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    rng = random.Random(a.seed)
    cur, sat = load_curated(), sat_set()
    long = [w for w in long_words() if w in cur and (not a.length or len(w) == a.length)]
    roots: dict[str, int] = {}
    usable = []
    with tempfile.NamedTemporaryFile("w", suffix=".tsv", delete=False) as tf:
        for w, r in cur.items():
            if r["rating"] not in "XB" and len(w) <= N:
                usable.append(w)
                kind = 2 if r["rating"] == "W" else 0 if w in sat else 1
                tf.write(f"{w}\t{kind}\t{roots.setdefault(_stem(w), len(roots))}\t0\n")
    p = subprocess.Popen([solver(), tf.name, str(a.seed), "3"], text=True,
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    room = Room(usable)
    made = tries = 0
    costs: list[float] = []
    t0 = time.time()
    with open(a.out, "a") as out:
        while time.time() - t0 < a.minutes * 60:
            first = rng.choice(long)
            mates = [w for w in long if len(w) == len(first) and w != first]
            pair = tuple(rng.sample(a.pair, 2)) if a.pair else (first, rng.choice(mates))
            if clash(list(pair), cur):
                continue
            start = layout(pair, rng)
            grid = start and make_nyt_grid(N, rng, rng.randint(34, 40), start=start)
            if not grid:
                continue
            costs.append(settle(grid, start, room, rng, 1800))
            # Only the easiest third is worth the solver's time.
            if costs[-1] > sorted(costs)[len(costs) // 3]:
                continue
            tries += 1
            flat = "".join("".join(r) for r in grid)
            p.stdin.write(f"{N} {flat} {a.weak} {a.nodes} 99 0 0 6 0 1\n")
            p.stdin.flush()
            g = p.stdout.readline().split()[0]
            if g == "-":
                continue
            ws = answers(g, N)
            row = {"g": g, "f": theme_of(ws, pair, sat)}
            if clash(ws, cur) or family(ws) or validate(row, cur):
                continue
            made += 1
            row |= {"sat": sum(w in sat for w in ws),
                    "weak": sum(cur[w]["rating"] == "W" for w in ws), "n": len(ws)}
            out.write(json.dumps(row) + "\n")
            out.flush()
    print(f"{made} made from {tries} of {len(costs)} grids, difficulty {min(costs):.0f} to {max(costs):.0f}")


if __name__ == "__main__":
    main()
