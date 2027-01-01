"""
Writes the pools of puzzles that packs are dealt from, as the app and the server take them.

  python3 pack_pools.py OUTDIR

OUTDIR gets easy.json and so on, for upload_packs.py, and two SQL files that do the same when
pasted into Supabase. It has to be outside the repository, which is public. The puzzles come
from private/ (private.py). Nothing is written if one of them breaks a rule. Weak answers and
poor crossings are only listed: puzzles made before those rules stay until they are done again.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import context
from curate import load_apart, load_hooks, load_like, load_related
from publish_puzzles import told_wrong, BETTER, alt_of, clue_words, fair_answers, meaning_of, packed, repeats, usual_hint
from tools import *  # noqa: F403
from tools import ARCANE, BANK, CURATED, FORMS, LEVELS, MEASURED, PLAIN, SAT
from upload_packs import CENTS, rows

MIX = {"9": 1, "11": 4, "15": 1}
FILES = {"dexword-one-pack-2-easy-hard-expert.sql": ("easy", "hard", "expert"), "dexword-one-pack-3-medium.sql": ("medium",)}


def hints(p: dict, own: dict[str, str]) -> dict[str, str]:
    """A second clue for each answer whose usual one is no help: its clue over again, or hardly
    easier when the clue is hard."""
    out, inside = {}, set(shown(p)) - PLAIN
    tells = lambda c: {t.upper() for t in re.findall("[A-Za-z]+", c)} & inside  # noqa: E731
    for w, c in shown(p).items():
        if not c or w in p.get("v", {}) or (w, c) in BETTER:
            continue
        usual = usual_hint(p, w, None)
        now = MEASURED.get((w, c), (0.5,))[0]
        then = MEASURED.get((w, usual), (None,))[0] if usual else None
        if not usual or not (repeats(c, usual) or (now < 0.7 and then is not None and then < now + 0.1)):
            continue
        better = sorted(((v, x) for x, v in BANK.get(w, {}).items() if x != c and not repeats(c, x) and not tells(x)), reverse=True)
        if better and better[0][0] >= max(0.5, now + 0.05):
            out[w] = better[0][1]
        elif repeats(c, usual):
            if w in own and not repeats(c, own[w]) and not tells(own[w]):
                out[w] = own[w]
            else:
                print(f"poor hint for {w}: {c} / {usual}")
    return out


def pool(name: str, puzzles: list[dict]) -> dict:
    """One pool with every word in it, in the shape of the app's own corpus."""
    own = dict(l.split("\t") for l in private.lines("hints.txt"))
    sentence = {w: t for w, (_, t) in context.sentences().items()}
    for line in private.lines("context.txt"):
        w, _, text = line.split("|")
        sentence.setdefault(w, text)
    wrong = {w: c.split(",") for w, c in (l.split("\t") for l in private.lines("choices.tsv"))} | context.choices()
    use = {w: [s, *(x for x in c.split(",") if x)] for w, s, c in (l.split("|") for l in private.lines("use.txt"))} \
        | context.in_use(set(CURATED) | SAT)
    fair, hooks, cur, forms = fair_answers(), load_hooks(), CURATED, FORMS

    ready = []
    for p in puzzles:
        z = packed(p)
        if h := hints(p, own):
            z["h"] = dict(sorted({**z.get("h", {}), **h}.items()))
        ready.append(z)
    words = sorted({w for p in puzzles for w in answers(p["g"], side(p))})
    # Some are only the clue to an everyday word: ARTFUL, for SLY.
    taught = {forms.get(w, cur[w].get("teaches") or w) for w in words} & SAT | {t for p in puzzles for t in p.get("v", {}).values()}
    if none := [w for w in sorted(taught) if w not in sentence or w not in use]:
        print(f"{name}: no sentence for {none}")
    return {
        "pools": [{"key": f"{name}pack", "name": name.capitalize(), "mix": MIX, "gift": True, "puzzles": ready}],
        "clues": {w: cur[w]["clue"] for w in words},
        "sat": {w: [meaning_of(w, cur), alt_of(w, cur)] for w in sorted(taught)},
        "phrases": {w: [cur[w]["phrase"], cur[w]["teaches"]] for w in words if "phrase" in cur[w]},
        "forms": {w: forms[w] for w in words if w in forms},
        "related": {w: [x for x in g if x != w] for g in load_related() for w in g if w in taught},
        "levels": {w: LEVELS[w] for w in sorted({*words, *taught}) if LEVELS.get(w, 1) > 2},
        "arcane": sorted(taught & set(ARCANE)),
        "fair": {w: fair[w] for w in words if w in fair and w in SAT},
        "hooks": {w: hooks[w] for w in sorted(taught) if w in hooks},
        "like": {w: x for w, x in sorted(load_like().items()) if w in taught},
        # One of the two may be a word of the app, or of another pack.
        "apart": {f"{a} {b}": x for (a, b), x in sorted(load_apart().items()) if a in taught or b in taught},
        "clueWords": clue_words(puzzles, [], {}),
        "use": {w: use[w] for w in sorted(taught) if w in use},
        "context": {w: [sentence[w], *wrong[w]] for w in sorted(taught) if w in sentence and len(wrong.get(w, [])) >= context.FEWEST},
    }


