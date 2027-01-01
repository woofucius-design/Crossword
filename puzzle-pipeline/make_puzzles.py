"""
Generates daily puzzles from editor-approved words only.

  python3 make_puzzles.py --size 11 --count 100 --seed 1 --out FILE.jsonl

What makes a grid acceptable:
  - its own layout, built by nyt_grid: 180-degree symmetry, black squares at
    most about a sixth of the grid, no clumps over 3
  - SAT words in symmetric pairs of the longest slots
  - every answer curated (data/curated) and none rated X
  - few weak (W) entries, and no two answers from the same root

The filling is done by fill.cpp, compiled on first use. Each output line is
{"g": grid, "f": theme words, "sat": n, "weak": n, "n": n};
publish_puzzles.py picks from these and schedules them.
"""
from __future__ import annotations

import argparse
import json
import random
import subprocess
import tempfile
import time
from collections import Counter
from pathlib import Path

import cold
import fills
import met
import private
from curate import load_arcane, load_curated, load_forms, load_pairs, load_related, load_scenes, sat_set
from morphology import _stem
from nyt_grid import make_nyt_grid

HERE = Path(__file__).parent

# How many uses a word with no measured clue is taken to have had.
UNTESTED = 7

# Black-square targets; the grid builder may overshoot by one.
SPEC = {
    7: dict(blacks=(6, 8), min_len=5, theme=(2, 4), weak=0),
    9: dict(blacks=(10, 12), min_len=6, theme=(2, 4), weak=0),
    11: dict(blacks=(17, 19), min_len=7, theme=(2, 4), weak=2),
    15: dict(blacks=(37, 41), min_len=7, theme=(4, 6), weak=6),
}


def solver() -> str:
    exe, src = HERE / "fill", HERE / "fill.cpp"
    if not exe.exists() or exe.stat().st_mtime < src.stat().st_mtime:
        tmp = exe.with_suffix(f".{random.getrandbits(32)}")
        subprocess.run(["g++", "-O3", "-march=native", "-std=c++17", "-o", tmp, src], check=True)
        tmp.replace(exe)
    return str(exe)


def answers(g: str, n: int) -> list[str]:
    rows = [g[i * n:(i + 1) * n] for i in range(n)]
    cols = ["".join(r[c] for r in rows) for c in range(n)]
    return [w for line in rows + cols for w in line.split("#") if w]


# Too common inside phrases to count as repeating.
SMALL = set("A AT IN OF ON TO UP OUT OFF THE AND FOR ALL YOUR WITH DOWN".split())


def alike(w: str, cur: dict) -> set[str]:
    """What makes two answers feel like a repeat: one root, or one clue. A phrase
    also counts as its main words and as the SAT word that clues it."""
    if "phrase" in cur.get(w, {}):
        parts = [cur[w]["teaches"]] + [x for x in cur[w]["phrase"].split() if x not in SMALL]
        return {k for x in parts for k in (_stem(x), "one:" + x)}
    # The stemmer leaves short words alone, so PROS needs help to match PRO.
    single = w[:-1] if len(w) > 3 and w[-1] == "S" and w[-2] != "S" else w
    # Two that have no clue yet don't share one.
    return {_stem(w), "one:" + single} | ({"clue:" + c.lower()} if (c := cur[w]["clue"]) else set())


# Endings that make a new word of one the stemmer sees as different.
GROWN = {"OR", "ORS", "ER", "ERS", "ED", "ING", "S", "ION", "IONS", "MENT", "AL", "Y", "LY", "NESS"}


# After a longer word these too. After a short one they are mostly chance: BEE, BEER.
GROWN_LONG = {"R", "RS", "D", "EN", "EST", "ST"}
# Look related, but aren't.
STRANGERS = {("MET", "METER")}


# ABATED is ABATE, and RESILIENT is all but RESILIENCE.
FORMS = load_forms()[0]
BASES = set(FORMS.values())
KIN = {w: group[0] for group in load_related() for w in group}


