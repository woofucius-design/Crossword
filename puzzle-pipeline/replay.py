"""
Plays back a solve report: when each answer went in, and what was tried first.

  python3 replay.py REPORT.json
"""
import json
import re
import signal
import sys
from pathlib import Path


# Longer than this without a key and the player is probably away: it says nothing of the puzzle.
AWAY = 60


def active(trace: str) -> float:
    """Seconds spent solving, without the times they were away."""
    return sum(g for e in trace.split() if (g := int(re.match(r"\d+", e)[0]) / 10) <= AWAY)


def slots(g: str) -> dict[str, tuple[str, list[int]]]:
    n = 9 if len(g) in (45, 81) else round(len(g) ** 0.5)
    rows, out, num = len(g) // n, {}, 0
    for i, ch in enumerate(g):
        if ch == "#":
            continue
        r, c = divmod(i, n)
        across = (c == 0 or g[i - 1] == "#") and c < n - 1 and g[i + 1] != "#"
        down = (r == 0 or g[i - n] == "#") and r < rows - 1 and g[i + n] != "#"
        num += across or down
        for way, step, starts in (("A", 1, across), ("D", n, down)):
            if starts:
                cells, k = [], i
                while k < len(g) and g[k] != "#" and (way == "D" or k // n == r):
                    cells.append(k)
                    k += step
                out[f"{num}{way}"] = ("".join(g[x] for x in cells), cells)
    return out


def main() -> None:
    d = json.loads(Path(sys.argv[1]).read_text())
    d = d.get("data", d)
    s, t, grid, done, tried = slots(d["grid"]), 0.0, {}, {}, {a: [] for a in slots(d["grid"])}
    for e in d["trace"].split():
        m = re.match(r"(\d+)(.)(.*)", e)
        gap = int(m[1]) / 10
        away = gap > AWAY
        if not away:
            t += gap
        if away:
            print(f"  away {gap:.0f}s at {t:.0f}s, not counted, with {len(done)} of {len(s)} in")
        if m[2] == "~":
            continue
        if 30 < gap <= AWAY:
            print(f"  nothing for {gap:.0f}s from {t - gap:.0f}s, with {len(done)} of {len(s)} in")
        if m[2] == "?":
            tried[m[3]].append("?" + "".join(grid.get(x, ".") for x in s[m[3]][1]))
        elif m[2] in "adr":
            grid[int(m[3][:2], 36)] = m[3][2]
        elif m[2] == "x":
            grid.pop(int(m[3][:2], 36), None)
        else:
            print(f"  {t:.0f}s {m[2]} {m[3]}")
        for a, (w, cells) in s.items():
            now = "".join(grid.get(x, ".") for x in cells)
            if m[2] in "ad" and int(m[3][:2], 36) in cells and (m[2] == "a") == (a[-1] == "A") and "." not in now and now != w:
                tried[a].append(now)
            if now == w:
                done.setdefault(a, t)
            else:
                done.pop(a, None)
    print(f"{d['puzzle']} {d['difficulty']}: {active(d['trace']) / 60:.1f} min solving, {d['seconds'] / 60:.1f} by the clock, {d['hints']} hints, vocab first {d.get('vocabFirst', False)}, said {d.get('said')}")
    for a in sorted(s, key=lambda a: done.get(a, 9e9)):
        print(f"{done.get(a, 0) / 60:5.1f}m {a:4}{s[a][0]:13}{d['words'].get(s[a][0], ''):10} {' '.join(dict.fromkeys(tried[a]))}")


if __name__ == "__main__":
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)
    main()
