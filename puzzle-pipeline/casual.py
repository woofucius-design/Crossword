"""
How a casual player gets on with a puzzle: someone who does few crosswords, and to whom much
of the vocabulary is new. The other measures time a strong solver, who is slowed by a word
they don't know but never stopped. This one plays each puzzle many times and says how much
is left when nothing more comes.

  python3 casual.py            the Easy puzzles, hardest first
"""
from __future__ import annotations

import math
import random
import time
from pathlib import Path

from tools import LEVELS, SAT, base, crossings, odds, problems, shown, side, slots, with_clues
from tune_clues import options

# How much less often than a strong solver they get a plain answer cold, and a taught word by
# its level, as log-odds; and what the letters are worth: a word one has never met takes nearly all.
PLAIN_COSTS = 0.4
TAUGHT_COSTS = {1: 0.8, 2: 1.2, 3: 2.0, 4: 3.0, 5: 3.5}
LETTERS_PLAIN = 6.5
LETTERS_TAUGHT = 4.5


def _logit(p: float) -> float:
    p = min(0.98, max(0.02, p))
    return math.log(p / (1 - p))


def play(p: dict, times: int = 300, seed: int = 1) -> tuple[float, float, dict[str, float]]:
    """How often they finish, the share of squares left when they can't go on, and how often
    each answer is left."""
    rng, sh = random.Random(seed), shown(p)
    ws = []
    for w, cells in slots(p["g"]):
        taught = base(w) in SAT and len(w) > 3
        # A clue that is itself vocabulary is one more word they may not know, though the answer is plain.
        hard = base(w) if taught else p.get("v", {}).get(w)
        cost = TAUGHT_COSTS[LEVELS.get(hard, 2)] if hard else PLAIN_COSTS
        ws.append((w, cells, _logit(odds(w, sh[w])) - cost, LETTERS_TAUGHT if taught else LETTERS_PLAIN))
    squares = {x for _, cells, _, _ in ws for x in cells}
    done, left, stuck = 0, 0.0, dict.fromkeys((w for w, *_ in ws), 0)
    for _ in range(times):
        # One draw for each word: whether it is known doesn't change by looking again.
        need = {w: _logit(rng.random()) for w, *_ in ws}
        have: set[int] = set()
        todo = list(ws)
        moved = True
        while moved and todo:
            moved, rest = False, []
            for w, cells, start, worth in todo:
                f = sum(x in have for x in cells) / len(cells)
                if f == 1 or start + worth * f * f >= need[w]:
                    have.update(cells)
                    moved = True
                else:
                    rest.append((w, cells, start, worth))
            todo = rest
        done += have == squares
        left += 1 - len(have) / len(squares)
        for w, cells, *_ in todo:
            stuck[w] += 1
    return done / times, left / times, {w: n / times for w, n in stuck.items()}


# An Easy puzzle should let this many of them finish without help.
ENOUGH = 0.9


def ease(p: dict, level: int = 1, enough: float = 0.95, seconds: float = 40) -> tuple[dict, float]:
    """Easier clues where they get stuck, and there only: for an answer often left, or one that
    crosses it. A clue that is vocabulary goes before the vocabulary in the grid does."""
    end, now = time.time() + seconds, p
    had = set(problems(p, level))
    best, _, stuck = play(now, 400)
    tried: set[tuple[str, str]] = set()
    while best < enough and time.time() < end:
        cross: dict[str, set[str]] = {}
        for a, b in crossings(now["g"]):
            cross.setdefault(a, set()).add(b)
            cross.setdefault(b, set()).add(a)
        near: dict[str, float] = {}
        for w, x in stuck.items():
            for o in {w} | cross.get(w, set()):
                near[o] = near.get(o, 0) + x * (2 if o == w else 1)
        sh, opt = shown(now), options({**now, "v": {}}, level)
        moves = []
        for w in sorted(near, key=lambda w: -near[w])[:14]:
            for c in sorted(opt.get(w, []), key=lambda c: -odds(w, c))[:3]:
                if c != sh[w] and (w, c) not in tried and (odds(w, c) > odds(w, sh[w]) or w in now.get("v", {})):
                    moves.append((w, c))
        step = None
        for w, c in moves[:18]:
            v = {a: t for a, t in now.get("v", {}).items() if a != w}
            q = with_clues({**{k: x for k, x in now.items() if k != "v"}, **({"v": v} if v else {})},
                           {**{a: b for a, b in sh.items() if b and a not in v}, w: c})
            # What clues an answer by vocabulary keeps its ending: "Staggered" for REELED.
            kept = {a: c for a, c in now.get("o", {}).items() if a in v}
            q = {**now, "k": q["k"], "o": {**q.get("o", {}), **kept}, "v": v}
            q = {k: x for k, x in q.items() if x or k in ("g", "f", "k")}
            fin, _, st = play(q, 400)
            if fin <= best + 0.004:
                tried.add((w, c))
            elif (step is None or fin > step[0]) and not set(problems(q, level)) - had:
                step = (fin, q, st)
        if step is None:
            break
        best, now, stuck = step
    return now, play(now, 2000, 7)[0]