def family(ws: list[str]) -> bool:
    """EDIT with EDITORS, EERIE with EERIER, or MAKE with MAKING: one answer
    made from another."""
    have = set(ws)
    kin = [KIN.get(b, b) for w in have if (b := FORMS.get(w, w)) in KIN or w in FORMS or w in BASES]
    if len(set(kin)) < len(kin):
        return True
    for w in ws:
        for k in range(3, len(w)):
            stem, end = w[:k], w[k:]
            if (stem in have and (stem, w) not in STRANGERS
                    and (end in GROWN or k > 3 and end in GROWN_LONG or k > 4 or end == "RS")):
                return True
            if stem + "E" in have and stem + "E" != w and end in {"ING", "ION", "IONS", "OR", "ORS", "Y"}:
                return True
    return False


def clash(ws: list[str], cur: dict) -> bool:
    """Whether any two answers in one puzzle repeat each other (EVEN, GET EVEN)."""
    seen: set[str] = set()
    for w in ws:
        k = alike(w, cur)
        if k & seen:
            return True
        seen |= k
    return False


def frequency_rank() -> dict[str, int]:
    rank: dict[str, int] = {}
    for i, w in enumerate((HERE / "data" / "english_frequency.txt").open(), 1):
        rank.setdefault(w.strip().upper(), i)
    return rank


def openness(grid: list[list[str]]) -> int:
    """All-white 3x3 windows: how much of the grid is wide open, which is
    what decides whether a small, clean word list can fill it."""
    n = len(grid)
    return sum(
        all(grid[r + i][c + j] != "#" for i in range(3) for j in range(3))
        for r in range(n - 2) for c in range(n - 2))


def threes(grid: list[list[str]]) -> int:
    """How many three-letter answers it asks for. Nine in ten of the answers we use too often
    are that short, and there are three times as many good ones of four."""
    lines = ["".join(r) for r in grid] + ["".join(c) for c in zip(*grid)]
    return sum(len(x) == 3 for line in lines for x in line.split("#"))


def pick_grid(size: int, blacks: tuple[int, int], rng: random.Random, of: int, max_words: int = 0, short: float = 0):
    """The least open of a few, with three-letter answers counted against it `short` times over."""
    grids = (make_nyt_grid(size, rng, rng.randint(*blacks)) for _ in range(of))
    if max_words:
        grids = (g for g in grids
                 if g and len(answers("".join("".join(r) for r in g), size)) <= max_words)
    return min((g for g in grids if g), key=lambda g: openness(g) + short * threes(g), default=None)


