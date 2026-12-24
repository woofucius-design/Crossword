"""
Editor-written clues for every answer the app actually shows.

Dictionary glosses made poor crossword clues no matter how they were ranked:
MORE -> "Hill", ENDORSEMENT -> "Same as Indorsement", and hundreds cut off
mid-sentence. The set of answers that reach a grid is small (thousands, not
the 100k pool), so each one gets a written clue and an editorial rating.

  python3 curate.py export --out DIR [--size 420]   answers still lacking a clue
  python3 curate.py check FILE.tsv --todo FILE.txt  validate one batch
  python3 curate.py stats

Curated files live in data/curated/*.tsv, tab-separated:

  ANSWER  RATING  CLUE  [DEFINITION  ALT_CLUE]

RATING  G  good entry, a student would know it or enjoy learning it
        W  weak: proper noun, abbreviation, foreign, crosswordese
        X  never use: vulgar, offensive, not a real word, unclueable
DEFINITION and ALT_CLUE are required for SAT words only.
"""
from __future__ import annotations

import argparse
import glob
import json
import re
import sys
from pathlib import Path

from morphology import clue_leaks

HERE = Path(__file__).parent
CURATED = HERE / "data" / "curated"
MAX_CLUE = 60
MAX_DEF = 100


def load_curated() -> dict[str, dict]:
    out: dict[str, dict] = {}
    for path in sorted(CURATED.glob("*.tsv")):
        for line in path.read_text().splitlines():
            if not line.strip():
                continue
            f = line.split("\t")
            row = {"rating": f[1], "clue": f[2] if len(f) > 2 else ""}
            if len(f) > 4:
                row["definition"], row["alt"] = f[3], f[4]
            out[f[0]] = row
    return out


def problems(line: str, is_sat: bool) -> list[str]:
    f = line.split("\t")
    if len(f) < 3:
        return ["needs at least 3 tab-separated fields"]
    ans, rating, clue = f[0], f[1], f[2]
    errs = []
    if rating not in ("G", "W", "X"):
        errs.append(f"bad rating {rating!r}")
    if rating == "X":
        return errs
    texts = [("clue", clue, MAX_CLUE)]
    if is_sat:
        if len(f) != 5:
            return errs + ["SAT word needs 5 fields (definition, alt clue)"]
        texts += [("alt", f[4], MAX_CLUE)]
        if not f[3] or len(f[3]) > MAX_DEF:
            errs.append(f"definition empty or over {MAX_DEF} chars")
        if f[4].strip().lower() == clue.strip().lower():
            errs.append("alt clue repeats the clue")
    for name, text, cap in texts:
        if not text.strip():
            errs.append(f"{name} is empty")
        if len(text) > cap:
            errs.append(f"{name} is {len(text)} chars (max {cap})")
        if text.endswith("...") or text.endswith("…"):
            errs.append(f"{name} is truncated")
        if clue_leaks(ans, text) or (
            len(ans) >= 4 and re.search(rf"\b{ans}", text, re.I)
        ):
            errs.append(f"{name} gives away the answer: {text!r}")
    return errs


def sat_set() -> set[str]:
    return {e["word"] for e in json.loads((HERE / "data/sat_words.json").read_text())}


def placed_answers() -> dict[str, str]:
    """answer -> current clue, over every puzzle that feeds the app."""
    out: dict[str, str] = {}
    for d in ("marquee_11x11", "marquee_15x15", "next_11x11", "next_15x15"):
        for p in glob.glob(str(HERE / "output" / d / "[0-9]*.json")):
            for w in json.loads(Path(p).read_text())["words"]:
                out.setdefault(w["answer"], w.get("clue", ""))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("export")
    e.add_argument("--out", required=True)
    e.add_argument("--size", type=int, default=420)
    c = sub.add_parser("check")
    c.add_argument("file")
    c.add_argument("--todo")
    sub.add_parser("stats")
    a = ap.parse_args()
    sat = sat_set()

    if a.cmd == "export":
        have = load_curated()
        todo = sorted((w, cl) for w, cl in placed_answers().items() if w not in have)
        out = Path(a.out)
        out.mkdir(parents=True, exist_ok=True)
        for i in range(0, len(todo), a.size):
            (out / f"{i // a.size:02d}.txt").write_text("".join(
                f"{w}{' *' if w in sat else ''}\t{cl}\n" for w, cl in todo[i:i + a.size]))
        print(f"{len(todo)} answers in {-(-len(todo) // a.size)} files")
    elif a.cmd == "check":
        lines = [l for l in Path(a.file).read_text().splitlines() if l.strip()]
        bad = 0
        for n, line in enumerate(lines, 1):
            for err in problems(line, line.split("\t")[0] in sat):
                bad += 1
                print(f"line {n} {line.split(chr(9))[0]}: {err}")
        if a.todo:
            want = {l.split("\t")[0].split(" ")[0] for l in Path(a.todo).read_text().splitlines() if l}
            got = [l.split("\t")[0] for l in lines]
            for w in sorted(want - set(got)):
                bad += 1; print(f"missing: {w}")
            for w in sorted(set(got) - want):
                bad += 1; print(f"not asked for: {w}")
            for w in sorted({w for w in got if got.count(w) > 1}):
                bad += 1; print(f"duplicate: {w}")
        print(f"{len(lines)} rows, {bad} problems")
        sys.exit(1 if bad else 0)
    else:
        cur = load_curated()
        import collections
        print(len(cur), collections.Counter(r["rating"] for r in cur.values()))


if __name__ == "__main__":
    main()
