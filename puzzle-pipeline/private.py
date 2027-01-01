"""
The puzzles that are sold, and all that goes with them, kept out of this repository, which is
public. They live in puzzle-pipeline/private/, which git ignores:

  pools/easy.json ...   the puzzles of each pool, in the order they are numbered
  cold.tsv              every measured clue, those only in packs included
  use.txt, context.txt, choices.tsv, hints.txt     as in data/, for words only packs teach
  stories.txt           the stories of those puzzles
  spare.jsonl           grids made and not used yet
  topic_sample.json     puzzles the preview offers to try, as a pack

Nothing here is backed up by git. The private preview carries a copy, pack-source.json:

  python3 private.py --from pack-source.json     puts the folder back
  python3 private.py --to pack-source.json       adds it to that file
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).parent
FOLDER = Path(os.environ.get("DEXWORD_PRIVATE", HERE / "private"))
COLD = FOLDER / "cold.tsv"
LEVELS = ("easy", "medium", "hard", "expert")
FILES = ("cold.tsv", "use.txt", "context.txt", "choices.tsv", "hints.txt", "stories.txt", "spare.jsonl", "topic_sample.json",
         *(f"pools/{k}.json" for k in LEVELS))


def lines(name: str) -> list[str]:
    path = FOLDER / name
    return [l for l in path.read_text().splitlines() if l and l[0] != "#"] if path.exists() else []


def pool(level: str) -> list[dict]:
    path = FOLDER / f"pools/{level}.json"
    return json.loads(path.read_text()) if path.exists() else []


def save_pool(level: str, puzzles: list[dict]) -> None:
    path = FOLDER / f"pools/{level}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("[\n" + ",\n".join(json.dumps(p) for p in puzzles) + "\n]\n")


def main() -> None:
    if len(sys.argv) != 3 or sys.argv[1] not in ("--from", "--to"):
        raise SystemExit(__doc__)
    path = Path(sys.argv[2])
    source = json.loads(path.read_text()) if path.exists() else {}
    if sys.argv[1] == "--from":
        for name, text in source["private"].items():
            (FOLDER / name).parent.mkdir(parents=True, exist_ok=True)
            (FOLDER / name).write_text(text)
    else:
        if HERE.parent.resolve() in path.resolve().parents:
            raise SystemExit("that would put it in the repository, which is public")
        source["private"] = {name: (FOLDER / name).read_text() for name in FILES if (FOLDER / name).exists()}
        path.write_text(json.dumps(source, ensure_ascii=False))
    print(", ".join(f"{n} {len(t) // 1024} KB" for n, t in source["private"].items()))


if __name__ == "__main__":
    main()
