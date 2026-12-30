"""
Words and clues for puzzles built on the player's device (src/game/build.ts).

  python3 build_bank.py      writes src/data/bank.json. publish_puzzles.py runs it too.

Only clues that blind solvers have tried, since nobody looks a built puzzle over. An
everyday word needs one most people get. Vocabulary the app teaches keeps up to three, so
that a player can be asked in a way they haven't been. Vocabulary it doesn't teach yet is
left out: there would be nothing to say of it afterwards.
"""
import json
import re

import cold
from curate import HERE, load_arcane, load_curated, load_forms, load_lively, sat_set

OUT = HERE.parent / "src/data/bank.json"
CORPUS = HERE.parent / "src/data/corpus.json"
LAYOUTS = HERE / "data/layouts_9.txt"
LONGEST = 9
EASY, WEAK, TAUGHT = 0.62, 0.78, 0.3


def main() -> None:
    from publish_puzzles import POP_CULTURE, repeats
    corpus = json.loads(CORPUS.read_text())
    cur, sat, rows, lively = load_curated(), sat_set(), cold.load(), load_lively()
    forms = load_forms()[0]
    names = {l for l in (HERE / "data/names.txt").read_text().split("\n") if l and l[0] != "#"}
    out, arcane = {}, set(load_arcane())
    for w, r in sorted(cur.items()):
        if "phrase" in r or r["rating"] == "X" or not 3 <= len(w) <= LONGEST or w in arcane or w in forms:
            continue
        taught = w in corpus["sat"]
        if w in sat and not taught:
            continue
        least = TAUGHT if taught else WEAK if r["rating"] == "W" else EASY
        found = sorted({(rows[w, c][0], c) for c in (r["clue"], lively.get(w), r.get("alt")) if c and (w, c) in rows}, reverse=True)
        clues: list[tuple[str, int]] = []
        for p, c in found:
            one = re.sub(r"[^A-Z]", "", c.upper()) if len(c.split()) == 1 else ""
            # A clue that is itself vocabulary would have to earn it. See uncounted().
            if p < least or POP_CULTURE.search(c) or forms.get(one, one) in sat or any(repeats(c, d) for d, _ in clues):
                continue
            clues.append((c, round(p * 100)))
        if clues:
            out[w] = [x for c in clues[:3 if taught else 2] for x in c]
    layouts = LAYOUTS.read_text().split() if LAYOUTS.exists() else []
    OUT.write_text(json.dumps({"words": out, "names": sorted(names & out.keys()), "layouts": layouts},
                              ensure_ascii=False, separators=(",", ":")))
    print(f"bank: {len(out):,} words, {sum(w in corpus['sat'] for w in out):,} of them taught, {len(layouts)} layouts, "
          f"{OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
