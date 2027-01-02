"""
How hard each clue is with no letters in, measured by having it solved cold.

  python3 cold.py --ask DIR --batches 8   writes DIR/q1.txt ... for solvers
                  --words FILE            also every clue of these words, and of the answers they can clue
  python3 cold.py --read DIR              takes in their DIR/a1.txt ...
  python3 cold.py --report                every puzzle's score

A solver answers each clue from its length alone, says how many of 100 good
solvers would write that answer at once, and which others fit. evenness.py used to
count every tricky clue as equally hard, and a puzzle full of transparent ones was
called Hard; a tester found it easy. These scores put that tester's solves in the
right order.

data/cold.tsv keeps them: answer, clue, chance of writing it cold, others that fit.
"""
from __future__ import annotations

import argparse
import json
import math
import random
import re
from datetime import date
from pathlib import Path

HERE = Path(__file__).parent
COLD = HERE / "data" / "cold.tsv"
# Already rated clues that go into every batch, to compare solvers by.
ANCHORS = 20
# Few enough to solve with care in one sitting.
KNOWN_BY_HEART = 0.85


def load(path: Path | None = None) -> dict[tuple[str, str], tuple[float, list[str]]]:
    out, path = {}, path or COLD
    if path.exists():
        for line in path.read_text().splitlines():
            if line and not line.startswith("#"):
                word, clue, p, others = (line.split("\t") + [""])[:4]
                out[word, clue] = (float(p), others.split())
    return out


def save(rows: dict[tuple[str, str], tuple[float, list[str]]]) -> None:
    COLD.write_text(
        "# answer, clue, chance of writing it with no letters in, others that fit. See cold.py.\n"
        + "".join(f"{w}\t{c}\t{p:.2f}\t{' '.join(o)}\n" for (w, c), (p, o) in sorted(rows.items())))


def cost(p: float) -> float:
    """What an answer takes: nothing when everyone knows it, 1 when half do."""
    return -math.log2(min(0.97, max(0.02, p)))


def score(clues: dict[str, str | None], rows: dict) -> tuple[float, float, float] | None:
    """A puzzle's average cost, the share of answers nearly everyone has at once,
    and the share of its clues that were measured. A phrase's clue is one SAT word,
    and never easy."""
    costs = {w: 2.0 if c is None else cost(rows[w, c][0]) if (w, c) in rows else None
             for w, c in clues.items()}
    got = [x for x in costs.values() if x is not None]
    if not got:
        return None
    easy = sum(x < cost(KNOWN_BY_HEART) + 1e-9 for x in got) / len(got)
    return sum(got) / len(got), easy, len(got) / len(costs)


# Clues to something you know or you don't, where thinking won't help.
TRIVIA = re.compile(r"Abbr|briefly|for short|, to a |Caesar")


def dead_ends(all_slots: list, shown: dict, rows: dict, hard: set[str], weak: set[str]) -> list[str]:
    """Hard words that their crossings don't rescue: four letters in a row that
    come only from other hard answers. Two words side by side, crossed by SDI and
    EEC, held a tester up for eight minutes in a puzzle that was otherwise done."""
    at: dict[int, list[str]] = {}
    for w, cells in all_slots:
        for c in cells:
            at.setdefault(c, []).append(w)

    def easy(w: str) -> bool:
        clue = shown.get(w)
        p = rows[w, clue][0] if clue and (w, clue) in rows else 0.3
        return p >= 0.6 and w not in weak and not TRIVIA.search(clue or "")

    out = []
    for w, cells in all_slots:
        clue = shown.get(w)
        if w not in hard or clue and (w, clue) in rows and rows[w, clue][0] >= 0.8:
            continue
        help_ = [any(easy(o) for o in at[c] if o != w) for c in cells]
        if "0000" in "".join(str(int(h)) for h in help_) and sum(help_) < len(help_) / 2:
            out.append(w)
    return out


def slow_corner(all_slots: list, shown: dict, rows: dict, n: int) -> tuple[float, list[str]]:
    """What the answers in the slowest corner cost on average, and which they are. A
    Medium took a tester half as long again as it should have: four minutes went on one
    corner of vague clues, where "Ham or bacon" was MEAT as easily as PORK."""
    worst: tuple[float, list[str]] = (0.0, [])
    for h in (4, 5):
        for w in (4, 5):
            for top in (0, n - h):
                for left in (0, n - w):
                    box = {r * n + c for r in range(top, top + h) for c in range(left, left + w)}
                    inside = [x for x, cells in all_slots
                              if len(cells) > 2 and len(box & set(cells)) >= max(3, len(cells) * 0.6)]
                    if len(inside) < 5:
                        continue
                    costs = [2.0 if shown[x] is None else cost(rows.get((x, shown[x]), (0.5,))[0]) for x in inside]
                    worst = max(worst, (sum(costs) / len(costs), sorted(inside)))
    return worst


def pace(measured: float, modeled: float) -> float:
    """Seconds a square the tester should take, from this score and the one in
    evenness.py. Fitted to 24 of their solves: neither does better alone, and each
    catches puzzles the other misjudges."""
    return math.exp(0.73 + 0.44 * measured + 0.72 * modeled)


