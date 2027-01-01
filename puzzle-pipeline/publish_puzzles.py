"""
Schedules puzzles and packs them into the app as src/data/corpus.json.

  python3 publish_puzzles.py --top-up   schedule up to a month ahead
  python3 publish_puzzles.py            repack, e.g. after editing a clue
  python3 publish_puzzles.py --theme 2027-01-03 FILE.jsonl    a synonym Sunday

Only about a month is scheduled at a time, so later puzzles can still change.
data/reserve.jsonl holds the ones waiting for a date. --add puts more there.

data/calendar.json is the schedule: one filled grid per day from ANCHOR, in
order. It is append-only. A date must keep its puzzle once the app has
shipped, or saved games and shared results would point at a different grid,
so topping up only ever extends the end.

data/starters.json is the starter pack (see make_sets.py): puzzles with no
date that every player has from day one. data/bonus.json holds the packs that
open as a player masters words (see make_sets.py). data/experts.json is a shelf
for strong solvers, open to all, where every puzzle has Expert clues.

Sundays get a 15x15 and other days an 11x11, the way newspapers pace a week.
Nothing is written unless every puzzle passes validate().
"""
from __future__ import annotations

import argparse
import json
import random
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from context import in_use, questions
from curate import load_apart, load_like, clue_leaks, dropped, expert_problems, load_arcane, load_curated, load_expert, load_extra, load_forms, load_hooks, load_levels, load_lively, load_related, problems, roots, sat_set
import cold
import fills
import private
from evenness import level, open_up, slots, spread_of
from make_puzzles import alike, answers, family

HERE = Path(__file__).parent
CALENDAR = HERE / "data" / "calendar.json"
STARTERS = HERE / "data" / "starters.json"
BONUS = HERE / "data" / "bonus.json"
FAIR = HERE / "data" / "fair.txt"
ONCE = HERE / "data" / "once_taught.txt"
HINTS = HERE / "data" / "hints.tsv"
POP = HERE / "data/pop.txt"
NAMES = HERE / "data/names.txt"
EXPERTS = HERE / "data" / "experts.json"
RESERVE = HERE / "data" / "reserve.jsonl"
THEMES = HERE / "data" / "themes.json"
SYNONYMS = HERE / "data" / "synonyms.txt"
# Puzzles that are out, as they are played: the starters, and each daily from its day on.
LOCKED = HERE / "data" / "locked.json"
OUT = HERE.parent / "src" / "data" / "corpus.json"

SAT = sat_set()
LEVELS = load_levels()
ARCANE = set(load_arcane())
CLUES = {1: load_lively(), 2: load_expert()}      # playful, tricky
CURATED = load_curated()
OLDER = fills.older()

# Day one. Players only ever get dailies from the day they first open the app,
# so nothing before launch is reachable: move this to launch week before the
# first release, by whole weeks to keep the 15x15s on Sundays. Never after.
ANCHOR = date(2026, 12, 17)
TIRED_GAP = 14              # and before a worn or weak one is no nuisance
THEME_GAP = 60              # days before a theme word may headline again


def side(p: dict) -> int:
    return round(len(p["g"]) ** 0.5)


def alt_of(word: str, cur: dict) -> str:
    return cur[word]["alt"] if "alt" in cur.get(word, {}) else load_extra()[word][1]


def meaning_of(word: str, cur: dict) -> str:
    row = cur.get(word, {})
    return row["definition"] if "definition" in row else load_extra()[word][0]


def day_of(i: int) -> date:
    return ANCHOR + timedelta(days=i)


def validate(p: dict, cur: dict) -> list[str]:
    g, n = p["g"], side(p)
    errs = []
    if n * n != len(g) or any((x == "#") != (y == "#") for x, y in zip(g, reversed(g))):
        errs.append("not symmetric")
    cap = {7: 8, 9: 13, 11: 20, 15: 42}[n]
    if g.count("#") > cap:
        errs.append(f"{g.count('#')} black squares (max {cap})")
    ws = answers(g, n)
    if len(set(ws)) != len(ws):
        errs.append("repeated answer")
    for w in ws:
        if len(w) < 3:
            errs.append(f"short entry {w}")
        elif w not in cur or not cur[w]["clue"]:
            errs.append(f"{w} has no written clue")
        elif cur[w]["rating"] == "X" and fills.key(g) not in OLDER:
            errs.append(f"{w} is banned")
    # In a synonym Sunday the theme answers share a clue on purpose.
    clues = [cur[w]["clue"].lower() for w in ws if w in cur and cur[w]["clue"] and not ("t" in p and w in p["f"])]
    if len(set(clues)) != len(clues):
        errs.append("two answers share a clue")
    if not p["f"] or any(w not in ws for w in p["f"]):
        errs.append("theme words missing")
    # Some words are too long to be answers. They clue a short one instead ("v").
    errs += [f"{w} can't teach {t}" for w, t in p.get("v", {}).items()
             if w not in ws or w in SAT or t not in SAT or "phrase" in cur.get(w, {})]
    if sum(w in SAT for w in ws) + len(p.get("v", {})) < (3 if n == 7 else 4):
        errs.append("too few SAT words")
    if not any(w in SAT for w in p["f"]):
        errs.append("no SAT word in a theme slot")
    return errs


# Words so ordinary that seeing one in a clue gives nothing away.
PLAIN = set("THE AND FOR WITH NOT YOU YOUR ONE ITS ARE WAS HAS THAT THIS FROM INTO WHO CAN ALL BUT HIS HER SHE HIM "
            "THEY THEM THAN LIKE OFF GET HOW WHAT WHEN VERY EACH HAD HAVE BEEN OUT ONCE".split())