# A clue a person gets at a glance, with no letters in yet. By 1,700 first looks in real solves, one
# measured at .9 goes in straight away 57 times in 100; one at .8 to .89, which sounds easy, only 32.
GLANCE = 0.9
# An Easy or Medium puzzle has at least this share of such clues. Vocabulary is a quarter of the answers
# and seldom is. Medium ones that felt right had about three in ten; one with 18% felt hard.
WAYS_IN = {1: 0.45, 2: 0.3}


_TRICKY = Path(__file__).parent / "data/not_plain.txt"
TRICKY = {tuple(line.split("\t")) for line in _TRICKY.read_text().splitlines() if line and line[0] != "#"}


def glances(p: dict) -> float:
    """The share of answers a person gets at a glance."""
    sh, ws = shown(p), [w for w, _ in slots(p["g"])]
    return sum(odds(w, sh[w]) >= GLANCE for w in ws) / len(ws)


def open_up(p: dict, level: int = 1) -> dict:
    """The plainest clue we have for each answer that isn't got at a glance. An Easy puzzle isn't tuned
    to a pace: that makes clues harder to reach it. A Medium one is, and then has its hardest clues
    made plain until there are enough ways in."""
    had, now = set(problems(p, level)), p
    quip = lambda c: c.endswith("?")  # noqa: E731
    first = shown(p)
    for w, cs in sorted(options({**p, "v": {}}, level).items(), key=lambda x: odds(x[0], first[x[0]])):
        if level > 1 and glances(now) >= WAYS_IN[level]:
            break
        sh = shown(now)
        if w in now.get("v", {}) or not sh[w] or odds(w, sh[w]) >= GLANCE:
            continue
        # Enough is enough: of those got at a glance, a whole clue before a blank to fill.
        for c in sorted((c for c in cs if not quip(c) and (w, c) not in TRICKY),
                        key=lambda c: (-min(odds(w, c), GLANCE), "___" in c, -odds(w, c))):
            if odds(w, c) < odds(w, sh[w]) + 0.03 and not (quip(sh[w]) and odds(w, c) >= odds(w, sh[w])):
                break
            v = now.get("v", {})
            q = with_clues(now, {**{a: b for a, b in sh.items() if b and a not in v}, w: c})
            kept = {a: c for a, c in now.get("o", {}).items() if a in v}
            q = {**now, "k": q["k"], "o": {**q.get("o", {}), **kept}}
            q = {k: x for k, x in q.items() if x or k in ("g", "f", "k")}
            if not set(problems(q, level)) - had and c not in sh.values():
                now = q
                break
    return now


if __name__ == "__main__":
    from check_all import free, sold
    from tools import rating
    rows = [(play(p)[:2], n, side(p)) for n, p, _ in free() + sold() if rating(p) == 1]
    for (fin, left), n, s in sorted(rows):
        print(f"{n:14} {s}x{s}  finishes {fin:4.0%}  left {left:4.0%}")
