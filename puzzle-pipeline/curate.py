"""
Editor-written clues for every answer the app actually shows.

Dictionary glosses made poor crossword clues no matter how they were ranked:
MORE -> "Hill", ENDORSEMENT -> "Same as Indorsement", and hundreds cut off
mid-sentence. The set of answers that reach a grid is small (thousands, not
the 100k pool), so each one gets a written clue and an editorial rating.

  python3 curate.py export WORDS.txt --out DIR      batches of words still lacking a clue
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
import json
import re
import sys
from pathlib import Path

from morphology import clue_leaks

from fills import load_fills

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
    # What is weak is either fair, bad or not to be used. See fills.py.
    bad, banned = load_fills()
    for w in bad & out.keys():
        out[w]["rating"] = "B"
    for w in banned & out.keys():
        out[w]["rating"] = "X"
    for w in load_drafts():
        out.setdefault(w, {"rating": "G", "clue": "", "draft": True})
    vocab = load_extra()
    for w, (definition, alt) in vocab.items():
        if w in out:
            out[w].update(definition=definition, alt=alt)
    for w, (clue, definition, alt, _) in load_arcane().items():
        out[w] = {"rating": "G", "clue": clue, "definition": definition, "alt": alt}
    # No word that is taught is weak.
    for w in sat_set() & out.keys():
        if out[w]["rating"] in "WB" and "definition" in out[w]:
            out[w]["rating"] = "G"
    # Phrases join the list as answers whose clue is the SAT word they mean.
    for display, word in load_phrases():
        definition = out[word]["definition"] if "definition" in out.get(word, {}) else vocab[word][0]
        out[display.replace(" ", "")] = {
            "rating": "G", "clue": word.capitalize(), "phrase": display, "teaches": word,
            "definition": definition, "alt": definition,
        }
    return out


def load_extra() -> dict[str, tuple[str, str]]:
    """SAT words missing from the source list: {word: (definition, alt clue)}."""
    rows = (HERE / "data/extra_sat.tsv").read_text().splitlines()
    return {w: (d, a) for w, d, a in (r.split("\t") for r in rows)}


def load_arcane() -> dict[str, tuple[str, str, str, str]]:
    """Words beyond the SAT: {word: (clue, definition, alt clue, Expert clue)}."""
    rows = (HERE / "data/arcane.tsv").read_text().splitlines()
    return {w: tuple(rest) for w, *rest in (r.split("	") for r in rows if r[0] != "#")}


ENDINGS = ("S", "ES", "D", "ED", "ING", "IES", "IED", "R", "ER", "EST", "LY")


def roots(w: str) -> set[str]:
    """What an answer could be a plural, tense or the like of, by its spelling."""
    out = set()
    for end in ENDINGS:
        if w.endswith(end) and len(w) - len(end) >= 3:
            b = w[:-len(end)]
            out |= {b, b + "E"}
            if end in ("IES", "IED"):
                out.add(b + "Y")
            if len(b) > 3 and b[-1] == b[-2]:
                out.add(b[:-1])
    return out - {w}


def load_drafts() -> dict[str, str]:
    """{ERODING: ERODE}: endings of vocabulary that a grid may use before they have a clue. The
    clue is written, in data/curated, once one is in a puzzle we want."""
    path, out = HERE / "data/inflections.tsv", {}
    for line in path.read_text().splitlines() if path.exists() else ():
        if line and line[0] != "#":
            base, forms = line.split("\t")
            out |= {f: base for f in forms.split()}
    gone = set(dropped())
    return {w: base for w, base in out.items() if base not in gone}


def load_forms() -> tuple[dict[str, str], set[str]]:
    """{ABATED: ABATE}, and answers that only look like a form of an SAT word."""
    forms: dict[str, str] = {}
    unrelated: set[str] = set()
    rest = False
    for line in (HERE / "data/forms.txt").read_text().splitlines():
        if line == "[not]":
            rest = True
        elif line and not line.startswith("#"):
            first, *more = line.split()
            if rest:
                unrelated |= {first, *more}
            else:
                forms |= {f: first for f in more}
    for w, base in load_drafts().items():
        if w not in unrelated:
            forms.setdefault(w, base)
    # DEPTHS taught DEPTH only while DEPTH was taught.
    gone = set(dropped())
    return {w: base for w, base in forms.items() if base not in gone}, unrelated | {w for w, base in forms.items() if base in gone}


def load_related() -> list[list[str]]:
    """Groups of SAT words where knowing one mostly means knowing the others."""
    return [line.split() for line in (HERE / "data/related.txt").read_text().splitlines()
            if line and not line.startswith("#")]


def load_like() -> dict[str, list[str]]:
    """{LAMENT: [mourn, regret]}: everyday words for the vocabulary, two at most. Those it can
    clue come first, as they have been checked and measured."""
    out: dict[str, list[str]] = {}
    sat, rows = sat_set(), [l.split("\t") for f in ("pairs.tsv", "like.tsv") if (HERE / "data" / f).exists()
                            for l in (HERE / "data" / f).read_text().splitlines() if l and l[0] != "#"]
    forms = load_forms()[0]
    for vocab, words in rows:
        # Another word we teach is no everyday one. See data/apart.tsv.
        easy = [w.strip().lower() for w in (words.split(",") if words.islower() else words.split())]
        out.setdefault(vocab, []).extend(w for w in easy if forms.get(w.upper(), w.upper()) not in sat)
    return {v: w[:2] for v, w in out.items() if w and v in sat}


def load_apart() -> dict[tuple[str, str], str]:
    """{(LACONIC, TERSE): what sets two close words apart}"""
    path, sat = HERE / "data/apart.tsv", sat_set()
    rows = (l.split("\t") for l in path.read_text().splitlines() if l and l[0] != "#") if path.exists() else ()
    return {(a, b): note for a, b, note in rows if a in sat and b in sat}


def load_hooks() -> dict[str, list[str]]:
    """{ERODE: [rodent, how the two connect]}"""
    rows = (HERE / "data/hooks.txt").read_text().splitlines()
    return {w: rest for w, *rest in (r.split("|") for r in rows if r[0] != "#")}


def load_scenes() -> dict[str, set[str]]:
    """{TRIAL: {SLANDER, RECUSE, ...}}: words that go together because one story could use them,
    not because they mean alike."""
    path, out = HERE / "data/scenes.txt", {}
    for line in path.read_text().splitlines() if path.exists() else ():
        if line and line[0] != "#":
            scene, words = line.split(":")
            out[scene] = set(words.split())
    return out


def load_inflected() -> dict[tuple[str, str], str]:
    """{(LAUGHED, CHORTLE): "Chortled"}: pairs whose clue isn't the word as it is taught."""
    path = HERE / "data/pairs_inflected.tsv"
    rows = (l.split("\t") for l in path.read_text().splitlines() if l and l[0] != "#") if path.exists() else ()
    return {(answer, vocab): clue for answer, vocab, clue in rows}