def turned(g: str, n: int, rng: random.Random) -> str:
    """The same layout, perhaps mirrored or on its side, so that it doesn't look it."""
    rows = [g[i * n:i * n + n] for i in range(n)]
    if rng.random() < 0.5:
        rows = [r[::-1] for r in rows]
    if rng.random() < 0.5:
        rows = ["".join(c) for c in zip(*rows)]
    return "".join(rows)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", type=int, choices=SPEC, default=11)
    ap.add_argument("--count", type=int, default=10)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--node-limit", type=int, default=3000)
    ap.add_argument("--sat-bonus", type=float, default=3.0,
                    help="how strongly fill prefers SAT words")
    ap.add_argument("--restarts", type=int, default=6)
    ap.add_argument("--grids", type=int, help="layouts to choose each grid from: 6, or 30 when it looks for few short answers")
    ap.add_argument("--footholds", action="store_true",
                    help="don't mind three-letter answers at 11x11: for Easy, as a beginner gets in by them")
    ap.add_argument("--like", nargs="*", default=[],
                    help="files of puzzles whose layouts to use, instead of new ones. Few layouts can be "
                    "filled at 15x15, so those that were once are worth a hundred others. Each is used once")
    ap.add_argument("--minutes", type=float, default=30)
    ap.add_argument("--avoid", nargs="*", default=[],
                    help="earlier jsonl files whose words should be used less")
    ap.add_argument("--phrase-cap", type=int, default=1,
                    help="how often one phrase may be used in this run")
    ap.add_argument("--max-words", type=int, default=0,
                    help="only grids with this few answers: more open, and harder to solve")
    ap.add_argument("--phrases", type=int, default=0,
                    help="at least this many phrase answers in each puzzle")
    ap.add_argument("--ban", help="file of answers not to use, nor their roots or clues")
    ap.add_argument("--known", help="file of SAT words to use only as plain fill, so the rest are new ones")
    ap.add_argument("--want", help="file of answers to build around: they headline, and count as the only "
                    "words worth having. Others are still used, as plain fill")
    ap.add_argument("--scene", help="build round words of this scene (data/scenes.txt): TRIAL, VOYAGE... "
                    "Without it, or --want, the puzzles are shared out among all the scenes")
    ap.add_argument("--arcane", action="store_true",
                    help="allow words from beyond the SAT: for Hard and Expert puzzles only")
    ap.add_argument("--bad", action="store_true",
                    help="allow one bad fill (fills.py): for Expert puzzles only")
    ap.add_argument("--untested", choices=("fine", "less", "never"), default="never",
                    help="words with no measured clue. One costs a puzzle as much as four vocabulary "
                    "words are worth in choose_set.py, as its clue has to be measured first")
    ap.add_argument("--skip", help="file of answers not to use, though their relatives are fine")
    ap.add_argument("--weak", type=int, help="cap on weak entries, overriding the default")
    ap.add_argument("--max-rank", type=int, default=0,
                    help="only words this common (frequency rank), for beginner puzzles")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    if a.scene or a.want:
        return run(a)
    # Every puzzle gets a story, which is best when its words were chosen for one.
    scenes = sorted(load_scenes())
    random.Random(a.seed).shuffle(scenes)
    scenes = scenes[:max(1, min(len(scenes), a.count // 3))]
    for i, scene in enumerate(scenes):
        share = {"scene": scene, "seed": a.seed * 100 + i, "minutes": a.minutes / len(scenes),
                 "count": a.count // len(scenes) + (i < a.count % len(scenes))}
        print(f"-- {scene}", flush=True)
        run(argparse.Namespace(**{**vars(a), **share}))


def run(a: argparse.Namespace) -> None:
    spec = dict(SPEC[a.size])
    # In trials it took a fifth off the overused answers and taught a word more. At 9x9 it changed nothing.
    few = 1 if a.size == 11 and not a.footholds else 0
    if a.weak is not None:
        spec["weak"] = a.weak
    rng = random.Random(a.seed)

    # Spread vocabulary across runs, headline words most of all.
    used: Counter[str] = Counter(fills.TIMES)
    for f in a.avoid:
        for line in Path(f).read_text().splitlines():
            x = json.loads(line)
            used.update(answers(x["g"], round(len(x["g"]) ** 0.5)) + x["f"] * 3)

    cur = load_curated()
    banned = {k for w in Path(a.ban).read_text().split() for k in alike(w, cur)} if a.ban else set()
    rank = frequency_rank() if a.max_rank else {}
    known, skip = (set(Path(f).read_text().split()) if f else set() for f in (a.known, a.skip))
    want = set(Path(a.want).read_text().split()) if a.want else set()
    scene = load_scenes()[a.scene] if a.scene else set()
    if not a.arcane:
        skip |= set(load_arcane())
    sat = sat_set()
    if a.untested != "fine":
        tested = {w for w, _ in cold.load(private.COLD if private.COLD.exists() else None)}
        # Endings of vocabulary have no clue yet at all: one is written if the grid is used.
        new = {w for w, r in cur.items() if w not in tested and "phrase" not in r and "draft" not in r}
        if a.untested == "never":
            skip |= new
        else:
            used.update({w: UNTESTED for w in new})
    kind: dict[str, int] = {}
    roots: dict[str, int] = {}
    # In a small grid endings only crowd out other words.
    can_teach = set(load_pairs()) | (set(FORMS) if a.size >= 11 else set())
    if a.size < 11:
        skip |= {w for w, r in cur.items() if "draft" in r}
    with tempfile.NamedTemporaryFile("w", suffix=".tsv", delete=False) as tf:
        for w, r in cur.items():
            if "phrase" in r and not a.phrases:
                continue
            if r["rating"] == "X" or (r["rating"] == "B" and not a.bad) or len(w) > a.size or alike(w, cur) & banned:
                continue
            if w in skip:
                continue
            if a.max_rank and rank.get(w, 1 << 30) > a.max_rank:
                continue
            # Taught often enough already, it is an everyday word, and as worn as the worn ones: any
            # less and it is still the easiest thing to fit.
            word = r.get("teaches") or FORMS.get(w, w)
            spent = word in sat and w not in want and met.spent(word)
            kind[w] = 3 if "phrase" in r else 2 if r["rating"] == "W" else 5 if r["rating"] == "B" else 7 if fills.worst([w], cur) else 6 if fills.worn([w], cur) else (
                6 if spent else 0 if (w in scene if scene else w in want if want else w in sat and w not in known) else 8 if w in can_teach or a.scene and w in sat else 1)
            tf.write(f"{w}\t{kind[w]}\t{roots.setdefault(_stem(r.get('teaches', w)), len(roots))}\t{max(used[w], met.times(word) if word in sat else 0)}\n")
    counts = [sum(k == i for k in kind.values()) for i in range(4)]
    print(f"pool: {counts[0]} SAT, {counts[1]} good, {counts[2]} weak, {counts[3]} phrases", flush=True)

    p = subprocess.Popen([solver(), tf.name, str(a.seed), str(a.sat_bonus), str(fills.MOST_WORN[a.size])], text=True,
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    layouts, missed = [], Counter()
    for f in a.like:
        for line in Path(f).read_text().splitlines():
            g = "".join("#" if ch == "#" else "." for ch in json.loads(line)["g"])
            if len(g) == a.size ** 2 and not {turned(g, a.size, random.Random(i)) for i in range(12)} & set(layouts):
                layouts.append(g)
    made = tries = 0
    t0 = time.time()
    with open(a.out, "a") as out:
        while made < a.count and time.time() - t0 < a.minutes * 60:
            if a.like:
                if not layouts:
                    break
                # Lean on those that came close, or were not tried yet.
                at = max(layouts, key=lambda g: rng.random() / (1 + missed[g] / 4))
                flat = turned(at, a.size, rng)
            else:
                grid = pick_grid(a.size, spec["blacks"], rng, a.grids or (30 if few else 6), a.max_words, few)
                if grid is None:
                    continue
                flat = "".join("".join(r) for r in grid)
            tries += 1
            def fill(bad: int) -> list[str]:
                p.stdin.write(f"{a.size} {flat} {spec['weak']} {a.node_limit} "
                              f"{spec['min_len']} {spec['theme'][0]} {spec['theme'][1]} {a.restarts} {a.phrases} {a.phrase_cap} 0 0 {bad}\n")
                p.stdin.flush()
                return p.stdout.readline().split()

            g, *theme = fill(0)
            if g == "-":
                if a.like:
                    missed[at] += 1
                continue
            if a.bad:
                # The same layout with a bad fill, if that is good for enough vocabulary.
                other, *its = fill(1)
                worth = lambda g: sum(w in sat for w in answers(g, a.size)) - fills.cost(answers(g, a.size), cur)  # noqa: E731
                if other != "-" and worth(other) >= worth(g):
                    g, theme = other, its
            ws = answers(g, a.size)
            if a.phrases and clash(ws, cur):
                continue
            made += 1
            if a.like:
                layouts.remove(at)
            out.write(json.dumps({
                "g": g, "f": theme, "sat": sum(w in sat and w not in known for w in ws),
                "weak": sum(kind[w] in (2, 5) for w in ws), "n": len(ws), **({"scene": a.scene} if a.scene else {}),
            }) + "\n")
            out.flush()
            if made % 20 == 0:
                print(f"{made} made, {tries} grids, {time.time() - t0:.0f}s", flush=True)
    print(f"DONE {made} made, {tries} grids, {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
