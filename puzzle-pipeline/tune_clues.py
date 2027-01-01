"""
Gives a puzzle the clues that make it play as its level should. The words never change.

  python3 tune_clues.py LEVEL FILE.jsonl --out OUT.jsonl [--seconds 14]

It swaps one measured clue at a time and keeps what helps: the right pace (tools.PACE), no
crossing where few get either answer (CROSS), no corner much slower than the rest, no clue
used twice, and only easy answers across a bad fill (fills.py).
"""
from __future__ import annotations

import argparse
import json
import random
import re
import time
from collections import Counter

from tools import *  # noqa: F403
import met as vocabulary
from tools import BANK, CLUES, CROSS, CURATED, HERE, FLOOR, LEVELS, MEASURED, MOST_PAIRS, PACE, PAIRS, PLAIN, SAT, SLOW, by_vocab  # for the reader


VAGUE = {tuple(x.strip() for x in l.split("|")) for l in (HERE / "data/vague.txt").read_text().splitlines() if "|" in l and l[0] != "#"}


def options(p: dict, level: int) -> dict[str, list[str]]:
    """The clues each answer may have here."""
    ws = [w for w in answers(p["g"], side(p)) if "phrase" not in CURATED[w] and w not in p.get("v", {})]
    inside = set(answers(p["g"], side(p))) - PLAIN
    out = {}
    for w in ws:
        clues = {CURATED[w]["clue"], CLUES[1].get(w), *BANK.get(w, {})} | ({CLUES[2].get(w)} if level > 2 else set())
        good = [c for c in clues - {None} if c in BANK.get(w, {})
                and not (level < 3 and (w, c) in VAGUE)
                and not {t.upper() for t in re.findall(r"[A-Za-z]+", c)} & (inside - {w})
                # A clue that is itself vocabulary has to earn it.
                and (base(w) in SAT or lone(c) not in SAT)
                and (kind_of(w, c) is not None or not expert_problems(w, c, ""))]
        out[w] = [c for c in good if BANK[w][c] >= FLOOR[level]] or sorted(good, key=lambda c: -BANK[w][c])[:1] or [CURATED[w]["clue"]]
    return out


def with_pairs(p: dict, level: int, avoid: set[str] = frozenset(), most: int | None = None) -> dict:
    """Has vocabulary clue a few everyday answers: "Nimble" for AGILE. Words no puzzle has yet
    come first. `avoid` is what the other puzzles of the set teach."""
    from check_all import free, sold
    from curate import load_related
    met = Counter(t for _, q, _ in free() + sold() for w in answers(q["g"], side(q)) for t in [CURATED[w].get("teaches") or base(w)]) \
        + Counter(t for _, q, _ in free() + sold() for t in q.get("v", {}).values())
    kin = {t: set(g) for g in load_related() for t in g}
    ws = answers(p["g"], side(p))
    here = {CURATED[w].get("teaches") or base(w) for w in ws} | set(p.get("v", {}).values())
    cross: dict[str, list[str]] = {}
    for a, b in crossings(p["g"]):
        cross.setdefault(a, []).append(b)
        cross.setdefault(b, []).append(a)
    can = []
    for w in ws:
        for t in PAIRS.get(w, ()):
            x = odds(w, by_vocab(w, t))
            if (t in here | avoid or (kin.get(t, {t}) & here) or t in ws or (w, by_vocab(w, t)) not in MEASURED or x < FLOOR[level]
                    or vocabulary.spent(t) or LEVELS.get(t, 2) > (3 if level == 1 else 5) or fills.worn([w], CURATED) and x < 0.5):
                continue
            # Whoever doesn't know the word has only the crossings.
            if x < 0.6 and any(max(BANK.get(o, {"": 0}).values()) < 0.6 for o in cross.get(w, ()) if "phrase" not in CURATED[o]):
                continue
            can.append((met[t], -LEVELS.get(t, 2), abs(x - 0.5), w, t))
    v = dict(p.get("v", {}))
    for *_, w, t in sorted(can):
        if len(v) >= (MOST_PAIRS[side(p)] if most is None else most):
            break
        # Nor may two of them cross.
        if w in v or t in v.values() or kin.get(t, {t}) & set(v.values()) or set(cross.get(w, ())) & set(v):
            continue
        q = {**p, "v": {**v, w: t}}
        if not out_of_place({"g": p["g"], "f": p["f"], "v": q["v"]}, level):
            v[w] = t
    return with_clues({**p, "v": v}, {w: c for w, c in shown(p).items() if c and w not in v}) if v else p


