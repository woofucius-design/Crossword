"""
How weak an answer may be, and what it costs.

data/fills.txt sorts the answers rated W in data/curated:
  fair     nobody's favorite, but most solvers have met it: ETC, ENG, SRI. Anything not listed.
  bad      true, and only the crossings give it: IST, LEHR, SPINAE. Rated B once loaded.
  banned   never: brands, pop culture, slurs, or not a real word. Rated X once loaded.
  names    never either: people and places that aren't taught in school. The ones that are, and
           nothing else that is only a name, are in data/names.txt.

A bad one may be in an Expert puzzle, where people put up with an odd corner, if it pays for
itself. It costs as much as BAD vocabulary words are worth, so it gets in only when the rest of
the puzzle is better for it, once at most, and with crossings that most people get.

A good answer can wear out: ATE was in 30 of 212 puzzles. One that is in more than WORN_AT of
them costs what a weak one does, whatever it is otherwise, until enough puzzles are made without
it. It has a cap of its own, since a small grid can't do without short everyday words.
data/used.tsv has the counts; `check_all.py --used` brings them up to date.
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).parent
FILE = HERE / "data/fills.txt"
USED = HERE / "data/used.tsv"
# Grids made before these rules, by the first letters of their hash. They stay as they are until
# they are done again, and check_all.py lists them.
OLDER = HERE / "data/older_grids.txt"

# In vocabulary words: what one more of those is worth is what these are measured against.
FAIR, BAD = 0.8, 2.0
# Of either kind, by the size of the grid.
MOST = {5: 0, 7: 0, 9: 0, 11: 2, 13: 4, 15: 6}
MOST_BAD = 1
WORN_AT = 0.04
# One in more than this many counts twice.
WORST_AT = 0.07
MOST_WORN = {5: 2, 7: 3, 9: 3, 11: 4, 13: 6, 15: 8}
# How many in a hundred get an answer that crosses a bad one, with no letters in.
SURE = 0.6


def load_fills() -> tuple[set[str], set[str]]:
    """The bad ones, and those never to be used."""
    out: dict[str, set[str]] = {"BAD": set(), "BANNED": set(), "NAMES": set()}
    now = None
    for line in FILE.read_text().splitlines() if FILE.exists() else ():
        if line in out:
            now = out[line]
        elif line and line[0] != "#" and now is not None:
            now.update(line.split())
    return out["BAD"], out["BANNED"] | out["NAMES"]


def weak(words, cur: dict) -> tuple[list[str], list[str]]:
    """The fair ones among these answers, and the bad ones."""
    rated = [(w, cur[w]["rating"]) for w in words if w in cur and "definition" not in cur[w]]
    return [w for w, r in rated if r == "W"], [w for w, r in rated if r == "B"]


def load_used() -> tuple[int, dict[str, int]]:
    """How many puzzles there are, and how many of them each answer is in."""
    rows = USED.read_text().splitlines() if USED.exists() else []
    total = int(rows[0].split()[1]) if rows else 0
    return total, {w: int(n) for w, n in (r.split("\t") for r in rows[1:] if r)}


TOTAL, TIMES = load_used()


def worn(words, cur: dict) -> list[str]:
    """The good ones that are in too many puzzles. Vocabulary is there to be met again."""
    return [w for w in words if w in cur and cur[w]["rating"] == "G" and "definition" not in cur[w]
            and TIMES.get(w, 0) > WORN_AT * TOTAL > 0]


def worst(words, cur: dict) -> list[str]:
    return [w for w in worn(words, cur) if TIMES[w] > WORST_AT * TOTAL]


def tired(words, cur: dict) -> set[str]:
    """Those a regular is sick of seeing. A daily with a few more than new puzzles may have is
    fine, if they were not in one of the last days: see spread() in publish_puzzles.py."""
    fair, bad = weak(words, cur)
    return {*fair, *bad, *worn(words, cur)}


def cost(words, cur: dict) -> float:
    """What the weak and the worn take away, in vocabulary words."""
    fair, bad = weak(words, cur)
    return FAIR * (len(fair) + len(worn(words, cur)) + len(worst(words, cur))) + BAD * len(bad)


def problems(words, size: int, level: int, cur: dict, crossed: dict[str, float] | None = None, new: bool = False) -> list[str]:
    """How a puzzle breaks the rules. `crossed` has, for each bad answer, how many get the
    hardest of those that cross it. The cap on worn words is only for a puzzle that is `new`: it
    is by being in the old ones that they wore out."""
    fair, bad = weak(words, cur)
    out = []
    if len(fair) + len(bad) > MOST[size]:
        out.append(f"{len(fair) + len(bad)} weak answers, at most {MOST[size]}")
    if bad and level < 4:
        out.append(f"bad fill outside Expert: {', '.join(sorted(bad))}")
    elif len(bad) > MOST_BAD:
        out.append(f"more than one bad fill: {', '.join(sorted(bad))}")
    out += [f"{w} is bad fill, and not everything that crosses it is easy" for w in bad if crossed and crossed.get(w, 1) < SURE]
    if new and (n := len(worn(words, cur)) + len(worst(words, cur))) > MOST_WORN[size]:
        out.append(f"{n} worn answers, the worst counted twice, at most {MOST_WORN[size]}")
    return out


def key(grid: str) -> str:
    import hashlib
    return hashlib.sha256(grid.encode()).hexdigest()[:12]


def older() -> set[str]:
    return {l.split()[0] for l in OLDER.read_text().splitlines() if l and l[0] != "#"} if OLDER.exists() else set()
