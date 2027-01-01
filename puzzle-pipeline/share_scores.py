"""
Copies the scores of clues that free puzzles use, or that are in this repository anyway, from
private/cold.tsv to data/cold.tsv, which publish_puzzles.py goes by. Run it after measuring clues
or moving a puzzle out of private/. Clues only sold puzzles use stay private.

  python3 share_scores.py
"""
from __future__ import annotations

from tools import *  # noqa: F403
from tools import CURATED, HERE
from check_all import free
import private


def main() -> None:
    public = HERE / "data/cold.tsv"
    wanted = {(w, c) for _, p, _ in free() for w, c in shown(p).items() if c}
    wanted |= {(w, r["clue"]) for w, r in CURATED.items() if r.get("clue")}
    lines = [l for l in public.read_text().split("\n") if l]
    have = {tuple(l.split("\t")[:2]) for l in lines}
    new = [l for l in private.COLD.read_text().split("\n") if l and l[0] != "#"
           and (k := tuple(l.split("\t")[:2])) in wanted and k not in have]
    head = [l for l in lines if l.startswith("#")]
    public.write_text("\n".join(head + sorted(lines[len(head):] + new)) + "\n")
    print(f"{len(new)} scores copied")


if __name__ == "__main__":
    main()
