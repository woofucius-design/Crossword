"""
Grids for puzzles built on the device round a long word.

  python3 layouts_long.py    writes data/layouts_8.txt and data/layouts_wide.txt

layouts_wide.txt is five rows with one word of 9 to 17 letters right across the middle, one
"WIDTH pattern" a line. Every word down is short, so nearly any long word can go in. They
need their black squares: open ones stack five whole words on each other, and nothing fits.
layouts_8.txt is 9 by 9 like layouts_9.txt, but with two places for a word of eight letters.
"""
import itertools
from pathlib import Path

DATA = Path(__file__).parent / "data"
ROWS = 5
KEEP = 60


def lengths(line: str) -> list[int]:
    return [len(x) for x in line.split("#") if x]


def block(rows: list[str], h: int, w: int) -> bool:
    """Whether it has a solid patch of black this big."""
    return any(all(rows[r + i][c + j] == "#" for i in range(h) for j in range(w))
               for r in range(len(rows) - h + 1) for c in range(len(rows[0]) - w + 1))


def wide(width: int) -> list[str]:
    turned = {".....": ".....", "#...#": "#...#", "...##": "##...", "##...": "...##"}
    found = []
    for half in itertools.product(turned, repeat=width // 2):
        for mid in ([".....", "#...#"] if width % 2 else [None]):
            cols = [*half, *([mid] if mid else []), *(turned[c] for c in reversed(half))]
            rows = ["".join(c[r] for c in cols) for r in range(ROWS)]
            across = [n for r, row in enumerate(rows) if r != ROWS // 2 for n in lengths(row)]
            black = "".join(rows).count("#") / (ROWS * width)
            if not across or min(across) < 3 or max(across) > 6 or not 0.14 <= black <= 0.40 or block(rows, 2, 4):
                continue
            # Long words down are the hard part, then long words across.
            found.append((cols.count(".....") * 2 + max(across), black, "".join(rows)))
    return [g for *_, g in sorted(found)[:KEEP]]


def eights() -> list[str]:
    row = ["".join("#" if m >> i & 1 else "." for i in range(9)) for m in range(512)]
    short = [r for r in row if lengths(r) and min(lengths(r)) >= 3 and max(lengths(r)) <= 6]
    long = ["#........", "........#"]
    found = []

    def fits(rows: list[str], whole: bool) -> bool:
        for c in range(9):
            runs = "".join(r[c] for r in rows).split("#")
            if any(0 < len(x) < 3 or len(x) > 7 for x in (runs if whole else runs[:-1])):
                return False
        return True

    def grow(rows: list[str], mid: str, has: bool) -> None:
        if len(rows) == 4:
            grid = rows + [mid] + [r[::-1] for r in reversed(rows)]
            if has and fits(grid, True) and not block(grid, 2, 2) and joined("".join(grid)):
                found.append("".join(grid))
            return
        for r in short + ([] if has else long):
            if fits(rows + [r], False):
                grow(rows + [r], mid, has or r in long)

    for mid in short:
        if mid == mid[::-1]:
            grow([], mid, False)
    return sorted(set(found))


def joined(grid: str) -> bool:
    cells = {i for i, ch in enumerate(grid) if ch == "."}
    todo, seen = [min(cells)], {min(cells)}
    while todo:
        r, c = divmod(todo.pop(), 9)
        for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            i = y * 9 + x
            if 0 <= y < 9 and 0 <= x < 9 and i in cells and i not in seen:
                seen.add(i)
                todo.append(i)
    return seen == cells


if __name__ == "__main__":
    eight = eights()
    (DATA / "layouts_8.txt").write_text("\n".join(eight) + "\n")
    by = {w: wide(w) for w in range(9, 18)}
    (DATA / "layouts_wide.txt").write_text("".join(f"{w} {g}\n" for w, gs in by.items() for g in gs))
    print(len(eight), "with eights; wide:", {w: len(g) for w, g in by.items()})