def puzzles() -> list[tuple[str, dict[str, str | None]]]:
    """Every puzzle in the app with the clues it shows, None for a phrase."""
    from make_puzzles import answers
    from publish_puzzles import OUT, day_of
    c = json.loads(OUT.read_text())

    def clues(p: dict, expert: bool = False) -> dict[str, str | None]:
        def one(w: str) -> str | None:
            if w in c["phrases"] or ("c" in p and w in p["f"]):
                return None
            own = p.get("k", {}).get(w) or (p["v"][w].capitalize() if w in p.get("v", {}) else None)
            return own or (expert and c["expert"].get(w)) or c["clues"][w]
        return {w: one(w) for w in answers(p["g"], round(len(p["g"]) ** 0.5))}

    return ([(f"starter-{i}", clues(p)) for i, p in enumerate(c["starters"], 1)]
            + [(f"pack-{a}-{i}", clues(p)) for a, x in enumerate(c["bonus"], 1) for i, p in enumerate(x, 1)]
            + [(f"expert-{i}", clues(p, True)) for i, p in enumerate(c["experts"], 1)]
            + [(day_of(i).isoformat(), clues(p)) for i, p in enumerate(c["puzzles"])])


def ask(out: Path, batches: int, extra: list[tuple[str, str]] = ()) -> None:
    import private
    rows = load()
    tried = rows | load(private.COLD)
    todo = list(dict.fromkeys(
        [(w, c) for _, q in puzzles() for w, c in q.items() if c and (w, c) not in tried]
        + [x for x in extra if x not in tried]))
    rng = random.Random(len(todo))
    rng.shuffle(todo)
    # Spread from the hardest to the easiest.
    known = sorted(rows, key=lambda k: rows[k][0])
    anchors = [known[(i * 2 + 1) * len(known) // (2 * ANCHORS)] for i in range(ANCHORS)] if known else []
    out.mkdir(parents=True, exist_ok=True)
    key = []
    for b in range(batches):
        part = todo[b * len(todo) // batches:(b + 1) * len(todo) // batches] + anchors
        rng.shuffle(part)
        first = len(key)
        key += [[w, c, (w, c) in rows] for w, c in part]
        (out / f"q{b + 1}.txt").write_text(
            "".join(f"{first + i + 1}. {c} ({len(w)})\n" for i, (w, c) in enumerate(part)))
    (out / "key.json").write_text(json.dumps(key))
    print(f"{len(todo)} clues to rate in {batches} batches")


def clues_of(words: set[str]) -> list[tuple[str, str]]:
    """What there is to try of new vocabulary: its two clues, its endings', and itself as the clue to
    everyday words. Not phrases, which no one could guess from one word."""
    from curate import load_curated, load_forms, load_inflected, load_pairs
    from publish_puzzles import proves_nothing
    cur, forms = load_curated(), load_forms()[0]
    out = [(w, c) for w, r in cur.items() if forms.get(w, w) in words and "phrase" not in r
           for c in (r["clue"], r.get("alt")) if c and not proves_nothing(w, c)]
    out += [(a, v.capitalize()) for a, vs in load_pairs().items() for v in vs if v in words and (a, v) not in load_inflected()]
    return out + [(a, c) for (a, v), c in load_inflected().items() if v in words]


def read(src: Path) -> None:
    import private
    rows, key = load(), json.loads((src / "key.json").read_text())
    tried = load(private.COLD) | rows
    for f in sorted(src.glob("a*.txt")):
        got = {}
        for line in f.read_text().splitlines():
            t = line.split()
            if len(t) < 3 or not t[0].rstrip(".").isdigit():
                continue
            word, clue, anchor = key[int(t[0].rstrip(".")) - 1]
            said = min(0.97, max(0.02, float(t[2].rstrip("%")) / 100))
            fits = [x for x in re.split(r"[,\s]+", " ".join(t[3:])) if len(x) == len(word)]
            # Right: as many as they say. Wrong: only some of the rest would.
            p = said if t[1] == word else (1 - said) * (0.35 if word in fits else 0.12)
            others = [x for x in dict.fromkeys([t[1], *fits]) if x != word and len(x) == len(word)]
            got[word, clue] = (max(0.02, p), others, anchor)
        both = [(cost(p), cost(tried[k][0])) for k, (p, _, anchor) in got.items() if anchor]
        # How much freer with their percentages this solver is, within reason.
        scale = 1.0
        if len(both) >= ANCHORS // 2:
            scale = min(1.4, max(0.7, sum(b for _, b in both) / max(0.1, sum(a for a, _ in both))))
        new = {k: (2 ** (-cost(p) * scale), o) for k, (p, o, anchor) in got.items() if not anchor}
        rows |= new
        print(f"{f.name}: {len(new)} rated, scaled by {scale:.2f}")
    save(rows)


# A square both of whose clues fewer than this many people get at once is a trap: neither
# answer helps with the other. A tester lost most of a minute to one in a 7x7 (COB,
# "Picnic discard", across OAR), whose corner looked easy on average.
VAGUE = {1: 0.6, 2: 0.3}


def vague(slots: list, clues: dict[str, str | None], rows: dict, line: float) -> list[tuple[str, str]]:
    """The crossings where neither clue is one most solvers get."""
    sure = {w: rows.get((w, c), (0.5,))[0] if c else 0.25 for w, c in clues.items()}
    at: dict[int, list[str]] = {}
    for w, cells in slots:
        for x in cells:
            at.setdefault(x, []).append(w)
    return sorted({(a, b) for a, b in (ws for ws in at.values() if len(ws) == 2) if max(sure[a], sure[b]) < line})


def report() -> None:
    rows = load()
    for name, q in puzzles():
        s = score(q, rows)
        if s:
            print(f"{name:12} {s[0]:.2f}  easy {s[1]:4.0%}  measured {s[2]:4.0%}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--ask", type=Path)
    ap.add_argument("--batches", type=int, default=8)
    ap.add_argument("--words", type=Path)
    ap.add_argument("--read", type=Path)
    ap.add_argument("--report", action="store_true")
    a = ap.parse_args()
    if a.ask:
        ask(a.ask, a.batches, clues_of(set(a.words.read_text().upper().split())) if a.words else [])
    if a.read:
        read(a.read)
    if a.report:
        report()