def load_pairs() -> dict[str, list[str]]:
    """{ANSWER: the vocabulary that can be its whole clue, best first}. AGILE for "Nimble": see
    data/pairs.tsv."""
    out: dict[str, list[str]] = {}
    taught = sat_set()  # a word no longer taught can't be a clue
    path = HERE / "data/pairs.tsv"
    for line in path.read_text().splitlines() if path.exists() else ():
        if line and line[0] != "#":
            vocab, answers = line.split("\t")
            for w in answers.split() if vocab in taught else ():
                out.setdefault(w, []).append(vocab)
    for answer, vocab in load_inflected():
        if vocab in taught:
            out.setdefault(answer, []).append(vocab)
    return out


def load_phrases() -> list[tuple[str, str]]:
    """(phrase, SAT word that means it)."""
    return [tuple(x.strip() for x in line.split("|"))
            for line in (HERE / "data/phrases.txt").read_text().splitlines()
            if "|" in line and not line.startswith("#")]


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
        elif clue_leaks(ans, f[3]):
            errs.append(f"definition uses the word itself: {f[3]!r}")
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


def load_expert() -> dict[str, str]:
    """Second, trickier clues for Expert mode, for the words that have one."""
    out = {}
    for f in sorted((HERE / "data/expert").glob("*.tsv")):
        for line in f.read_text().splitlines():
            ans, clue = line.split("\t")
            out[ans] = clue
    out |= {w: r[3] for w, r in load_arcane().items()}
    # A phrase keeps its SAT word: that is the point of it, and with no word
    # count shown it is hard enough.
    for display, word in load_phrases():
        out.setdefault(display.replace(" ", ""), word.capitalize())
    return out


def load_levels() -> dict[str, int]:
    """How hard each answer is, 1 to 5, as judged in data/levels.txt. A phrase is
    as hard as the SAT word that clues it."""
    listed, level = {}, 0
    for line in (HERE / "data/levels.txt").read_text().splitlines():
        if line.startswith("["):
            level = int(line[1])
        elif line and line[0] != "#":
            listed |= {w: level for w in line.split()}
    listed = {w: 5 for w in load_arcane()} | listed
    # Words that no longer count are as hard to come up with as they were.
    cur, sat = load_curated(), sat_set() | set(dropped())
    out = {w: listed.get(w, 2 if w in sat else 1) for w in cur.keys() | sat}
    return out | {w: max(2, listed.get(r["teaches"], 2)) for w, r in cur.items() if "phrase" in r}


def load_lively() -> dict[str, str]:
    """Playful clues for everyday words, used more as the week goes on."""
    return dict(line.split("\t") for f in sorted((HERE / "data/lively").glob("*.tsv"))
                for line in f.read_text().splitlines())


def expert_problems(ans: str, clue: str, plain: str) -> list[str]:
    errs = [e for e in problems(f"{ans}\tG\t{clue}", False)]
    if clue.lower() == plain.lower():
        errs.append("expert clue is the same as the standard one")
    return errs


def sat_set() -> set[str]:
    """The words taught: the source list minus everyday words, and those added since."""
    everyday = {
        w for line in (HERE / "data/not_sat.txt").read_text().splitlines()
        if not line.startswith("#") for w in line.split()
    }
    words = json.loads((HERE / "data/sat_words.json").read_text())
    phrases = {p.replace(" ", "") for p, _ in load_phrases()}
    return ({e["word"] for e in words} | set(load_extra())) - everyday | set(load_arcane()) | phrases


def dropped() -> list[str]:
    """Words that were taught once: the last part of data/not_sat.txt."""
    part = (HERE / "data/not_sat.txt").read_text().split("# Once taught.")[1]
    return sorted(w for line in part.splitlines()[1:] if not line.startswith("#") for w in line.split())


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("export")
    e.add_argument("words", help="one candidate answer per line")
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
        words = {w.strip().upper() for w in Path(a.words).read_text().split()}
        todo = sorted(words - set(have))
        out = Path(a.out)
        out.mkdir(parents=True, exist_ok=True)
        for i in range(0, len(todo), a.size):
            (out / f"{i // a.size:02d}.txt").write_text("".join(
                f"{w}{' *' if w in sat else ''}\n" for w in todo[i:i + a.size]))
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