def told(p: dict, cur: dict, expert: bool = False) -> list[str]:
    """Clues that contain another answer of the same puzzle: ISLE as "___ of Man"
    beside MAN as "Isle of ___"."""
    ws = set(answers(p["g"], side(p))) - PLAIN
    # The theme answers of a synonym Sunday share a clue of their own.
    skip = set(p["f"]) if "t" in p else set()
    out = []
    for w in answers(p["g"], side(p)):
        if w in skip or "phrase" in cur[w]:
            continue
        kind = 2 if expert and w in CLUES[2] else p.get("k", {}).get(w)
        clue = p.get("o", {}).get(w) or p.get("v", {}).get(w) or (CLUES[kind][w] if kind else cur[w]["clue"])
        out += [f"{x} is in the clue for {w}: {clue}"
                for x in sorted({t.upper() for t in re.findall(r"[A-Za-z]+", clue)} & ws - {w})]
    return out


def share(p: dict) -> float:
    """How much of a puzzle is SAT words."""
    ws = answers(p["g"], side(p))
    return sum(w in SAT for w in ws) / len(ws)


# How hard each area should be once the clues are chosen, Monday to Sunday. The
# scale comes from playing: 1.15 felt easy to medium, and Expert 1, at 1.9,
# properly hard. A puzzle whose own hardest area is above its day's target is
# brought up to that instead.
# Saturday may leave a good solver with a few squares to work at. Anything harder
# than that goes on the Expert shelf.
# Everyone plays the dailies and a streak hangs on them, so four are Easy, two Medium
# and one Hard. The packs are where it gets harder.
TARGET = [0.80, 0.84, 0.88, 0.92, 1.12, 1.50, 1.15]

# Where Medium and Hard begin, for the middling area of a finished puzzle.
# Nothing is capped: a puzzle may be as hard as it likes, if it says so.
MEDIUM, HARD, EXPERT = 0.98, 1.28, 1.69


# A new player should see the whole range on day one: mostly Easy, some Medium,
# a taste of Hard. None means plain clues. The first 11x11, the eighth, stays
# easy because the size is new.
STARTER_TARGET = [None] * 6 + [1.12, None, 1.12, 1.15, 1.42, 1.42]


def pack_target(pack: int, i: int) -> float:
    """Bonus packs get harder slowly, within each one and from one to the next,
    from Easy up to the level of the Expert shelf."""
    return 0.90 + 0.17 * pack + 0.05 * i


def fair_answers() -> dict[str, list[str]]:
    """Other words that answer a clue as well as the answer does."""
    rows = (l.split() for l in FAIR.read_text().splitlines() if l and not l.startswith("#"))
    out = {w: others for w, *others in rows}
    wrong = [w for w, others in out.items() if any(len(x) != len(w) or x == w for x in others)]
    if wrong:
        raise SystemExit(f"{FAIR.name}: not the same length: {wrong}")
    return out


def tricky_share(p: dict) -> float:
    """How many of a puzzle's answers have a tricky clue written."""
    ws = answers(p["g"], side(p))
    return sum(w in CLUES[2] for w in ws) / len(ws)


def peak(p: dict) -> float:
    """How hard the hardest area is before any clue is changed."""
    return spread_of(p["g"], LEVELS)[-1]


# The same lines once a puzzle's clues have been solved cold, in seconds a square.
PACE = 5.15, 6.6, 9.4
MEASURED = cold.load()


def shown(p: dict) -> dict[str, str | None]:
    """The clue each answer has in this puzzle, None for one clued by a word."""
    cur = CURATED
    lone = set(p["f"]) if "t" in p else set()
    return {w: None if w in lone or "phrase" in cur[w]
            else p.get("o", {}).get(w) or p["v"][w].capitalize() if w in p.get("v", {})
            else p.get("o", {}).get(w) or (CLUES[k][w] if (k := p.get("k", {}).get(w)) else cur[w]["clue"])
            for w in answers(p["g"], side(p))}


