"""
Chooses the puzzles of a pack, or of a pool that packs are dealt from.

  python3 choose_set.py LEVEL grids/*.jsonl --out SET.jsonl [--mix 9:2,11:8,15:2] [--tries 500]

Of all the grids made, only those that keep what the level promises are looked at. It draws a
set at random many times over and keeps the one with the lowest score:

    +100   a puzzle it couldn't find
    +2.2   an answer whose clues were never measured
    +0.3   an ending of vocabulary that still needs a clue
    +1.5   an obscure answer that isn't vocabulary
    +1     a longer word that comes twice
    +0.4   a weak answer, or a worn one that is in too many puzzles already
    +1     a bad answer, which only Expert may have (fills.py)
    -0.5   a word it teaches
    -0.25  an answer that vocabulary can clue, up to as many as a puzzle may have (tools.MOST_PAIRS)
    -0.3   a word it has from one scene, the one it has most of: its story will use them
    -1.2   a word from data/next_words.txt, which we meant to teach

No word is taught twice in a set, no phrase or arcane word comes twice, and nothing is chosen
that is already in the app or in a pool.
"""
from __future__ import annotations

import argparse
import json
import random
from collections import Counter
from pathlib import Path

import met
from tools import *  # noqa: F403
from tools import ARCANE, BANK, CURATED, LEVELS, MOST_PAIRS, PAIRS, SAT
from curate import load_scenes
from make_puzzles import clash, family

TAUGHT = 0.5
SCENES = load_scenes()


def planned() -> set[str]:
    out = set()
    for line in (HERE / "data/next_words.txt").read_text().splitlines():
        if line and line[0] != "#":
            f = line.split(" | ")
            # A word too long for a grid is there with the phrase that teaches it.
            out.add((f[1] if len(f) > 1 else f[0]).replace(" ", ""))
    return out


def look(g: str, plan: set[str]) -> dict | None:
    """What there is to know of a grid, or nothing if it can't be used."""
    n = round(len(g) ** 0.5)
    ws = answers(g, n)
    if any(w not in CURATED for w in ws) or family(ws) or clash(ws, CURATED):
        return None
    taught = {CURATED[w].get("teaches") or base(w) for w in ws} & SAT
    p = {"g": g, "f": [w for w in ws if w in SAT][:1]}
    drafts = [w for w in ws if "draft" in CURATED[w]]
    if any(e not in [f"{w} has no written clue" for w in drafts] for e in validate(p, CURATED)):
        return None
    score = (2.2 * sum(w not in BANK for w in ws if "phrase" not in CURATED[w] and w not in drafts) + 0.3 * len(drafts)
             + 1.5 * sum(LEVELS.get(w, 1) >= 4 and base(w) not in SAT and w not in ARCANE for w in ws)
             + TAUGHT * fills.cost(ws, CURATED) - TAUGHT * sum(met.worth(t) for t in taught) - 1.2 * len(plan & set(ws))
             - 0.3 * min(8, max(len(taught & s) for s in SCENES.values()))
             - TAUGHT / 2 * min(MOST_PAIRS[n], sum(any(t not in taught and not met.spent(t) for t in PAIRS.get(w, ())) for w in ws)))
    return {"p": p, "n": n, "ws": ws, "taught": taught, "score": score,
            "once": {w for w in ws if "phrase" in CURATED[w] or w in ARCANE}}


def choose(level: int, found: list[dict], mix: dict[int, int], tries: int = 500, seed: int = 1) -> tuple[float, list[dict]]:
    best = None
    for t in range(tries):
        rng = random.Random(seed * 100_000 + t)
        taught, once, long, picked, score = set(), set(), Counter(), [], 0.0
        for n in rng.sample(sorted(mix), len(mix)):
            some = sorted((x for x in found if x["n"] == n), key=lambda x: x["score"] + rng.random() * 7)
            here = []
            for x in some:
                if len(here) == mix[n]:
                    break
                again = sum(long[w] > 0 for w in x["ws"] if len(w) > 4)
                if x["taught"] & taught or x["once"] & once or again > 1:
                    continue
                here.append(x)
                taught |= x["taught"]
                once |= x["once"]
                long.update(x["ws"])
                score += again + x["score"]
            score += 100 * (mix[n] - len(here))
            picked += here
        if best is None or score < best[0]:
            best = score, picked
    return best


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("level", choices=private.LEVELS)
    ap.add_argument("files", nargs="+")
    ap.add_argument("--mix", default="9:2,11:8,15:2")
    ap.add_argument("--tries", type=int, default=500)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    level = private.LEVELS.index(a.level) + 1
    mix = {int(n): int(k) for n, k in (x.split(":") for x in a.mix.split(","))}
    from check_all import free, sold
    used = {p["g"] for _, p, _ in free() + sold()}
    plan, seen, found, why = planned(), set(), [], Counter()
    for f in a.files:
        for line in Path(f).read_text().splitlines():
            g = json.loads(line)["g"]
            if g in seen or g in used or round(len(g) ** 0.5) not in mix:
                continue
            seen.add(g)
            x = look(g, plan)
            if not x or out_of_place(x["p"], level):
                why["not for this level, or breaks a rule"] += 1
            elif wrong := fills.problems(x["ws"], x["n"], level, CURATED, new=True):
                why[wrong[0].split(":")[0]] += 1
            else:
                found.append(x)
    print(f"{len(seen)} grids, {len(found)} to choose from {dict(Counter(x['n'] for x in found))}; not used: {dict(why)}")
    score, picked = choose(level, found, mix, a.tries, a.seed)
    if drafts := sorted({w for x in picked for w in x["ws"] if "draft" in CURATED[w]}):
        print("clues to write, in data/curated:", " ".join(f"{w} ({FORMS[w]})" for w in drafts))
    for x in sorted(picked, key=lambda x: x["n"]):
        fair, bad = fills.weak(x["ws"], CURATED)
        print(f"{x['n']}x{x['n']} {x['score']:+.1f}  teaches {len(x['taught'])}, weak: {' '.join(fair + bad) or '-'}, worn: {' '.join(fills.worn(x['ws'], CURATED)) or '-'}")
    print(f"score {score:.1f}, {len(picked)} of {sum(mix.values())} puzzles, {len(set().union(*(x['taught'] for x in picked)))} words")
    Path(a.out).write_text("".join(json.dumps(x["p"]) + "\n" for x in sorted(picked, key=lambda x: x["n"])))


if __name__ == "__main__":
    main()
