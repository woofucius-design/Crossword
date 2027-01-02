"""
What a vocabulary word still lacks, or where a dropped one is still used. The process is in VOCAB.md.

  python3 vocab_check.py REDACT ZANY    all there is about these words
  python3 vocab_check.py                every word the app teaches: what is missing, and what dropped words left behind

Names puzzles of sold packs too, so keep what it prints out of anything public.
"""
from __future__ import annotations

import json
import re
import sys
from collections import defaultdict

import context
import fills
import private
from check_all import free, sold
from curate import (
    dropped, load_apart, load_extra, load_hooks, load_like, load_pairs, load_phrases, load_related, load_scenes)
from tools import ARCANE, BANK, CURATED, FORMS, LEVELS, SAT, answers, base, shown, side
from inflect import candidates
from publish_puzzles import OUT, STORIES, meaning_of

RARITY = {1: "Common", 2: "Common", 3: "Uncommon", 4: "Rare", 5: "Rare"}
DROPPED = set(dropped())
# A wrong answer shows its meaning, and the app has that only for words a puzzle has taught.
KNOWN = set(json.loads(OUT.read_text())["sat"])
LONGEST = 15                      # more than that fits no grid: it can only be a clue, or a long word of a built puzzle
FEWEST = 3

DATA = context.HERE.parent
CHOICES = context.choices() | {
    w: x.split(",") for w, x in (l.split("\t") for l in private.lines("choices.tsv"))}
SENTENCES = set(context.sentences()) | {l.split("|")[0] for l in private.lines("context.txt")}
USES = {w: wrong.split(",") for w, _, wrong in (l.split("|") for l in [
    *(l for f in sorted((DATA / "use").glob("*.txt")) for l in f.read_text().splitlines() if l), *private.lines("use.txt")])}
LIKE, HOOKS, RELATED, APART, SCENES, PAIRS = load_like(), load_hooks(), load_related(), load_apart(), load_scenes(), load_pairs()
PHRASES = defaultdict(list)
for _p, _w in load_phrases():
    PHRASES[_w].append(_p)
BY = defaultdict(list)            # {VOCABULARY: the answers it can clue}
for _a, _vs in PAIRS.items():
    for _v in _vs:
        BY[_v].append(_a)


def missing(w: str) -> list[str]:
    """What it must have before a puzzle teaches it."""
    out = []
    if not (w in load_extra() or "definition" in CURATED.get(w, {})):
        out.append("a meaning and a second clue")
    if w not in SENTENCES:
        out.append("a sentence with a blank (data/context)")
    elif len(CHOICES.get(w, [])) < FEWEST:
        out.append("three wrong words for that sentence (choices.tsv)")
    if w not in USES:
        out.append("a sentence that uses it (data/use)")
    elif len([x for x in USES[w] if x in KNOWN]) < FEWEST:
        out.append("three wrong meanings for that sentence (data/use)")
    return out


def wanted(w: str) -> list[str]:
    """What it can do without: a word that only ever is the clue needs none, and a few are like nothing else."""
    out = []
    if len(w) <= LONGEST and not CURATED.get(w, {}).get("clue"):
        out.append("a clue, to be an answer")
    elif len(w) <= LONGEST and not BANK.get(w):
        out.append("a clue blind solvers tried, to be in puzzles made from now on or built on the device")
    if w not in LIKE:
        out.append("everyday words like it (pairs.tsv or like.tsv)")
    return out


def places(w: str) -> dict[str, list[str]]:
    """Puzzles that have it, by how: as an answer, in another form, by a phrase, as the clue, in the story."""
    out = defaultdict(list)
    for name, p, _ in free() + sold():
        ws = answers(p["g"], side(p))
        if w in ws:
            out["answer"].append(name)
        out["another form"] += [f"{name} ({a})" for a in ws if a != w and FORMS.get(a) == w]
        out["phrase"] += [f"{name} ({a})" for a in ws if CURATED[a].get("teaches") == w]
        v = p.get("v", {})
        out["clue that teaches it"] += [f"{name} ({a})" for a, t in v.items() if t == w]
        out["clue of one word"] += [f"{name} ({a})" for a, c in shown(p).items()
                                    if c and a not in v and len(c.split()) == 1 and re.sub(r"[^A-Z]", "", c.upper()) == w]
        if fills.key(p["g"]) in STORIES:
            marked = {m.split("|")[-1].upper() for m in STORIES[fills.key(p["g"])][2].split("*")[1::2]}
            if w in marked:
                out["marked in the story"].append(name)
    return {k: x for k, x in out.items() if x}


