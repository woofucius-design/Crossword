"""
Fill-in-the-blank questions, like the SAT's Words in Context.

data/context/*.txt    WORD|part of speech|sentence with _ for the blank
data/context/choices.tsv   WORD<tab>wrong words that were checked not to fit
data/use/*.txt        WORD|sentence with _ for the word|WRONG,WRONG,... The sentence shows the word
                      in use without explaining it, for the question of what it means there. The
                      others are words whose meanings would make sense there too, and are wrong
data/typed.txt        words no puzzle can be built round, which a quiz has typed instead

  python3 context.py          picks wrong words for new sentences
  python3 context.py --check  lists problems

New wrong words are only candidates: have someone who can't see the answers say
which of them could fit, and take those out of choices.tsv.
"""
import json
import random
import re
import sys
from pathlib import Path

from curate import load_curated, load_extra, load_levels

HERE = Path(__file__).parent / "data/context"
CHOICES = HERE / "choices.tsv"
CORPUS = Path(__file__).parent.parent / "src/data/corpus.json"
CANDIDATES = 6
FEWEST = 3
COMMON = set("about after also another because being before from have into like made make more most often other over "
             "person people place quality something someone state than that their them these thing things this used very "
             "what when where which while with without especially".split())


def sentences() -> dict[str, tuple[str, str]]:
    out = {}
    for path in sorted(HERE.glob("*.txt")):
        for line in path.read_text().splitlines():
            word, pos, text = line.split("|")
            out[word] = (pos, text)
    return out


def choices() -> dict[str, list[str]]:
    rows = (line.split("\t") for line in CHOICES.read_text().splitlines()) if CHOICES.exists() else ()
    return {w: rest.split(",") for w, rest in rows}


def questions(words) -> dict[str, list[str]]:
    """{WORD: [sentence, wrong, wrong, wrong, ...]} for the words that have one."""
    text, wrong = sentences(), choices()
    return {w: [text[w][1], *wrong[w]] for w in sorted(words) if w in text and len(wrong.get(w, [])) >= FEWEST}


def in_use(words) -> dict[str, list[str]]:
    lines = (l for path in sorted((HERE.parent / "use").glob("*.txt")) for l in path.read_text().splitlines())
    rows = (l.split("|") for l in lines if l)
    text = {w: [s, *(x for x in wrong.split(",") if x in words)] for w, s, wrong in rows}
    return {w: text[w] for w in sorted(words) if w in text}


def typed() -> list[str]:
    return [l for l in (HERE.parent / "typed.txt").read_text().splitlines() if l and l[0] != "#"]


def article(word: str) -> str:
    """Whether it follows "a" or "an", by sound."""
    return "a" if re.match(r"[^AEIOU]|EU|UN[AI](?!N?T)|US", word) else "an"


def gist(text: str) -> set[str]:
    return {w[:5] for w in re.findall(r"[a-z]{4,}", text.lower()) if w not in COMMON}


def pick(word: str, text: dict, meaning: dict, levels: dict, near: list[set[str]]) -> list[str]:
    pos, sentence = text[word]
    after = re.search(r"\b(an?) _", sentence)
    about = gist(meaning[word])
    rng = random.Random(word)
    ok = [w for w in text
          # A word given up since has no level, and no place in a question.
          if w != word and w in levels and w in meaning and text[w][0] == pos and w[:4] != word[:4]
          and (not after or article(w) == after[1])
          and not any(word in g and w in g for g in near)
          and not about & gist(meaning[w])]
    rng.shuffle(ok)
    return sorted(ok, key=lambda w: abs(levels[w] - levels[word]) > 1)[:CANDIDATES]


def main():
    text, levels, have = sentences(), load_levels(), choices()
    if "--check" in sys.argv:
        print("too few choices:", [w for w in text if len(have.get(w, [])) < FEWEST])
        print("choices without a sentence:", [w for w in have if w not in text])
        return
    # Not only the words in the app now: puzzles come and go.
    meaning = {w: r["definition"] for w, r in load_curated().items() if "definition" in r}
    meaning |= {w: d[0] for w, d in load_extra().items()}
    meaning |= {w: d[0] for w, d in json.loads(CORPUS.read_text())["sat"].items()}
    near = [set(line.split()) for line in (HERE.parent / "synonyms.txt").read_text().splitlines()]
    new = [w for w in text if w not in have]
    for w in new:
        have[w] = pick(w, text, meaning, levels, near)
    CHOICES.write_text("".join(f"{w}\t{','.join(have[w])}\n" for w in text))
    print(f"{len(new)} new, {len(text)} in all")


if __name__ == "__main__":
    main()
