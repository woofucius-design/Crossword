"""
Builds puzzles around words chosen beforehand (data/next_words.txt).

  python3 plan_puzzles.py --words FILE --layouts FILE.json --plan 4 --seed 1 --out FILE.jsonl

make_puzzles.py takes whatever fits a grid easily, so words like UBIQUITOUS never came
up. This has fill.cpp give several slots to the chosen words before anything else, in
layouts that have room for them (see layouts.py). Each output line is {"g": grid, "f":
the chosen words in it}.
"""
import argparse
import json
import random
import subprocess
import tempfile
import time
from collections import Counter
from pathlib import Path

import fills
import met
from curate import load_arcane, load_curated, load_pairs, sat_set
from make_puzzles import alike, answers, clash, family, solver, turned, FORMS
from morphology import _stem
# Where phrases are allowed at all, those this short may fill any slot. They teach
# their word, so they are wanted there as much as it is.
SHORT_PHRASE = 6


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--words", required=True)
    ap.add_argument("--layouts", required=True)
    ap.add_argument("--plan", type=int, default=4, help="slots that must hold a chosen word")
    ap.add_argument("--phrases", type=int, default=0, help="how many of those must hold a phrase")
    ap.add_argument("--arcane", type=int, default=0, help="how many of those must be from beyond the SAT, and no more")
    ap.add_argument("--cap", type=int, default=2, help="how often a chosen word may come up in a run")
    ap.add_argument("--weak", type=int, default=0)
    ap.add_argument("--nodes", type=int, default=1500)
    ap.add_argument("--min-len", type=int, default=6)
    ap.add_argument("--minutes", type=float, default=5)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--bad", action="store_true", help="allow one bad fill (fills.py): for Expert only")
    ap.add_argument("--ban", help="file of answers not to use, nor their roots or clues")
    ap.add_argument("--skip", help="file of answers not to use")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    assert not (a.arcane and a.phrases), "one or the other"
    rng, cur, sat = random.Random(a.seed), load_curated(), sat_set()
    layouts = json.loads(Path(a.layouts).read_text())
    size = round(len(layouts[0]) ** 0.5)
    want = {w for w in Path(a.words).read_text().split() if a.phrases or "phrase" not in cur[w]}
    # fill.cpp has one kind of word that a set number of slots must take and no other may.
    must = set(load_arcane()) if a.arcane else set()
    want |= must
    skip = set(load_arcane()) - must | (set(Path(a.skip).read_text().split()) if a.skip else set())
    banned = {k for w in Path(a.ban).read_text().split() for k in alike(w, cur)} if a.ban else set()
    roots: dict[str, int] = {}
    can_teach = set(load_pairs()) | (set(FORMS) if size >= 11 else set())
    if size < 11:
        skip |= {w for w, r in cur.items() if "draft" in r}
    with tempfile.NamedTemporaryFile("w", suffix=".tsv", delete=False) as tf:
        for w, r in cur.items():
            if len(w) > size or r["rating"] == "X" or (r["rating"] == "B" and not a.bad) or w in skip or ("phrase" in r and w not in want and not (a.phrases and len(w) <= SHORT_PHRASE)) \
                    or (banned and alike(w, cur) & banned):
                continue
            kind = 9 if "phrase" in r and len(w) <= SHORT_PHRASE else 3 if "phrase" in r or w in must else 4 if w in want else 2 if r["rating"] == "W" else 5 if r["rating"] == "B" else 7 if fills.worst([w], cur) else 6 if fills.worn([w], cur) else 1 if w in sat and met.spent(w) else 0 if w in sat else 8 if w in can_teach else 1
            tf.write(f"{w}\t{kind}\t{roots.setdefault(_stem(r.get('teaches', w)), len(roots))}\t{max(fills.TIMES.get(w, 0), met.times(r.get('teaches') or FORMS.get(w, w)))}\n")
    p = subprocess.Popen([solver(), tf.name, str(a.seed), "1.5", str(fills.MOST_WORN[size])], text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    used: Counter[str] = Counter()
    hits: Counter = Counter()
    misses: Counter = Counter()
    made = jobs = 0
    t0 = time.time()
    with open(a.out, "a") as out:
        while time.time() - t0 < a.minutes * 60:
            jobs += 1
            # Layouts differ a lot in how readily they fill, so lean on those that have.
            at = max(range(len(layouts)), key=lambda i: rng.betavariate(1 + hits[i], 1 + misses[i] / 3))
            p.stdin.write(f"{size} {turned(layouts[at], size, rng)} {a.weak} {a.nodes} {a.min_len} 0 0 2 {a.phrases or a.arcane} {a.cap} {a.plan} 6\n")
            p.stdin.flush()
            g = p.stdout.readline().split()[0]
            if g == "-":
                misses[at] += 1
                continue
            hits[at] += 1
            ws = answers(g, size)
            f = [w for w in ws if w in want]
            if len(set(ws)) < len(ws) or clash(ws, cur) or family(ws):
                continue
            used.update(f)
            made += 1
            out.write(json.dumps({"g": g, "f": f}) + "\n")
            out.flush()
    print(f"DONE {made} made, {jobs} layouts, {len(used)} of {len(want)} words, {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
