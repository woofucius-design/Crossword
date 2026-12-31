"""
Makes a synonym Sunday: a 15x15 where the long theme answers all share one clue.

  python3 make_theme.py "Gone in a Flash" --minutes 3 --seed 1 --out FILE.jsonl

data/themes.json has the ideas. Its four theme answers are listed top to bottom:
the first and last must be the same length, and so must the middle two. (Five,
with one across the centre, was tried on 11,000 grids and never filled.) They
are put in first. Black squares then move about until every word crossing them
has plenty of candidates, and the solver fills the rest.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import subprocess
import tempfile
import time
from pathlib import Path

from curate import load_curated, sat_set
from make_puzzles import alike, answers, clash, solver
from morphology import _stem
from nyt_grid import _all_runs_ok, _clump_ok, _connected, make_nyt_grid
from publish_puzzles import validate

HERE = Path(__file__).parent
N = 15


def place(grid: list[list[str]], row: int, col: int, word: str) -> bool:
    """Puts a word in a row with black ends, turning scraps under three
    squares black. False if it won't sit cleanly."""
    end = col + len(word)
    if any(grid[row][c] != "." for c in range(N)):
        return False
    grid[row][col:end] = word
    for scrap in (range(0, col), range(end, N)):
        cells = list(scrap)
        if not cells:
            continue
        edge = cells[-1] if cells[0] == 0 and col else cells[0]
        grid[row][edge] = "#"
        rest = [c for c in cells if c != edge]
        if 0 < len(rest) < 3:
            for c in rest:
                grid[row][c] = "#"
    return True


def layout(words: list[str], rng: random.Random) -> list[list[str]] | None:
    """Theme rows, in two mirrored pairs."""
    a, b, b2, a2 = words
    if rng.random() < 0.5:
        a, a2 = a2, a
    if rng.random() < 0.5:
        b, b2 = b2, b
    grid = [["."] * N for _ in range(N)]
    r1, r2 = rng.choice([(2, 6), (3, 6), (2, 5), (1, 5)])
    c1 = rng.choice([0, 1, N - len(a) - 1, N - len(a)])
    c2 = rng.choice([c for c in range(N - len(b) + 1)])
    ok = (place(grid, r1, c1, a) and place(grid, N - 1 - r1, N - c1 - len(a2), a2)
          and place(grid, r2, c2, b) and place(grid, N - 1 - r2, N - c2 - len(b2), b2))
    flat = [grid[r][c] == "#" for r in range(N) for c in range(N)]
    return grid if ok and flat == flat[::-1] else None


class Room:
    """How many words fit a slot, given the letters already in it."""

    def __init__(self, words: list[str]):
        self.all: dict[int, int] = {}
        self.at: dict[tuple[int, int, str], int] = {}
        self.seen: dict[str, float] = {}
        for i, w in enumerate(words):
            self.all[len(w)] = self.all.get(len(w), 0) | 1 << i
            for j, ch in enumerate(w):
                k = (len(w), j, ch)
                self.at[k] = self.at.get(k, 0) | 1 << i

    def cost(self, slot: str) -> float:
        if slot not in self.seen:
            n = len(slot)
            fit = self.all.get(n, 0)
            for j, ch in enumerate(slot):
                if ch != ".":
                    fit &= self.at.get((n, j, ch), 0)
            count = bin(fit).count("1")
            self.seen[slot] = (0 if slot.isalpha() else 80 if not count
                               else 40 / count + max(0, 7 - math.log2(count)) + max(0, n - 7))
        return self.seen[slot]

    def total(self, grid: list[list[str]]) -> float:
        lines = ["".join(row) for row in grid] + ["".join(c) for c in zip(*grid)]
        return sum(self.cost(x) for line in lines for x in line.split("#") if x)