def rating(p: dict) -> int:
    # A clue picked by hand is there to be sly, or to be plain.
    picked = {w: t.capitalize() for w, t in p.get("v", {}).items()} | p.get("o", {})
    own = {w: 0 if MEASURED.get((w, c), (0,))[0] >= 0.75 else 2 for w, c in picked.items()}
    parts = spread_of(p["g"], LEVELS, p.get("k", {}) | own)
    mid = parts[len(parts) // 2]
    measured = cold.score(shown(p), MEASURED)
    # Nearly every clue has to have been tried. The few that weren't hardly move the middle.
    if measured and measured[2] > 0.9:
        return 1 + sum(cold.pace(measured[0], mid) >= line for line in PACE)
    return 1 + sum(mid >= line for line in (MEDIUM, HARD, EXPERT))


# Clued by a sense the app doesn't teach: an exploit is a feat, but to exploit is to use.
OTHER_SENSE = {("EXPLOIT", "FEAT")}


def uncounted(p: dict) -> dict[str, str]:
    """{answer: the vocabulary that is its whole clue}, where neither would be collected.
    A clue like that always earns its word, in whatever form it is written ("Vessels"),
    unless the answer is vocabulary too and is what counts."""
    forms, out = load_forms()[0], {}
    for w, c in shown(p).items():
        k = re.sub(r"[^A-Z]", "", (c or "").upper()) if len((c or "").split()) == 1 else ""
        t = forms.get(k, k)
        # Not a phrase, which only looks like one word with its spaces out.
        if t in SAT and "phrase" not in CURATED.get(t, {}) and w not in p.get("v", {}) and forms.get(w, w) not in SAT:
            out[w] = t
    return out


def clue_words(puzzles: list[dict], shelf: list[dict], expert: dict[str, str]) -> dict[str, str]:
    """Vocabulary that is the whole clue to other vocabulary: BRUSQUE, for CURT. One clue
    counts for one word, its answer, but the results offer the meaning of the other."""
    forms, out = load_forms()[0], {}
    for p in puzzles:
        for w, c in shown(p).items():
            if p in shelf and w not in p.get("o", {}):
                c = expert.get(w, c)
            k = (c or "").upper()
            if k in SAT and forms.get(w, w) in SAT and w not in p.get("v", {}) and (k, w) not in OTHER_SENSE:
                out[k] = meaning_of(k, CURATED)
    return dict(sorted(out.items()))


EASY_RARE = set((HERE / "data/easy_rare.txt").read_text().split())


def out_of_place(p: dict, level: int, cur: dict = CURATED) -> list[str]:
    """How a puzzle breaks what its level promises: Easy has no rare words, Medium has
    one and no phrases, Hard has a phrase, Expert has a word from beyond the SAT."""
    ws, forms, arcane = answers(p["g"], side(p)), load_forms()[0], ARCANE
    taught = {cur[w].get("teaches") or forms.get(w, w) for w in ws} | set(p.get("v", {}).values())
    rare = sorted(w for w in taught & SAT if LEVELS[w] >= 4 and w not in arcane)
    phrases = [w for w in ws if "phrase" in cur[w]]
    beyond = [w for w in ws if w in arcane]
    name = ("Easy", "Medium", "Hard", "Expert")[level - 1]
    out = []
    if level == 1 and rare and fills.key(p["g"]) not in EASY_RARE:
        out.append(f"{name} with rare words {rare}")
    if level == 2 and not rare:
        out.append(f"{name} without a rare word")
    if level < 3 and phrases:
        out.append(f"{name} with phrases {phrases}")
    if level == 3 and not phrases:
        out.append(f"{name} without a phrase")
    if level < 4 and beyond:
        out.append(f"{name} with arcane words {beyond}")
    if level == 4 and not 1 <= len(beyond) <= 2:
        out.append(f"{name} with {len(beyond)} arcane words")
    return out


def extend(cal: list[dict], pool: list[dict], until: date, cur: dict) -> None:
    """Greedy: each day takes the spare puzzle nearest its weekday's difficulty
    that repeats least of what the last weeks used."""
    have = {p["g"] for p in cal}
    pool = [p for p in pool if p["g"] not in have]
    while day_of(len(cal)) <= until:
        weekday = day_of(len(cal)).weekday()
        aim = TARGET[weekday]
        # Late in the week it is mostly the clues that make a puzzle hard, so
        # look for one with plenty written.
        clues = 40 if weekday == 5 else 0
        size = 15 if day_of(len(cal)).weekday() == 6 else 11
        themed = Counter(w for p in cal[-THEME_GAP:] for w in p["f"])
        met = Counter(k for p in cal[-THEME_GAP:] for w in answers(p["g"], side(p))
                      if "phrase" in cur[w] for k in alike(w, cur))
        week = Counter(w for p in cal[-10:] for w in answers(p["g"], side(p)))
        old = Counter(w for p in cal[-TIRED_GAP:] for w in fills.tired(answers(p["g"], side(p)), cur))
        best = min(
            (p for p in pool if side(p) == size),
            key=lambda p: 60 * abs(peak(p) - min(aim, 0.95)) - clues * tricky_share(p)
            + 3 * sum(themed[w] for w in p["f"])
            + 3 * sum(met[k] for w in answers(p["g"], size) if "phrase" in cur[w]
                      for k in alike(w, cur))
            + 0.4 * sum(week[w] for w in answers(p["g"], size)) - 10 * share(p)
            + 2 * sum(old[w] for w in answers(p["g"], size)),
            default=None,
        )
        if best is None:
            print(f"out of {size}x{size} puzzles at {day_of(len(cal))}")
            break
        pool.remove(best)
        cal.append({"g": best["g"], "f": best["f"]})


def load_hints() -> dict[tuple[str, str], str]:
    """{(answer, the clue shown): a better hint than the answer's usual other clue}"""
    rows = [l.split("\t") for l in HINTS.read_text().split("\n") if l and l[0] != "#"]
    return {(w, shown): hint for w, shown, hint in rows}


BETTER = load_hints()

def usual_hint(p: dict, w: str, expert: dict[str, str] | None = None) -> str | None:
    """The other clue the app has for an answer when none is picked for it, as corpus.ts does."""
    cur, own = CURATED, p.get("o", {}).get(w) or p.get("k", {}).get(w)
    if w in p.get("v", {}) or "phrase" in cur[w] or ("t" in p and w in p["f"]):
        return None
    if own or (expert and w in expert):
        return cur[w]["clue"]
    return alt_of(w, cur) if w in SAT and w not in load_forms()[0] else None


def pop_culture() -> re.Pattern:
    """Names a clue may not have in it. See data/pop.txt."""
    rows = [l for l in POP.read_text().split("\n") if l and l[0] != "#"]
    return re.compile(r"(?<![A-Za-z])(?:" + "|".join(
        re.escape(l[:-2]) + " [A-Z]" if l.endswith(" +") else re.escape(l) + "(?![A-Za-z])" for l in rows) + ")")


POP_CULTURE = pop_culture()
# Clues that turned out wrong, dull or of the wrong kind, word for word.
RETIRED = {l for l in (HERE / "data/retired_clues.txt").read_text().split("\n") if l and l[0] != "#"}


def unfit(clue: str) -> bool:
    """Whether a clue is one that must not be shown."""
    return clue in RETIRED or bool(POP_CULTURE.search(clue))


def proves_nothing(word: str, clue: str) -> bool:
    """A vocabulary word may not be clued by a blank. People finish "Cease and ___" by ear, are
    credited with DESIST, and still don't know what it means. As a hint it is fine."""
    return "___" in clue and load_forms()[0].get(word, word) in SAT


def fact_meets_fact(p: dict) -> list[str]:
    """Names from data/names.txt that cross: someone who knows neither is stuck there."""
    names = {l for l in NAMES.read_text().split("\n") if l and l[0] != "#"}
    at: dict[int, list[str]] = {}
    for w, cells in slots(p["g"]):
        for x in cells:
            at.setdefault(x, []).append(w)
    return sorted({" and ".join(sorted(ws)) for ws in at.values() if len(ws) == 2 and set(ws) <= names})


SMALL = set("a an the of to in on at as for or and with by from is it its your you that like one be into up not very "
            "having do".split())


def repeats(clue: str, hint: str) -> bool:
    """Whether a hint is its clue over again: "Promoting peace" for "Aiming at peace"."""
    a, b = ({re.sub(r"(ing|ed|s|e|ful|ly|d)$", "", x) for x in re.findall(r"[a-z']+", t.lower()) if x not in SMALL}
            for t in (clue, hint))
    return bool(a and b) and (a <= b or b <= a or len(a & b) / len(a | b) >= 0.5)


def says_it(answer: str, vocab: str) -> bool:
    """Whether what a word means has the answer in it, or nearly."""
    return answer[:5].lower() in meaning_of(vocab, CURATED).lower()


def load_stories() -> dict[str, list[str]]:
    """{puzzle: [scene, title, story]}, by fills.key of its grid. See data/stories.txt. A pack's
    are kept with its puzzles, as they give its answers away."""
    lines = [l for l in (HERE / "data/stories.txt").read_text().splitlines() if l and l[0] != "#"]
    return {k: rest for k, *rest in (l.split(" | ", 3) for l in lines + private.lines("stories.txt"))}


STORIES = load_stories()


def told_wrong(p: dict) -> list[str]:
    """What is wrong with a puzzle's story: a word in it that the puzzle doesn't have, above all."""
    if fills.key(p["g"]) not in STORIES:
        return [f"no story yet for the {side(p)}x{side(p)} with {', '.join(p['f'][:2])}: {fills.key(p['g'])} in data/stories.txt"]
    _, title, text = STORIES[fills.key(p["g"])]
    forms, ws = load_forms()[0], answers(p["g"], side(p))
    taught = {CURATED[w].get("teaches") or forms.get(w, w) for w in ws} & SAT | set(p.get("v", {}).values())
    marked = [m.split("|")[-1].upper() for m in text.split("*")[1::2]]
    out = [f"{w} isn't in the puzzle" for w in marked if w not in taught]
    long = [len(x.split()) for x in text.split("¶")]
    # Two words that belong together beat six that don't: the fewer there are, the shorter it is.
    n = len(set(marked))
    most = 35 if side(p) <= 9 else min(80, 15 + 10 * n)
    if text.count("*") % 2 or not 2 <= n <= 14 or sum(long) > most or max(long) > 40:
        out.append(f"{len(set(marked))} words of vocabulary, in paragraphs of {long} words")
    # The ending is what people remember, so a word belongs in it.
    if "¶" in text and "*" not in text.rsplit("¶", 1)[1]:
        out.append("no word of vocabulary in the last paragraph")
    if POP_CULTURE.search(text):
        out.append("pop culture")
    return [f"the story {title!r}: {e}" for e in out]


# As many get a clue like that at once.
PLAINLY = 0.75


def packed(p: dict, shelf: bool = False) -> dict:
    """A puzzle as the app gets it: rated, and with a synonym Sunday's shared
    clue and notes."""
    # On the Expert shelf the listed Expert clue is what shows, unless it has its own.
    says = {w: (CLUES[2].get(w) or c) if shelf and c and w not in p.get("o", {}) else c for w, c in shown(p).items()}
    better = {w: BETTER[w, c] for w, c in says.items() if (w, c) in BETTER and w not in p.get("v", {})}
    # The hint to one clued by vocabulary is what that means. When that would say the answer, it is
    # the plain clue: "to predict" is no hint for PREDICT, clued "Foretell".
    better |= {w: CURATED[w]["clue"] for w, t in p.get("v", {}).items() if says_it(w, t)}
    p = {**p, "d": rating(p)} | ({"h": dict(sorted(better.items()))} if better else {}) \
        | ({"s": STORIES[k]} if (k := fills.key(p["g"])) in STORIES else {})
    # Clues of a kind that is sly as a rule, though this one isn't: "Cotton unit", for BALE.
    if easy := sorted(w for w, c in says.items() if c and c != CURATED[w]["clue"] and MEASURED.get((w, c), (0,))[0] >= PLAINLY):
        p["e"] = easy
    # Clues of its own come on top of those picked from the lists.
    if "k" in p or "o" in p:
        own = p.pop("o", {})
        p["k"] = dict(sorted(({w: CLUES[k][w] for w, k in p.get("k", {}).items()} | own).items()))
    if "t" not in p:
        return p
    t = next(t for t in json.loads(THEMES.read_text()) if t["title"] == p["t"])
    rest = {k: v for k, v in p.items() if k != "t"}
    return {**rest, "c": t["clue"], "n": [t["notes"][w] for w in p["f"]]}


def as_played(p: dict) -> dict:
    """What someone solving a puzzle has in front of them. Which of its words count isn't part of it."""
    z = packed(p)
    return {"grid": z["g"], "difficulty": z["d"], "hints": z.get("h", {}),
            "clues": {w: c or (CURATED[w].get("teaches") if "phrase" in CURATED[w] else z.get("c")) for w, c in shown(p).items()}}


def synonyms(sat: set[str]) -> list[list[str]]:
    rows = [l.split() for l in SYNONYMS.read_text().splitlines() if l and l[0] != "#"]
    return [g for g in ([w for w in row if w in sat] for row in rows) if len(g) > 1]


def spread(cal: list[dict], first: int, cur: dict, rounds: int = 60_000) -> None:
    """Swaps days from `first` on until phrases, theme words and everything else
    a player would recognise are as far apart as they will go."""
    rng = random.Random(1)
    hard = [peak(p) for p in cal]
    level = [rating(p) if "k" in p else 0 for p in cal]
    marks = []
    for p in cal:
        ws = answers(p["g"], side(p))
        big = {w for w in ws if "phrase" in cur[w]} | set(p["f"])
        marks.append((big, set(ws) - big, fills.tired(ws, cur)))

    def near(i: int, j: int) -> float:
        """How much days i and j, holding these puzzles, get in each other's way."""
        gap = abs(i - j)
        if gap == 0 or gap > THEME_GAP:
            return 0
        (big, small, old), (big2, small2, old2) = marks[i], marks[j]
        cost = len(big & big2) * (THEME_GAP - gap)
        cost += len(old & old2) * 4 * (TIRED_GAP - gap) if gap < TIRED_GAP else 0
        return cost + (len(small & small2) * (7 - gap) if gap < 7 else 0)

    def around(i: int) -> float:
        return sum(near(i, j) for j in range(max(0, i - THEME_GAP),
                                             min(len(cal), i + THEME_GAP + 1)))

    for _ in range(rounds):
        i, j = rng.randrange(first, len(cal)), rng.randrange(first, len(cal))
        # Only days of about the same difficulty may trade places.
        if i == j or side(cal[i]) != side(cal[j]) or level[i] != level[j] \
                or not level[i] and abs(hard[i] - hard[j]) > 0.03:
            continue
        before = around(i) + around(j)
        marks[i], marks[j] = marks[j], marks[i]
        if around(i) + around(j) < before:
            cal[i], cal[j] = cal[j], cal[i]
            hard[i], hard[j] = hard[j], hard[i]
            level[i], level[j] = level[j], level[i]
        else:
            marks[i], marks[j] = marks[j], marks[i]


LIVELY_FROM = date(2026, 12, 28)


def enliven(cal: list[dict], cur: dict, lively: dict[str, str], expert: dict[str, str]) -> None:
    """Chooses clues that make each day about as hard all over as its hardest
    area, for days still to come. The choice is kept with the day, so later clue
    writing never changes it."""
    for i, p in enumerate(cal):
        day = day_of(i)
        if day <= date.today() or day < LIVELY_FROM or "k" in p:
            continue
        # Early in the week, playful is as far as it goes.
        p["k"] = even_out(p, cur, lively, expert, TARGET[day.weekday()],
                          tricky=day.weekday() > 3)


def even_out(p: dict, cur: dict, lively: dict[str, str], expert: dict[str, str],
             target: float = 0, tricky: bool = True, goal: float | None = None,
             taken: set[str] = frozenset(), way_in: bool = True) -> dict[str, int]:
    ws = answers(p["g"], side(p))
    shared = {w: 1 for w in p["f"]} if "t" in p else {}
    said = {cur[w]["clue"].lower() for w in ws} | taken
    options: dict[str, set[int]] = {}
    for w in ws:
        if w in shared or "phrase" in cur[w]:
            continue
        for kind, table in ((1, lively), (2, expert if tricky else {})):
            clue = table.get(w, "").lower()
            names = {x.upper() for x in re.findall(r"[a-z]+", clue)} & set(ws)
            if clue and clue not in said and not names - PLAIN:
                options.setdefault(w, set()).add(kind)
    goal = goal or max(peak(p), target)
    return {w: k for w, k in level(p["g"], LEVELS, options, goal, shared, way_in).items() if w not in shared}


def climb(starters: list[dict], packs: list[list[dict]], cur: dict,
          lively: dict[str, str], expert: dict[str, str]) -> None:
    """Chooses clues for the starters and bonus packs. Kept
    with the puzzle, like a day's. No clue comes up twice in one sitting."""
    said = {cur[w]["clue"].lower() for p in starters for w in answers(p["g"], side(p))}
    for p, goal in zip(starters, STARTER_TARGET):
        if goal and "k" not in p:
            p["k"] = even_out(p, cur, lively, expert, goal=goal, taken=said)
        opened = open_up(p["g"], LEVELS, p.get("k", {}))
        if opened:
            print("a way into the corner:", *opened)
        said |= {CLUES[k][w].lower() for w, k in p.get("k", {}).items()}
    for n, pack in enumerate(packs):
        said |= {cur[w]["clue"].lower() for p in pack for w in answers(p["g"], side(p))}
        for i, p in enumerate(pack):
            # One that comes with its clues was tuned already, or has been played and found right.
            new = "k" not in p
            if new:
                p["k"] = even_out(p, cur, lively, expert, goal=pack_target(n, i), taken=said,
                                  way_in=n < len(packs) - 1)
            opened = open_up(p["g"], LEVELS, p["k"]) if new and n < len(packs) - 1 else []
            if opened:
                print(f"a way into the corner, pack {n + 1}.{i + 1}:", *opened)
            said |= {CLUES[k][w].lower() for w, k in p["k"].items()}
        said = set()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--add", nargs="*", default=[],
                    help="jsonl from make_puzzles.py, to put in reserve")
    ap.add_argument("--top-up", action="store_true", help="schedule from the reserve")
    ap.add_argument("--put", "--theme", nargs=2, action="append", default=[], metavar=("DATE", "FILE"),
                    help="put the first puzzle of a file, as from make_theme.py or make_long.py,"
                         " on a day not played yet")
    ap.add_argument("--replace-from", type=date.fromisoformat,
                    help="drop the schedule from this day on first. Before release only")
    ap.add_argument("--until", type=date.fromisoformat, 
                    default=date.today() + timedelta(days=31))
    ap.add_argument("--unlock", default="", help="locked puzzles to change all the same, by name, with commas between")
    a = ap.parse_args()

    cur, sat = load_curated(), sat_set()
    cal = json.loads(CALENDAR.read_text()) if CALENDAR.exists() else []
    if a.replace_from:
        cal = cal[:(a.replace_from - ANCHOR).days]
    reserve = {p["g"]: p for f in [RESERVE, *map(Path, a.add)] if f.exists()
               for p in map(json.loads, f.read_text().splitlines())}
    for when, file in a.put:
        day = date.fromisoformat(when)
        if day <= date.today():
            raise SystemExit("that day has been played")
        p = json.loads(Path(file).read_text().splitlines()[0])
        i = (day - ANCHOR).days
        reserve[cal[i]["g"]] = {k: cal[i][k] for k in "gf"}
        cal[i] = {k: p[k] for k in "gft" if k in p}
    if a.top_up:
        pool = [p for p in reserve.values() if not validate(p, cur)]
        first = len(cal)
        # Whole weeks, so each can build from Monday to Saturday.
        extend(cal, pool, a.until + timedelta(days=6 - a.until.weekday()), cur)
        spread(cal, first, cur)

    lively, expert = CLUES[1], CLUES[2]
    enliven(cal, cur, lively, expert)
    starters = json.loads(STARTERS.read_text())
    packs = json.loads(BONUS.read_text()) if BONUS.exists() else []
    climb(starters, packs, cur, lively, expert)
    bonus = [p for pack in packs for p in pack]
    experts = json.loads(EXPERTS.read_text()) if EXPERTS.exists() else []
    everything = cal + starters + bonus + experts
    bad = [f"{day_of(i)}: {e}" for i, p in enumerate(cal) for e in validate(p, cur)
           # Days played stay as they were, though a word of theirs has been given up since.
           if not (e.endswith("is banned") and day_of(i) <= date.today())]
    bad += [f"starter {i}: {e}" for i, p in enumerate(starters, 1) for e in validate(p, cur)]
    bad += [f"bonus {i}: {e}" for i, p in enumerate(bonus, 1) for e in validate(p, cur)]
    bad += [f"expert {i}: {e}" for i, p in enumerate(experts, 1) for e in validate(p, cur)]
    grids = [p["g"] for p in everything]
    bad += [f"used twice: {g}" for g in set(grids) if grids.count(g) > 1]
    bad += [f"{day_of(i)}: wrong size for the day" for i, p in enumerate(cal)
            if (side(p) == 15) != (day_of(i).weekday() == 6)]
    bad += [f"{name}: {e}" for name, p in
            [(str(day_of(i)), p) for i, p in enumerate(cal) if day_of(i) > date.today()]
            + [(f"starter {i}", p) for i, p in enumerate(starters, 1)]
            + [(f"pack {a}.{b}", p) for a, pack in enumerate(packs, 1) for b, p in enumerate(pack, 1)]
            + [(f"expert {i}", p) for i, p in enumerate(experts, 1)] for e in told(p, cur) + (told(p, cur, True) if p in experts and "o" not in p else [])]
    for name, p in ([(str(day_of(i)), p) for i, p in enumerate(cal)] + [(f"starter {i}", p) for i, p in enumerate(starters, 1)]
                    + [(f"pack {a}.{b}", p) for a, pack in enumerate(packs, 1) for b, p in enumerate(pack, 1)]
                    + [(f"expert {i}", p) for i, p in enumerate(experts, 1)]):
        bad += [f"{name}: {w}: {e}" for w, c in p.get("o", {}).items() for e in expert_problems(
            # On the shelf the plain clue is the easier one to ask for, unless a hint is picked.
            w, c, cur[w]["clue"] if name.startswith("expert") and (w, c) not in BETTER else "")]
    # Days played already stay as they were.
    bad += [f"{name}: one answer made from another" for name, p in
            [(str(day_of(i)), p) for i, p in enumerate(cal) if day_of(i) > date.today()]
            + [(f"starter {i}", p) for i, p in enumerate(starters, 1)]
            + [(f"pack {a}.{b}", p) for a, pack in enumerate(packs, 1) for b, p in enumerate(pack, 1)]
            + [(f"expert {i}", p) for i, p in enumerate(experts, 1)] if family(answers(p["g"], side(p)))]
    # Played back to back, so nothing may come up twice: the first day's binge
    # of starters and pack 1, then each later pack.
    for name, run in [("starters and pack 1", starters + sum(packs[:1], []))] + [
            (f"pack {i}", pack) for i, pack in enumerate(packs[1:], 2)]:
        met: set[str] = set()
        # Save the short fill of an Expert puzzle, which a big grid can't do without. It
        # may have come up, but not by the same clue. Nor will anyone mind a second EVE.
        by: set[tuple[str, str]] = set()
        for p in run:
            free = {w for w in answers(p["g"], side(p))
                    if len(w) <= (4 if load_forms()[0].get(w, w) in SAT else 6)} if rating(p) == 4 else {
                w for w in answers(p["g"], side(p)) if len(w) == 3 and w not in SAT}
            for w, c in shown(p).items():
                if c and (w, c.lower()) in by and w in free and w in met:
                    bad.append(f"{name} clues {w} twice as {c!r}")
                by.add((w, (c or "").lower()))
            now = {k for w in answers(p["g"], side(p)) if w not in free for k in alike(w, cur)}
            bad += [f"{name} repeats {k}" for k in now & met]
            met |= now | set(answers(p["g"], side(p)))
        # Nor the clues they show, which needn't be the answers' usual ones.
        said: dict[str, str] = {}
        for p in run:
            for w, c in shown(p).items():
                if c and said.setdefault(c.lower(), w) != w:
                    bad.append(f"{name} says {c!r} for {said[c.lower()]} and {w}")
    bad += [e for p in everything for e in told_wrong(p)]
    past = [p for i, p in enumerate(cal) if day_of(i) <= date.today()]
    for p in everything:
        if fills.key(p["g"]) not in OLDER:
            bad += [f"names cross: {x}" for x in fact_meets_fact(p)]
        bad += [f"{t} is the clue for {w}, but isn't collected" for w, t in uncounted(p).items()]
        for w, c in shown(p).items():
            c = (expert.get(w) or c) if p in experts and w not in p.get("o", {}) else c
            if c and proves_nothing(w, c) and p not in past:
                bad.append(f"{w} is vocabulary, and its clue is only a blank: {c}")
            h = BETTER.get((w, c)) or (usual_hint(p, w, expert if p in experts else None) if c else None)
            bad += [f"{w} has a clue that was given up: {x}" for x in (c, h) if x and unfit(x)]
            if h and (w, c) not in BETTER and repeats(c, h):
                bad.append(f"the hint for {w} only repeats its clue: {c} / {h}")
            if h and (w, c) in BETTER and (clue_leaks(w, h) or {t.upper() for t in re.findall(r"[A-Za-z]+", h)}
                                           & set(answers(p["g"], side(p))) - PLAIN):
                bad.append(f"the hint for {w} gives an answer away: {h}")
    used = sorted({w for p in everything for w in answers(p["g"], side(p))})
    for w in used:
        r = cur.get(w)
        if r and "phrase" not in r:
            row = [w, "W" if r["rating"] in "BX" else r["rating"], r["clue"]] + ([r["definition"], r["alt"]] if "alt" in r else [])
            bad += [f"{w}: {e}" for e in problems("\t".join(row), w in sat)]
    for w in lively:
        bad += [f"{w} (lively): {e}" for e in expert_problems(w, lively[w], cur[w]["clue"])]
    for w in expert:
        if "phrase" not in cur[w]:
            bad += [f"{w} (expert): {e}" for e in expert_problems(w, expert[w], cur[w]["clue"])]
    # An Expert puzzle on the shelf needs a tricky clue for every answer, each different
    # from the others.
    ready = set()
    for p in everything:
        if p not in experts:
            continue
        ws = answers(p["g"], side(p))
        if not all(w in expert for w in ws):
            # Or clues of its own, hard enough taken together.
            if rating(p) < 4:
                bad.append(f"no Expert clue: {[w for w in ws if w not in expert]}")
        else:
            ready |= set(ws)
            if len({expert[w].lower() for w in ws}) != len(ws):
                bad.append(f"two answers share an expert clue in {p['f']}")
    forms, unrelated = load_forms()
    bad += [f"{w}: is it a form of {sorted(roots(w) & sat)}? Say so in data/forms.txt"
            for w in sorted(used) if w not in sat and w not in forms and w not in unrelated and roots(w) & sat]
    # The app tells players what each level adds (src/data/levels.ts). Days played before
    # that was so stay as they were.
    for name, p in ([(day_of(i).isoformat(), p) for i, p in enumerate(cal) if day_of(i) > date(2026, 12, 29)]
                    + [(f"starter {i}", p) for i, p in enumerate(starters, 1)]
                    + [(f"pack {a}.{i}", p) for a, x in enumerate(packs, 1) for i, p in enumerate(x, 1)]
                    + [(f"expert {i}", p) for i, p in enumerate(experts, 1)]):
        bad += [f"{name}: {e}" for e in out_of_place(p, 4 if p in experts else rating(p), cur)]
        # And a square needs a clue most people get, or nothing there helps with the rest.
        if rating(p) in cold.VAGUE and p not in experts:
            bad += [f"{name}: {a} and {b} cross, and neither clue is sure"
                    for a, b in cold.vague(slots(p["g"]), shown(p), MEASURED, cold.VAGUE[rating(p)])]
    taught = {forms.get(w, cur[w].get("teaches", w)) for w in used}
    clueing = {t for p in everything for t in p.get("v", {}).values()}
    taught = (taught | clueing) & sat
    # And those of puzzles since replaced, which someone may have collected.
    had = {w for w in ONCE.read_text().split("\n") if w and w[0] != "#"} & sat - taught
    taught |= had
    locked = json.loads(LOCKED.read_text()) if LOCKED.exists() else {}
    today = datetime.now(timezone.utc).date()
    out_now = {**{f"starter {i}": p for i, p in enumerate(starters, 1)},
               **{day_of(i).isoformat(): p for i, p in enumerate(cal) if day_of(i) <= today}}
    unlock = {n.strip() for n in a.unlock.split(",") if n.strip()}
    bad += [f"--unlock {n}: no such puzzle" for n in unlock - set(locked)]
    for n, was in locked.items():
        if n not in unlock and (n not in out_now or as_played(out_now[n]) != was):
            now = as_played(out_now[n]) if n in out_now else {}
            bad.append(f"{n} is locked, as people are playing it, and this changes {[k for k in was if now.get(k) != was[k]]}. "
                       f'To change it all the same: --unlock "{n}"')
    if bad:
        raise SystemExit("not published:\n  " + "\n  ".join(bad[:400]))
    # A daily locks on its day. Kept in the repository, so it holds for whoever publishes next.
    LOCKED.write_text(json.dumps({n: as_played(p) for n, p in out_now.items()}, indent=0, sort_keys=True) + "\n")

    notes = [l for l in ONCE.read_text().split("\n") if l[:1] == "#"]
    ONCE.write_text("\n".join(notes + sorted(taught)) + "\n")
    taken = {p["g"] for p in everything}
    reserve = [{"g": g, "f": p["f"]} for g, p in reserve.items() if g not in taken]
    RESERVE.write_text("".join(json.dumps(p) + "\n" for p in reserve))
    CALENDAR.write_text("[\n" + ",\n".join(json.dumps(p) for p in cal) + "\n]\n")
    BONUS.write_text(json.dumps(packs))
    STARTERS.write_text(json.dumps(starters))
    OUT.write_text(json.dumps({
        "anchor": ANCHOR.isoformat(),
        "clues": {w: cur[w]["clue"] for w in used},
        # Including words met only as the clue to a phrase.
        "sat": {**{w: [cur[w]["definition"], cur[w]["alt"]]
                   for w in used if w in sat and "phrase" not in cur[w]},
                **{cur[w]["teaches"]: [cur[w]["definition"], alt_of(cur[w]["teaches"], cur)]
                   for w in used if "phrase" in cur[w]},
                **{t: [meaning_of(t, cur), alt_of(t, cur)] for t in sorted(clueing | had)},
                **{forms[w]: [meaning_of(forms[w], cur), alt_of(forms[w], cur)] for w in used if w in forms}},
        # Answers that are another form of an SAT word, which count as it.
        "forms": {w: forms[w] for w in used if w in forms},
        "related": {w: [x for x in group if x != w] for group in load_related() for w in group if w in taught},
        "hooks": {w: h for w, h in load_hooks().items() if w in taught},
        "like": {w: x for w, x in sorted(load_like().items()) if w in taught},
        "apart": {f"{a} {b}": x for (a, b), x in sorted(load_apart().items()) if a in taught and b in taught},
        "clueWords": clue_words(everything, experts, expert),
        # Taught, but from beyond the SAT.
        "arcane": sorted(taught & ARCANE),
        "dropped": dropped(),
        "phrases": {w: [cur[w]["phrase"], cur[w]["teaches"]] for w in used if "phrase" in cur[w]},
        "expert": {w: expert[w] for w in used if w in ready},
        "context": questions(taught),
        "use": in_use(taught),
        "fair": {w: a for w, a in fair_answers().items() if w in used or w in taught},
        "synonyms": synonyms(sat),
        # For picking a best word, and a name or an abbreviation is no feat.
        "levels": {**{w: LEVELS[w] for w in used if LEVELS[w] > 2 and cur[w]["rating"] not in "WBX"},
                   **{t: LEVELS[t] for w in used if (t := cur[w].get("teaches") or forms.get(w)) and LEVELS[t] > 2},
                   **{t: LEVELS[t] for t in sorted(clueing | had) if LEVELS.get(t, 2) > 2}},
        "puzzles": [packed(p) for p in cal],
        "starters": [packed(p) for p in starters],
        "bonus": [[packed(p) for p in pack] for pack in packs],
        "experts": [packed(p, True) for p in experts],
    }, separators=(",", ":"), ensure_ascii=False))

    print(f"clues changed to even out: {sum(len(p.get('k', [])) for p in cal)}")
    for i, p in enumerate(cal):
        if "k" in p:
            low, high = (f(spread_of(p["g"], LEVELS, p["k"])) for f in (min, max))
            if low < 0.72 * high or low < 0.85 * TARGET[day_of(i).weekday()]:
                print(f"  wants clues: {day_of(i):%a %b %d}, areas from {low:.2f} to {high:.2f}")
    # Fine in an Expert puzzle, not in the others.
    hard = {w for w in used if (b := forms.get(w, w)) in sat and LEVELS[b] >= 3}
    weak = {w for w in used if cur[w]["rating"] in "WBX"}
    for name, p in [(f"{day_of(i):%b %d}", p) for i, p in enumerate(cal)] \
            + [(f"pack {a}-{b}", p) for a, pack in enumerate(packs, 1) for b, p in enumerate(pack, 1)]:
        if rating(p) < 4 and (stuck := cold.dead_ends(slots(p["g"]), shown(p), MEASURED, hard, weak)):
            print(f"  crossings don't rescue: {name}, {' '.join(stuck)}")
        if rating(p) < 3 and side(p) > 7 and (slow := cold.slow_corner(slots(p["g"]), shown(p), MEASURED, side(p)))[0] > 1.3:
            print(f"  a slow corner for {'EM'[rating(p) - 1]}: {name}, {slow[0]:.2f}, {' '.join(slow[1])}")
    print("starters:", "".join("EMHX"[rating(p) - 1] for p in starters))
    print("packs:", " ".join("".join("EMHX"[rating(p) - 1] for p in pack) for pack in packs))
    print("difficulty from " + f"{day_of(0):%b %d}: " + "".join(" EMHX"[rating(p)] + (" " if day_of(i).weekday() == 6 else "") for i, p in enumerate(cal)))
    entries = [w for p in cal for w in answers(p["g"], side(p))]
    n_sat = sum(w in sat for w in entries)
    n_weak = sum(cur[w]["rating"] in "WBX" for w in entries)
    print(f"{len(starters)} starters, {len(packs)} bonus packs, "
          f"{len(experts)} on the Expert shelf, {len(cal)} dailies, {day_of(0)} to {day_of(len(cal) - 1)}, "
          f"{OUT.stat().st_size / 1e6:.2f} MB")
    print(f"{len(reserve)} in reserve, {sum(side(p) == 15 for p in reserve)} of them Sundays")
    print(f"{len(entries):,} entries, {len(used):,} distinct answers")
    print(f"{n_sat / len(entries):.1%} SAT, {n_weak / len(entries):.1%} weak, "
          f"{len({w for w in used if w in sat}):,} different SAT words")

    # What puzzles built on the device are made of depends on what is taught.
    import build_bank
    build_bank.main()

if __name__ == "__main__":
    main()