def tune(p: dict, level: int, seconds: float = 14, seed: int = 1, aim: float | None = None, rounds: int = 4000) -> tuple[dict, float]:
    opt, aim, rng = options(p, level), aim or PACE[level], random.Random(seed)
    ws = answers(p["g"], side(p))
    pairs = crossings(p["g"])
    bad = set(fills.weak(ws, CURATED)[1])
    now = shown(p)
    clues = {w: now[w] if now.get(w) in opt[w] else rng.choice(opt[w]) for w in opt}

    def least(a: str, b: str) -> float:
        # The one across a bad fill has to be easy by itself.
        return fills.SURE if (a in bad) != (b in bad) else CROSS[level]

    def unsure(clues: dict[str, str]) -> list[tuple[str, str]]:
        s = {w: odds(w, c) for w, c in clues.items()}
        return [(a, b) for a, b in pairs if max(s.get(a, 0.25) * (a not in bad), s.get(b, 0.25) * (b not in bad)) < least(a, b)]

    def cost(clues: dict[str, str]) -> float:
        q = with_clues(p, clues)
        return (3 * abs(pace(q) - aim) + 2.5 * len(unsure(clues)) + 5 * (len(clues) - len({c.lower() for c in clues.values()}))
                + 6 * (rating(q) != level) + 4 * max(0.0, corner(q) - SLOW[level]))

    best, end = cost(clues), time.time() + seconds
    open_ = [w for w in opt if len(opt[w]) > 1]
    for _ in range(rounds):
        if best < 0.12 or time.time() > end or not open_:
            break
        w, c = None, None
        # A crossing few get is mended where it is.
        if (stuck := unsure(clues)) and rng.random() < 0.5:
            if not (either := [x for x in rng.choice(stuck) if x in open_]):
                continue
            w = rng.choice(either)
            c = max(opt[w], key=lambda c: odds(w, c)) if rng.random() < 0.6 else rng.choice(opt[w])
        else:
            w = rng.choice(open_)
            c = rng.choice(opt[w])
        if c == clues[w]:
            continue
        other = {**clues, w: c}
        if (t := cost(other)) <= best:
            clues, best = other, t
    return with_clues(p, clues), best


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("level", choices=private.LEVELS)
    ap.add_argument("file")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seconds", type=float, default=14)
    a = ap.parse_args()
    level = private.LEVELS.index(a.level) + 1
    taught: set[str] = set()
    with open(a.out, "w") as out:
        for i, line in enumerate(open(a.file), 1):
            p, tries = with_pairs(json.loads(line), level, taught), []
            taught |= {CURATED[w].get("teaches") or base(w) for w in answers(p["g"], side(p))} | set(p.get("v", {}).values())
            for seed in (1, 2, 3):
                q, left = tune(p, level, a.seconds, seed)
                tries.append((len(problems(q, level)), left, seed, q))
                if tries[-1][0] == 0 and left < 1:
                    break
            _, left, _, q = min(tries, key=lambda t: t[:3])
            if level < 3:
                from casual import open_up  # which reads this file
                q = open_up(q, level)
            print(f"{i}: {side(q)}x{side(q)}, {pace(q):.1f} s a square, slowest corner {corner(q):.2f}", "; ".join(problems(q, level)) or "sound", flush=True)
            out.write(json.dumps(q) + "\n")


if __name__ == "__main__":
    main()
