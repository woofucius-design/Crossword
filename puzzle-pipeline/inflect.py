"""
Regular endings of a word, and which of them are words: ABATE gives ABATES, ABATED, ABATING.

  python3 inflect.py          how many each list has, and what could be added

data/inflections.tsv has the endings of vocabulary that may be answers though nobody has written
them a clue yet: see load_drafts in curate.py. data/pairs_inflected.tsv has pairs like those of
data/pairs.tsv in another form: "Chortled" for LAUGHED.
"""
from __future__ import annotations

import re
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).parent


@lru_cache
def known() -> frozenset[str]:
    return frozenset(w for l in (HERE / "data/scowl.txt").read_text().splitlines() if (w := l.strip()).islower())


@lru_cache
def parts_of_speech() -> dict[str, set[str]]:
    out = defaultdict(set)
    for name, k in (("noun", "n"), ("verb", "v"), ("adj", "a")):
        for l in (HERE / f"data/wn_{name}.txt").read_text(errors="ignore").splitlines():
            if not l.startswith("  "):
                t = l.split(" ")
                for i in range(int(t[3], 16)):
                    out[t[4 + 2 * i].upper()].add(k)
    return out


def _first(options: list[str]) -> str | None:
    return next((x for x in options if x.lower() in known()), None)


def plural(w: str) -> str | None:
    """Of a noun, and he or she does it, of a verb."""
    if w[-1] == "Y" and w[-2] not in "AEIOU":
        return _first([w[:-1] + "IES"])
    return _first([w + ("ES" if re.search("(S|X|Z|CH|SH)$", w) else "S")])


def past(w: str) -> str | None:
    if w[-1] == "Y" and w[-2] not in "AEIOU":
        return _first([w[:-1] + "IED"])
    return _first([w + "D"] if w[-1] == "E" else [w + "ED", w + w[-1] + "ED"])


def doing(w: str) -> str | None:
    return _first([w[:-1] + "ING"] if w[-1] == "E" and w[-2] not in "EOY" else [w + "ING", w + w[-1] + "ING"])


def sense(meaning: str) -> set[str]:
    """What kind of word it is as we teach it: not every noun we teach is also taught as a verb."""
    out = set()
    if meaning.startswith("to ") or re.search(r"[,;] (or |also, )?to ", meaning):
        out.add("v")
    if re.match(r"(an?|the|one|someone|something|any)\b", meaning):
        out.add("n")
    return out


def endings(w: str, kinds: set[str]) -> list[str]:
    kinds = kinds & parts_of_speech()[w]
    fs = [plural, past, doing] if "v" in kinds else [plural] if "n" in kinds else []
    return [x for f in fs if (x := f(w))]


def candidates() -> tuple[dict[str, list[str]], list[tuple[str, str, str]]]:
    """New endings of vocabulary, and new pairs as (answer, vocabulary, clue)."""
    from publish_puzzles import meaning_of
    from tools import ARCANE, CURATED, FORMS, PAIRS, SAT, base
    forms: dict[str, list[str]] = {}
    for v in sorted(SAT):
        if v in CURATED and "phrase" not in CURATED[v] and v not in ARCANE and CURATED[v]["rating"] == "G" and len(v) <= 14:
            new = [x for x in endings(v, sense(meaning_of(v, CURATED))) if x not in SAT and x not in CURATED and x not in FORMS and len(x) <= 15]
            if new:
                forms[v] = new
    pairs = []
    for w, vs in PAIRS.items():
        for v in vs:
            if v not in SAT:
                continue
            kinds = sense(meaning_of(v, CURATED)) & parts_of_speech()[w] & parts_of_speech()[v]
            for f in [plural, past, doing] if "v" in kinds else [plural] if "n" in kinds else []:
                a, b = f(w), f(v)
                if a and b and a in CURATED and CURATED[a]["rating"] in "GW" and base(a) not in SAT and a not in PAIRS:
                    pairs.append((a, v, b.capitalize()))
    return forms, sorted(set(pairs))


if __name__ == "__main__":
    f, p = candidates()
    print(f"{sum(map(len, f.values()))} endings of {len(f)} words, {len(p)} pairs could be added")
