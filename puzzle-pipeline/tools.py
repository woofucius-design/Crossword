"""What the tools that make packs share: puzzles as lists of clues, and how hard they play."""
from __future__ import annotations

import re

import cold
import fills
import private
from curate import expert_problems, load_forms, load_inflected, load_pairs
from evenness import slots, spread_of
from make_puzzles import answers
from publish_puzzles import (
    ARCANE, CLUES, CURATED, HERE, LEVELS, MEASURED, PLAIN, SAT, out_of_place, proves_nothing, rating, shown, side, told, uncounted, unfit, validate)

# Clues only packs use were measured too. The same dict, so everyone who has it sees them.
if private.COLD.exists():
    cold.COLD = private.COLD
    MEASURED.update(cold.load())

FORMS = load_forms()[0]
PAIRS = load_pairs()
INFLECTED = load_inflected()
# How many answers of one puzzle may be clued by vocabulary, by its size. More would read like a quiz.
MOST_PAIRS = {5: 0, 7: 1, 9: 2, 11: 4, 13: 5, 15: 7}
NAMES = {l for l in (HERE / "data/names.txt").read_text().split("\n") if l and l[0] != "#"}
# Seconds a square to aim for, how many get at least one of any two answers that cross, and how
# many get a clue at the least.
PACE = {1: 4.35, 2: 5.65, 3: 7.7, 4: 10.0}
# A tester was stuck in two places of a Medium, and they were its only three crossings where neither
# clue was one that 4 in 10 get: "Chunk" across "Hit hard" and "Fit". Its vocabulary should be what is hard.
CROSS = {1: 0.6, 2: 0.4, 3: 0.13, 4: 0.1}
FLOOR = {1: 0.25, 2: 0.3, 3: 0.12, 4: 0.1}
# Vocabulary a puzzle should teach, by its size.
VOCAB = {5: 3, 7: 4, 9: 5, 11: 7, 13: 9, 15: 11}

# Every clue that was measured, by answer: {ANSWER: {clue: how many get it cold}}
BANK: dict[str, dict[str, float]] = {}
for (_w, _c), (_p, _) in MEASURED.items():
    if not unfit(_c) and not proves_nothing(_w, _c):
        BANK.setdefault(_w, {})[_c] = _p


def base(w: str) -> str:
    """The word a form of it counts as."""
    return FORMS.get(w, w)


def lone(clue: str) -> str:
    """The word that is the whole clue, if one is."""
    return base(re.sub(r"[^A-Z]", "", clue.upper())) if len(clue.split()) == 1 else ""


def odds(w: str, clue: str | None) -> float:
    return MEASURED.get((w, clue), (0.5,))[0] if clue else 0.25


def kind_of(w: str, clue: str) -> int | None:
    """Plain, playful or tricky, as the lists have it, or none of those."""
    return next((k for k, c in ((0, CURATED[w]["clue"]), (1, CLUES[1].get(w)), (2, CLUES[2].get(w))) if c == clue), None)


def by_vocab(answer: str, vocab: str) -> str:
    """The clue it is when vocabulary clues an answer, in the form the answer needs."""
    return INFLECTED.get((answer, vocab)) or vocab.capitalize()


def with_clues(p: dict, clues: dict[str, str]) -> dict:
    k, own = {}, {w: INFLECTED[w, t] for w, t in p.get("v", {}).items() if (w, t) in INFLECTED}
    for w, c in clues.items():
        kind = kind_of(w, c)
        if kind is None:
            own[w] = c
        elif kind:
            k[w] = kind
    return {"g": p["g"], "f": p["f"], "k": k, **({"o": own} if own else {}), **({"v": p["v"]} if p.get("v") else {})}


def pace(p: dict) -> float:
    """Seconds a square, by the model and the measured clues together."""
    own = {w: 0 if odds(w, c) >= 0.75 else 2 for w, c in p.get("o", {}).items()}
    parts = spread_of(p["g"], LEVELS, p.get("k", {}) | own)
    return cold.pace(cold.score(shown(p), MEASURED)[0], parts[len(parts) // 2])


def crossings(grid: str) -> list[tuple[str, str]]:
    at: dict[int, list[str]] = {}
    for w, cells in slots(grid):
        for x in cells:
            at.setdefault(x, []).append(w)
    return sorted({tuple(sorted(v)) for v in at.values() if len(v) == 2})


def corner(p: dict) -> float:
    """What the slowest corner costs: the mean over the answers mostly inside a box of four or
    five squares there, 1 for one that half the people get."""
    n, sh, worst = side(p), shown(p), 0.0
    all_slots = slots(p["g"])
    for h in (4, 5):
        for w in (4, 5):
            for r0 in (0, n - h):
                for c0 in (0, n - w):
                    box = {r * n + c for r in range(r0, r0 + h) for c in range(c0, c0 + w)}
                    inside = [a for a, cells in all_slots if len(cells) > 2 and len(box & set(cells)) >= max(3, len(cells) * 0.6)]
                    if len(inside) >= 5:
                        worst = max(worst, sum(cold.cost(odds(a, sh[a])) if sh[a] else 2.0 for a in inside) / len(inside))
    return worst


SLOW = {1: 1.2, 2: 1.2, 3: 1.95, 4: 1.95}


def vocab(p: dict) -> int:
    return sum(w in SAT for w in answers(p["g"], side(p))) + len(p.get("v", {}))


def fill_problems(p: dict, level: int) -> list[str]:
    ws, sh = answers(p["g"], side(p)), shown(p)
    bad = set(fills.weak(ws, CURATED)[1])
    crossed = {w: min(odds(o, sh[o]) for a in crossings(p["g"]) if w in a for o in a if o != w) for w in bad}
    return fills.problems(ws, side(p), level, CURATED, crossed)


def problems(p: dict, level: int) -> list[str]:
    """Everything wrong with a puzzle that has to be of this level."""
    sh, r = shown(p), rating(p)
    return ([f"rates {'EMHX'[r - 1]}"] if r != level else []) + out_of_place(p, level) + validate(p, CURATED) + told(p, CURATED) \
        + [f"{a}/{b}: few get either" for a, b in crossings(p["g"]) if max(odds(a, sh[a]), odds(b, sh[b])) < CROSS[level]] \
        + [f"{t} clues {w}, and isn't collected" for w, t in uncounted(p).items()] \
        + [f"names cross: {a}/{b}" for a, b in crossings(p["g"]) if a in NAMES and b in NAMES] + fill_problems(p, level)
