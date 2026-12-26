"""
Where a puzzle is hard, and how to make it hard evenly.

A puzzle is only as hard as what is left once the easy answers are in, so this
plays it the way people do: take the easiest answer next, given the letters its
crossings have already filled in, and note what each one took. Areas that stay
closed until the end are the hard ones, whatever the average says.

level() then gives trickier clues to answers in the easier areas until the
whole grid is about as hard as its hardest part. The words never change.
"""
from __future__ import annotations

# What an answer takes with no letters in, by how hard the word is (levels.txt).
WORD = {1: 1.0, 2: 1.5, 3: 2.5, 4: 4.0, 5: 5.5}
# What a clue adds: plain, playful, tricky.
CLUE = (0.0, 0.8, 1.6)


def slots(g: str) -> list[tuple[str, list[int]]]:
    """Every answer with its squares."""
    n = round(len(g) ** 0.5)
    out = []
    for d in (0, 1):
        for a in range(n):
            cells = [a * n + b if d == 0 else b * n + a for b in range(n)]
            b = 0
            while b < n:
                e = b
                while e < n and g[cells[e]] != "#":
                    e += 1
                if e > b:
                    out.append(("".join(g[c] for c in cells[b:e]), cells[b:e]))
                b = max(e, b + 1)
    return out


def play(all_slots: list, levels: dict[str, int], clue: dict[str, int]) -> dict[str, float]:
    """What each answer took when its turn came."""
    left = {w: cells for w, cells in all_slots}
    need = {w: WORD[levels[w]] + CLUE[clue.get(w, 0)] for w in left}
    known: set[int] = set()
    took = {}
    while left:
        def now(w: str) -> float:
            f = sum(c in known for c in left[w]) / len(left[w])
            return need[w] * (1 - f) ** 0.7
        w = min(left, key=now)
        took[w] = now(w)
        known |= set(left.pop(w))
    return took


def areas(all_slots: list, took: dict[str, float], n: int) -> dict[tuple[int, int], float]:
    """Difficulty of each part of the grid: the mean over a sliding window of
    about a quarter of it, each square counting the answers that cross there."""
    at: dict[int, list[float]] = {}
    for w, cells in all_slots:
        for c in cells:
            at.setdefault(c, []).append(took[w])
    size = 5 if n <= 11 else 6
    out = {}
    for r in range(n - size + 1):
        for c in range(n - size + 1):
            inside = [sum(at[k]) / 2 for i in range(size) for j in range(size)
                      if (k := (r + i) * n + c + j) in at]
            out[r, c] = sum(inside) / len(inside)
    return out


# How close to the hardest area every other one should come.
EVEN = 0.9

# Every area keeps an answer no harder than this. One tester spent six minutes
# in a corner without one: a way in makes the difference between stuck and hard.
WAY_IN = 1.9


def level(g: str, levels: dict[str, int], options: dict[str, set[int]], target: float,
          start: dict[str, int] | None = None, way_in: bool = True) -> dict[str, int]:
    """Chooses clues for answers in the easier areas until each is about as hard
    as `target`. `options` is the kinds of clue on hand for each answer, 1 for
    playful and 2 for tricky; `start` is any already settled. May fall short
    when there aren't enough clues to choose from. Without `way_in` an area may
    end up with nothing easy in it, as on the Expert shelf."""
    n = round(len(g) ** 0.5)
    all_slots = slots(g)
    size = 5 if n <= 11 else 6
    clue = dict(start or {})

    windows = [{(r + i) * n + c + j for i in range(size) for j in range(size)}
               for r in range(n - size + 1) for c in range(n - size + 1)]
    cells_of = dict(all_slots)
    # The areas each answer has a real part in.
    within = {w: [i for i, a in enumerate(windows) if len(a & set(cells)) >= min(3, len(cells))]
              for w, cells in all_slots}

    def need(w: str, kind: int) -> float:
        return WORD[levels[w]] + CLUE[kind]

    def only_way_in(w: str, kind: int) -> bool:
        if not way_in or need(w, clue.get(w, 0)) > WAY_IN or need(w, kind) <= WAY_IN:
            return False
        others = [set(within[x]) for x in cells_of if x != w and need(x, clue.get(x, 0)) <= WAY_IN]
        return any(not any(i in o for o in others) for i in within[w])

    def harder(w: str) -> int | None:
        kinds = [k for k in options.get(w, ()) if k > clue.get(w, 0) and not only_way_in(w, k)]
        return min(kinds, default=None)

    while True:
        by_area = areas(all_slots, play(all_slots, levels, clue), n)
        # The easiest area first; if nothing in it can change, the next one.
        for (r, c), hard in sorted(by_area.items(), key=lambda x: x[1]):
            if hard >= EVEN * target:
                return clue
            window = {(r + i) * n + c + j for i in range(size) for j in range(size)}
            # Whichever answer has most of itself in the area, plain ones first.
            can = [(sum(k in window for k in cells) * (2 - clue.get(w, 0)), w)
                   for w, cells in all_slots if harder(w) and window & set(cells)]
            if can:
                w = max(can)[1]
                clue[w] = harder(w)
                break
        else:
            return clue


def spread_of(g: str, levels: dict[str, int], clue: dict[str, int] | None = None) -> list[float]:
    """The difficulty of every area, easiest first."""
    s = slots(g)
    n = round(len(g) ** 0.5)
    return sorted(areas(s, play(s, levels, clue or {}), n).values())


def pockets(g: str) -> list[list[str]]:
    """The answers in each corner that is nearly closed off, where the rest of
    the grid can't help."""
    n = round(len(g) ** 0.5)
    all_slots = slots(g)
    out = []
    for h in range(4, 7):
        for w in range(4, 7):
            for r0 in (0, n - h):
                for c0 in (0, n - w):
                    box = {r * n + c for r in range(r0, r0 + h) for c in range(c0, c0 + w)
                           if g[r * n + c] != "#"}
                    doors = sum((a in box) != (b in box) for _, cells in all_slots
                                for a, b in zip(cells, cells[1:]))
                    inside = [x for x, cells in all_slots
                              if len(cells) > 2 and len(box & set(cells)) >= max(3, len(cells) - 1)]
                    if 12 <= len(box) <= 26 and doors <= 5 and len(inside) >= 6:
                        out.append(inside)
    return out


# Letters a plain answer needs to be a way in. POT was the only one in a corner
# that held a tester up for three minutes.
HELPFUL = 4


def open_up(g: str, levels: dict[str, int], clue: dict[str, int]) -> list[str]:
    """Gives every closed-off corner one well-known answer with its plain clue, and
    returns the answers changed. A tester spent seven minutes on the last
    fourteen squares of a puzzle, in a corner whose easiest clue was playful."""
    changed: list[str] = []
    # Corners overlap, so each time take the answer that opens the most of them.
    while shut := [set(easy) for inside in pockets(g)
                   if (easy := [w for w in inside if levels[w] <= 2 and len(w) >= HELPFUL])
                   and all(clue.get(w) for w in easy)]:
        w = max(set().union(*shut), key=lambda x: (sum(x in c for c in shut), len(x), clue[x], x))
        del clue[w]
        changed.append(w)
    return changed