def left_behind(w: str, sentences: bool = True) -> list[str]:
    """Where a word that no longer counts is still offered or taught."""
    at = places(w)
    out = [f"{k}: {', '.join(at[k])}" for k in ("clue that teaches it", "phrase", "marked in the story") if k in at]
    if w in PHRASES:
        out.append(f"phrases.txt still clues {', '.join(PHRASES[w])} by it")
    thin = [x for x, wrong in USES.items() if w in wrong and x in KNOWN and len([y for y in wrong if y in KNOWN]) < FEWEST]
    if thin and sentences:
        out.append(f"without it, data/use has too few wrong meanings for {', '.join(sorted(thin))}")
    return out


def about(w: str) -> None:
    status = ("counts" if w in SAT else "dropped: taught once" if w in DROPPED else
              f"a form of {FORMS[w]}" if w in FORMS else "an everyday answer" if w in CURATED else "in no list")
    print(f"\n{w}: {status}" + (", arcane" if w in ARCANE else f", {RARITY[LEVELS[w]]}{'' if LEVELS[w] > 2 else ', as levels.txt has nothing else'}" if w in SAT else ""))
    if w in SAT and "phrase" not in CURATED.get(w, {}):
        print(f"  means    {meaning_of(w, CURATED)}")
        print(f"  clues    {'; '.join(f'{c} ({p:.0%})' for c, p in sorted(BANK.get(w, {}).items(), key=lambda x: -x[1])) or 'none tried'}")
        for name, got in (("like", LIKE.get(w)), ("forms", [f for f, b in FORMS.items() if b == w]), ("clues for", BY.get(w)),
                          ("phrases", PHRASES.get(w)), ("scenes", [s for s, x in SCENES.items() if w in x]),
                          ("hook", HOOKS.get(w)), ("relatives", [x for g in RELATED if w in g for x in g if x != w]),
                          ("apart from", [x for pair in APART if w in pair for x in pair if x != w])):
            print(f"  {name:<10} {', '.join(got) if got else '-'}")
        print(f"  LACKS    {'; '.join(missing(w)) or 'nothing'}")
        more = wanted(w)
        endings, pairs = candidates()
        if w in endings:
            more.append(f"its endings, in inflections.tsv, if they keep the meaning: {' '.join(endings[w])}")
        if new := [f"{a} by {c}" for a, v, c in pairs if v == w]:
            more.append(f"pairs in another form, in pairs_inflected.tsv: {', '.join(new)}")
        if more:
            print(f"  could do with {'; '.join(more)}")
    for k, x in places(w).items():
        print(f"  {k}: {', '.join(x)}")
    if w not in SAT and (left := left_behind(w)):
        print("  LEFT BEHIND  " + "\n               ".join(left))


def everything() -> None:
    now = [w for w in KNOWN if w in SAT and w not in FORMS]
    gaps = defaultdict(list)
    for w in sorted(now):
        for m in missing(w) + wanted(w):
            gaps[m].append(w)
    print(f"{len(now)} words taught, {len(SAT)} that count")
    for m, ws in sorted(gaps.items(), key=lambda x: -len(x[1])):
        print(f"  {len(ws)} lack {m}: {' '.join(ws[:12])}{' ...' if len(ws) > 12 else ''}")
    bad = {w: left for w in sorted(DROPPED) if (left := left_behind(w, False))}
    print(f"{len(DROPPED)} dropped, {len(bad)} of them left something behind")
    for w, left in bad.items():
        print(f"  {w}: {'; '.join(left)}")


if __name__ == "__main__":
    if not private.pool("hard"):
        print("the sold packs aren't here, so puzzles of theirs are left out: see private.py")
    words = [w.upper() for w in sys.argv[1:]]
    for word in words:
        about(word)
    if not words:
        everything()
