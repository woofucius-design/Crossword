"""
Fills part of a grid again, or nearly all of it: to be rid of an answer, or to teach more.

  python3 refill.py LEVEL FILE.jsonl N --out OUT.jsonl [--remove "WORD WORD"] [--avoid WORDS.txt]
                    [--whole] [--seconds 30]

N is which puzzle of the file. Everything outside the part keeps its answers and its clues,
and phrases and arcane words always stay. With --whole only those do. The best few that break
no rule are written, the best first. tune_clues.py can then even out what is left.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import re
import subprocess
from pathlib import Path

import met
from casual import open_up
from tools import *  # noqa: F403
from tools import ARCANE, BANK, CLUES, CURATED, LEVELS, NAMES, PACE, PLAIN, SAT, SLOW
from make_puzzles import alike, clash, family

# How many get the best clue of a word that may go in, and of the clue it is given.
LEAST = {1: 0.6, 2: 0.4, 3: 0.3, 4: 0.15}
USUAL = {1: 0.85, 2: 0.72, 3: 0.6, 4: 0.45}


def solver() -> str:
    exe, src = HERE / "refill", HERE / "refill.cpp"
    if not exe.exists() or exe.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["g++", "-O3", "-march=native", "-std=c++17", "-o", exe, src], check=True)
    return str(exe)


def fitting(w: str, level: int) -> list[str]:
    """The clues a word that is put in may have at this level."""
    return [c for c, x in BANK.get(w, {}).items() if x >= LEAST[level] and (base(w) in SAT or lone(c) not in SAT)
            and (level > 2 or c != CLUES[2].get(w)) and (kind_of(w, c) is not None or not expert_problems(w, c, ""))]


def usable(w: str, level: int, avoid: set[str]) -> bool:
    r = CURATED[w]
    if w in avoid or w not in BANK or w in ARCANE or "phrase" in r or r["rating"] == "X" or not 3 <= len(w) <= 15:
        return False
    if r["rating"] == "B" and level < 4 or w in NAMES and level == 4:
        return False
    if level == 1 and base(w) in SAT and LEVELS.get(base(w), 2) >= 4:
        return False
    return bool(fitting(w, level))


def worth(w: str) -> float:
    """For the search, which only needs them in the right order."""
    if w not in BANK:
        return 1.0
    r = CURATED[w]["rating"]
    return ((7 if w in SAT else 5 if base(w) in SAT else 0) * (met.worth(base(w)) if base(w) in SAT else 1) + min(1.5, max(BANK[w].values()) * 1.5) + (len(w) > 4)
            - 1.5 * (w in NAMES) - 2 * math.log10(1 + fills.TIMES.get(w, 0)) - 7 * (fills.FAIR if r == "W" else fills.BAD if r == "B" else 0))


def parts(p: dict, remove: set[str], whole: bool, rng: random.Random) -> list[frozenset[int]]:
    """The squares to open: boxes that take in every answer to be rid of. Half leave alone the
    words the puzzle was built round, and half, which are bigger, don't."""
    g, n = p["g"], side(p)
    all_slots = slots(g)
    must = {w for w, _ in all_slots if "phrase" in CURATED[w] or w in ARCANE} | set(p.get("v", {}))
    head = {w for w in p["f"] if len(w) > (5 if n == 15 else 7)}
    if whole:
        fixed = {x for w, cells in all_slots if w in must - remove for x in cells}
        return [frozenset(x for x, ch in enumerate(g) if ch != "#" and x not in fixed)]
    gone = [set(cells) for w, cells in all_slots if w in remove]
    out, seen = [], set()
    for stay, size in ((must | head, 30), (must, 40)):
        fixed = {x for w, cells in all_slots if w in stay - remove for x in cells}
        boxes = []
        for h in range(3, n + 1):
            for w in range(3, n + 1):
                for r in range(n - h + 1):
                    for c in range(n - w + 1):
                        if h * w > (90 if n < 15 else 130):
                            continue
                        box = frozenset(x for i in range(h) for j in range(w) if g[x := (r + i) * n + c + j] != "#" and x not in fixed)
                        if 12 <= len(box) <= (60 if n < 15 else 80) and box not in seen and all(box & cells for cells in gone):
                            seen.add(box)
                            boxes.append(box)
        rng.shuffle(boxes)
        boxes = sorted(boxes, key=lambda b: abs(len(b) - size) // 8)[:600]
        rng.shuffle(boxes)
        out += boxes[:300]
    rng.shuffle(out)
    return out


def grids(p: dict, level: int, remove: set[str] = frozenset(), avoid: set[str] = frozenset(), whole: bool = False,
          seconds: float = 30, seed: int = 1) -> list[str]:
    g, n, rng = p["g"], side(p), random.Random(seed)
    here = set(answers(g, n)) - remove
    out_ = {k for w in avoid for k in alike(w, CURATED)}
    words = [w for w in CURATED if w in here or (w not in remove and usable(w, level, out_ & alike(w, CURATED) and {w}))]
    boxes = parts(p, remove, whole, rng)
    if whole:
        boxes *= 6
    ms = seconds * 1000 / 6 if whole else 1000
    text = f"{len(words)}\n" + "".join(f"{w} {worth(w):.2f}\n" for w in words) + f"{len(boxes)}\n" \
        + "".join(f"{n} {''.join('.' if x in b else ch for x, ch in enumerate(g))}\n" for b in boxes)
    found = subprocess.run([solver(), str(ms), "400", str(seed), str(seconds)], input=text, capture_output=True, text=True).stdout
    fresh = {l.split()[2] for l in found.splitlines() if l} - {g}
    # Most ways to fill the same squares differ in a word or two: a few of each will do.
    sound = [x for x in fresh if not family(answers(x, n)) and not clash(answers(x, n), CURATED)]

    def rank(new: str) -> float:
        ws = answers(new, n)
        return sum(w in SAT for w in ws) - fills.cost(ws, CURATED) - (0 if whole else 0.25 * len(set(ws) - here))
    return sorted((x for x in sound if not remove & set(answers(x, n))), key=lambda x: (-rank(x), x))


def dress(p: dict, grid: str, level: int) -> dict | None:
    """The grid with clues: the old where the answer stayed, one as easy as is usual where it didn't."""
    ws = answers(grid, side(p))
    old = {w: c for w, c in shown(p).items() if c and w in ws and w not in p.get("v", {})}
    inside, clues = set(ws) - PLAIN, {}
    said = {c.lower() for c in old.values()}
    earned = {w: t for w, t in p.get("v", {}).items() if w in ws}
    tells = lambda w, c: {t.upper() for t in re.findall("[A-Za-z]+", c)} & (inside - {w})  # noqa: E731
    for w in ws:
        if "phrase" in CURATED[w] or w in earned:
            continue
        if w in old and not tells(w, old[w]):
            clues[w] = old[w]
            continue
        fit = [c for c in fitting(w, level) if c.lower() not in said and not tells(w, c)]
        if not fit:
            return None
        clues[w] = min(fit, key=lambda c: (abs(BANK[w][c] - USUAL[level]), c))
        said.add(clues[w].lower())
    head = [w for w in p["f"] if w in ws and (w in SAT or "phrase" in CURATED[w])]
    head += sorted((w for w in ws if w in SAT and w not in head), key=lambda w: (-len(w), w))
    return with_clues({"g": grid, "f": head[:max(1, len(p["f"]))], **({"v": earned} if earned else {})}, clues)


def judge(p: dict, level: int) -> float:
    ws = answers(p["g"], side(p))
    return (vocab(p) - fills.cost(ws, CURATED) - 3 * max(0.0, corner(p) - SLOW[level])
            - (0.6 if level < 3 else 0.2) * abs(pace(p) - PACE[level]))


def refill(p: dict, level: int, seconds: float = 30, keep: int = 5, **how) -> list[dict]:
    good = []
    for g in grids(p, level, seconds=seconds, **how)[:900]:
        if (q := dress(p, g, level)) and not problems(q, level):
            good.append(open_up(q, level) if level < 3 else q)
            if len(good) >= 60:
                break
    return sorted(good, key=lambda q: -judge(q, level))[:keep]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("level", choices=private.LEVELS)
    ap.add_argument("file")
    ap.add_argument("n", type=int)
    ap.add_argument("--remove", default="")
    ap.add_argument("--avoid", help="file of answers not to bring in, nor their relatives")
    ap.add_argument("--whole", action="store_true")
    ap.add_argument("--seconds", type=float, default=30)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    p, level = json.loads(Path(a.file).read_text().splitlines()[a.n - 1]), private.LEVELS.index(a.level) + 1
    avoid = set(Path(a.avoid).read_text().split()) if a.avoid else set()
    good = refill(p, level, a.seconds, remove=set(a.remove.upper().split()), avoid=avoid, whole=a.whole, seed=a.seed)
    before = set(answers(p["g"], side(p)))
    for q in good:
        after = set(answers(q["g"], side(q)))
        print(f"vocabulary {vocab(p)} -> {vocab(q)}, out: {' '.join(sorted(before - after))}, in: {' '.join(sorted(after - before))}")
    print(f"{len(good)} sound")
    Path(a.out).write_text("".join(json.dumps(q) + "\n" for q in good))


if __name__ == "__main__":
    main()
