"""
Puts puzzles for sale into the shop's database (supabase/migrations/003_packs.sql).

  python3 upload_packs.py PACK.json...            check them and say what would go up
  python3 upload_packs.py PACK.json... --upload   do it

A pack file holds the puzzles of one difficulty and the words they bring, the way the
app takes them (ExtraPack in src/data/corpus.ts). They are never kept in this
repository, which is public. Uploading needs SUPABASE_URL and SUPABASE_SECRET_KEY in the
environment. The key can do anything to the database, so it goes nowhere else.

A new kind of pack starts off not for sale. Price and `on_sale` are set in the database
and never touched from here.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
ORDER = ["Easy", "Medium", "Hard", "Expert"]
CENTS = 299
# What the app looks up by the answer, and by the word it teaches.
BY_ANSWER = ["clues", "phrases", "forms", "fair", "levels"]
BY_WORD = ["sat", "levels", "related", "hooks", "like", "context", "use"]


def answers(g: str) -> list[str]:
    n = int(len(g) ** 0.5)
    lines = [g[i * n:i * n + n] for i in range(n)] + [g[i::n] for i in range(n)]
    return [w for line in lines for w in line.split("#") if len(w) > 1]


def rows(pack: dict) -> tuple[dict, list[dict]]:
    """One row for the kind of pack, and one for each puzzle with only its own words."""
    if pack.get("pools"):
        (pool,) = pack["pools"]
        key, name, puzzles, mix = pool["key"], pool["name"], pool["puzzles"], pool["mix"]
    else:
        # A single fixed pack is a pool with one pack in it.
        name, puzzles = pack["extra"]["name"].split()[0], pack["extra"]["puzzles"]
        sizes = [int(len(p["g"]) ** 0.5) for p in puzzles]
        mix = {str(n): sizes.count(n) for n in sorted(set(sizes))}
        key = f"{name.lower()}pack"
    assert name in ORDER, name
    # "expert-1" is on the app's own Expert shelf, so the puzzles of a pack can't be that.
    assert key.endswith("pack") and key.isalpha() and key.islower(), key
    seen, out = {}, []
    for i, p in enumerate(puzzles, 1):
        n = int(len(p["g"]) ** 0.5)
        seen[n] = seen.get(n, 0) + 1
        here = answers(p["g"])
        taught = set()
        for w in here:
            word = (pack.get("phrases") or {}).get(w, [None, None])[1] or (pack.get("forms") or {}).get(w) or w
            if word in pack["sat"]:
                taught.add(word)
        if lost := [t for t in p.get("v", {}).values() if t not in pack["sat"]]:
            raise SystemExit(f"{key}-{i} has no meaning for {lost}")
        taught |= set(p.get("v", {}).values())
        words = {k: {w: pack[k][w] for w in here if w in pack.get(k, {})} for k in BY_ANSWER}
        for k in BY_WORD:
            words[k] = words.get(k, {}) | {w: pack[k][w] for w in taught if w in pack.get(k, {})}
        said = {c.upper() for c in p.get("k", {}).values()} | {words["clues"].get(w, "").upper() for w in here}
        words["clueWords"] = {w: m for w, m in pack.get("clueWords", {}).items() if w in said}
        words["apart"] = {k: x for k, x in pack.get("apart", {}).items() if taught & set(k.split())}
        words["arcane"] = sorted(taught & set(pack.get("arcane", [])))
        missing = [w for w in here if w not in words["clues"] and w not in p.get("k", {})]
        if missing and not p.get("c"):
            raise SystemExit(f"{key}-{i} has no clue for {missing}")
        out.append({
            "id": f"{key}-{i}", "pool": key, "size": n, "words": sorted(taught),
            "data": {"level": name, "number": seen[n], "puzzle": p,
                     "words": {k: v for k, v in words.items() if v or k in ("clues", "sat")}},
        })
    row = {"key": key, "name": name, "mix": mix, "price_cents": CENTS, "position": ORDER.index(name)}
    return row, out


def call(path: str, body=None, prefer: str = ""):
    url, secret = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SECRET_KEY"]
    headers = {"apikey": secret, "Content-Type": "application/json", "Prefer": prefer}
    if secret.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {secret}"
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{url}/rest/v1/{path}", data, headers), timeout=60) as r:
            text = r.read()
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{path.split('?')[0]}: {e.code} {e.read().decode()[:300]}")
    return json.loads(text) if text else None


def main() -> None:
    files = [Path(a).resolve() for a in sys.argv[1:] if not a.startswith("--")]
    if not files:
        raise SystemExit(__doc__)
    for f in files:
        if HERE.parent in f.parents:
            raise SystemExit(f"{f} is inside the repository, which is public. Keep it elsewhere.")
    everything = [rows(json.loads(f.read_text())) for f in files]
    for pool, puzzles in everything:
        n = {int(k): v for k, v in pool["mix"].items()}
        packs = min(sum(p["size"] == s for p in puzzles) // k for s, k in n.items())
        print(f"{pool['name']}: {len(puzzles)} puzzles, {packs} {'pack' if packs == 1 else 'packs'} of {sum(n.values())}, "
              f"{len(set().union(*(p['words'] for p in puzzles)))} words, {len(json.dumps(puzzles)) // 1024} KB")
    if "--upload" not in sys.argv:
        print("Nothing uploaded. Add --upload to do it.")
        return
    for pool, puzzles in everything:
        # People have solved these by number, so a number never gets another grid.
        there = {r["id"]: r["g"] for r in call(f"pack_puzzles?pool=eq.{pool['key']}&select=id,g:data->puzzle->>g")}
        moved = [p["id"] for p in puzzles if there.get(p["id"], p["data"]["puzzle"]["g"]) != p["data"]["puzzle"]["g"]]
        if moved:
            raise SystemExit(f"Another grid already has the number of {', '.join(moved)}. New puzzles go at the end.")
        call("pack_pools?on_conflict=key", [pool], "resolution=ignore-duplicates,return=minimal")
        for i in range(0, len(puzzles), 20):
            call("pack_puzzles?on_conflict=id", puzzles[i:i + 20], "resolution=merge-duplicates,return=minimal")
        print(f"{pool['name']}: {sum(p['id'] not in there for p in puzzles)} new, {sum(p['id'] in there for p in puzzles)} updated")


if __name__ == "__main__":
    main()
