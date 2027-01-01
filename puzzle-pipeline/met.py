"""
What a word of vocabulary is worth to a new puzzle, which falls each time one teaches it.

Meeting a word two or three times is how it sticks. After that it is only a word that fits well:
RUE was in 15 of 212 puzzles while 3,600 others were in none. So a new one is worth more than one,
one in five puzzles already takes something away, and one in twelve as much as two worn answers.

Any form of it counts, as an answer or as the clue to one. The counts are taken from the puzzles
themselves, so they are never out of date.
"""
from __future__ import annotations

import json
from collections import Counter
from functools import lru_cache
from pathlib import Path

import private
from curate import load_curated, load_forms, sat_set

HERE = Path(__file__).parent
# In this many puzzles and up, what it is worth, in vocabulary words.
WORTH = [(12, -1.6), (8, -0.8), (5, -0.3), (4, 0.2), (3, 0.5), (2, 0.8), (1, 1.0), (0, 1.3)]
# The size of the library this was set for. In a bigger one a player meets any one puzzle less.
LIBRARY = 212


def everything() -> list[dict]:
    """Every puzzle there is, free and sold."""
    read = lambda f: json.loads((HERE / "data" / f).read_text())  # noqa: E731
    return [*read("calendar.json"), *read("starters.json"), *(p for pack in read("bonus.json") for p in pack),
            *read("experts.json"), *(p for k in private.LEVELS for p in private.pool(k))]


@lru_cache(maxsize=1)
def counts() -> tuple[Counter, int]:
    """In how many puzzles each word of vocabulary is, and how many puzzles there are."""
    from make_puzzles import answers
    cur, sat, forms = load_curated(), sat_set(), load_forms()[0]
    out, ps = Counter(), everything()
    for p in ps:
        ws = answers(p["g"], round(len(p["g"]) ** 0.5))
        out.update({t for w in ws if (t := cur.get(w, {}).get("teaches") or forms.get(w, w)) in sat} | set(p.get("v", {}).values()))
    return out, len(ps)


def times(word: str) -> int:
    """How many puzzles teach it, by the measure of LIBRARY."""
    c, total = counts()
    return round(c[word] * min(1.0, LIBRARY / max(1, total)))


def worth(word: str) -> float:
    n = times(word)
    return next(v for least, v in WORTH if n >= least)


def spent(word: str) -> bool:
    """In so many that another puzzle with it is the worse for it."""
    return worth(word) < 0