def sql(names: tuple[str, ...], step: int, packs: dict[str, dict]) -> str:
    def quoted(x) -> str:
        return "$dexword$" + json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "$dexword$::jsonb"
    out = [f"-- DEXWORD free pack, step {step} of 3: {', '.join(n.capitalize() for n in names)} puzzles.\n"
           "-- PRIVATE: these are the puzzles and answers you will sell. Safe to run more than once.\n\nbegin;\n"]
    for n in names:
        row, puzzles = rows(packs[n])
        out.append("insert into public.pack_pools (key, name, mix, price_cents, position)\n"
                   f"select key, name, mix, price_cents, position from jsonb_to_record({quoted(row)})\n"
                   "  as x(key text, name text, mix jsonb, price_cents integer, position integer)\non conflict (key) do nothing;\n"
                   f"-- Packs were 12 puzzles for $2.99 before (006_packs_of_six.sql).\n"
                   f"update public.pack_pools set mix = '{json.dumps(MIX)}', price_cents = {CENTS}\n"
                   f"where key = '{row['key']}' and mix = '{{\"9\": 2, \"11\": 8, \"15\": 2}}';\n")
        for i in range(0, len(puzzles), 12):
            out.append("insert into public.pack_puzzles (id, pool, size, words, data)\n"
                       f"select id, pool, size, words, data from jsonb_to_recordset({quoted(puzzles[i:i + 12])})\n"
                       "  as x(id text, pool text, size integer, words text[], data jsonb)\n"
                       "on conflict (id) do update set size = excluded.size, words = excluded.words, data = excluded.data;\n")
        out.append(f"-- One of the kinds testers can choose.\nupdate public.pack_pools set gift = true where key = '{row['key']}';\n")
    return "\n".join([*out, "commit;\n\nselect p.name as pack, count(z.id) as puzzles, p.gift as free_to_choose, p.on_sale as for_sale\n"
                      "from public.pack_pools p left join public.pack_puzzles z on z.pool = p.key "
                      "group by p.key, p.name, p.gift, p.on_sale, p.position order by p.position;\n"])


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    folder = Path(sys.argv[1]).resolve()
    if HERE.parent in folder.parents:
        raise SystemExit("inside the repository, which is public")
    folder.mkdir(parents=True, exist_ok=True)
    packs, broken = {}, []
    for level, name in enumerate(private.LEVELS, 1):
        puzzles = private.pool(name)
        for i, p in enumerate(puzzles, 1):
            weak = fill_problems(p, level) + [f"{w} is banned" for w in answers(p["g"], side(p)) if CURATED[w]["rating"] == "X"]
            wrong = [e for e in problems(p, level) if e not in weak]
            # A crossing few get is a poor one, not a mistake.
            weak += [e for e in wrong if "few get either" in e]
            broken += [f"{name} {i}: {e}" for e in wrong if e not in weak]
            broken += [f"{name} {i}: {e}" for e in told_wrong(p)]
            if weak:
                print(f"{name} {i} has {'; '.join(weak)}")
        packs[name] = pool(name, puzzles)
    if broken:
        raise SystemExit("nothing written:\n  " + "\n  ".join(broken))
    for name, pack in packs.items():
        (folder / f"{name}.json").write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")))
    for step, (file, names) in enumerate(FILES.items(), 2):
        (folder / file).write_text(sql(names, step, packs))
    print(f"{sum(len(p['pools'][0]['puzzles']) for p in packs.values())} puzzles written to {folder}")


if __name__ == "__main__":
    main()