def settle(grid: list[list[str]], fixed: list[list[str]], room: Room,
           rng: random.Random, steps: int = 2500) -> float:
    """Moves black squares, in mirrored pairs, to where the crossings are easiest."""
    free = [(r, c) for r in range(N) for c in range(N)
            if fixed[r][c] == "." and fixed[N - 1 - r][N - 1 - c] == "."]
    now = room.total(grid)
    for step in range(steps):
        heat = 3 * (1 - step / steps) + 0.05
        cells = [rng.choice(free)]
        if rng.random() < 0.7:
            r, c = cells[0]
            near = [q for q in free if 0 < abs(q[0] - r) + abs(q[1] - c) <= 2]
            if near:
                cells.append(rng.choice(near))
        flip = {q for r, c in cells for q in ((r, c), (N - 1 - r, N - 1 - c))}
        for r, c in flip:
            grid[r][c] = "." if grid[r][c] == "#" else "#"
        new = now + 99
        if 34 <= sum(row.count("#") for row in grid) <= 42 and _all_runs_ok(grid, N):
            new = room.total(grid)
            if new > now and rng.random() > math.exp((now - new) / heat):
                new = now + 99
            elif not (_clump_ok(grid, N, 3) and _connected(grid, N)):
                new = now + 99
        if new < now + 99:
            now = new
        else:
            for r, c in flip:
                grid[r][c] = "." if grid[r][c] == "#" else "#"
    return now


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("title")
    ap.add_argument("--minutes", type=float, default=3)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--weak", type=int, default=4)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    theme = next(t for t in json.loads((HERE / "data/themes.json").read_text())
                 if t["title"] == a.title)
    rng = random.Random(a.seed)
    cur, sat = load_curated(), sat_set()
    group = theme["words"]
    banned = {k for w in group + theme["ban"] if w in cur for k in alike(w, cur)}
    roots: dict[str, int] = {}
    usable = []
    with tempfile.NamedTemporaryFile("w", suffix=".tsv", delete=False) as tf:
        for w, r in cur.items():
            if w in group:
                tf.write(f"{w}\t0\t{roots.setdefault('theme:' + w, len(roots))}\t0\n")
            elif r["rating"] not in "XB" and len(w) <= N and not alike(w, cur) & banned:
                usable.append(w)
                kind = 2 if r["rating"] == "W" else 0 if w in sat else 1
                tf.write(f"{w}\t{kind}\t{roots.setdefault(_stem(w), len(roots))}\t0\n")
    p = subprocess.Popen([solver(), tf.name, str(a.seed), "3"], text=True,
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    room = Room(usable + group)
    made = tries = 0
    costs: list[float] = []
    t0 = time.time()
    with open(a.out, "a") as out:
        while time.time() - t0 < a.minutes * 60:
            start = layout(group, rng)
            grid = start and make_nyt_grid(N, rng, rng.randint(34, 40), start=start)
            if not grid:
                continue
            costs.append(settle(grid, start, room, rng))
            # Only the easier half is worth the solver's time.
            if costs[-1] > sorted(costs)[len(costs) // 2]:
                continue
            tries += 1
            flat = "".join("".join(r) for r in grid)
            p.stdin.write(f"{N} {flat} {a.weak} 1000 99 0 0 6 0 1\n")
            p.stdin.flush()
            g = p.stdout.readline().split()[0]
            if g == "-":
                continue
            ws = answers(g, N)
            row = {"g": g, "f": group, "t": theme["title"], "c": theme["clue"]}
            others = [w for w in ws if w not in group]
            if clash(others, cur) or validate(row, cur):
                continue
            made += 1
            row |= {"sat": sum(w in sat for w in ws),
                    "weak": sum(cur[w]["rating"] == "W" for w in ws), "n": len(ws)}
            out.write(json.dumps(row) + "\n")
            out.flush()
    print(f"{made} made from {tries} grids, difficulty {min(costs):.0f} to {max(costs):.0f}")


if __name__ == "__main__":
    main()
