"""
Generates every app icon / splash asset from one vector-ish definition,
so the brand mark lives in version control as code rather than as opaque
binaries.

The mark: DEX down and XWORD across, sharing a gold X, so that the name is a
crossword. Where it has to be small, only the middle of that: DEX with blank squares
either side of the X. src/components/Logo.tsx draws the same thing in the app.

  python3 scripts/gen_assets.py

Outputs to assets/:
  icon.png              1024  iOS + fallback app icon (opaque navy)
  adaptive-icon.png     1024  Android adaptive FOREGROUND (transparent,
                              art kept inside the 66% mask safe zone)
  monochrome-icon.png   1024  Android 13+ themed icon (white silhouette)
  splash-icon.png       1024  expo-splash-screen mark (transparent)
  notification-icon.png   96  Android status-bar icon (white silhouette)
  favicon.png             48  web
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"

# Palette mirrors src/theme/tokens.ts
NAVY = (13, 27, 42, 255)        # colors.bg        #0D1B2A
CREAM = (248, 245, 238, 255)    # colors.cellBg    #F8F5EE
GOLD = (255, 229, 102, 255)     # the gold button, #FFE566...
AMBER = (245, 166, 35, 255)     # ...to #F5A623
INDIGO = (52, 56, 140, 255)
INK = (17, 17, 17, 255)
WHITE = (255, 255, 255, 255)
FONT = ROOT / "node_modules/@expo-google-fonts/space-grotesk/SpaceGrotesk_700Bold.ttf"

# A letter, a blank square, or a space for no square at all.
FULL = ["D    ", "E    ", "XWORD"]
MARK = [" D ", " E ", ".X."]

SS = 4  # supersample factor for antialiasing


def slope(size: int, a: tuple, b: tuple) -> Image.Image:
    """A diagonal gradient from the top left to the bottom right."""
    ramp = Image.linear_gradient("L").resize((size, size))
    across = Image.blend(ramp, ramp.rotate(90), 0.5)
    return Image.composite(Image.new("RGBA", (size, size), b), Image.new("RGBA", (size, size), a), across)


def draw_mark(size: int, rows: list[str], *, width: float, background=None, plain=False) -> Image.Image:
    """The mark on a square canvas, its width a fraction of it. `plain` is a white
    silhouette with the letters cut out, for places that take only a shape."""
    S = size * SS
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0)) if background is None else background.resize((S, S))
    cols = len(rows[0])
    cell = S * width / (cols + (cols - 1) * 0.08)
    step = cell * 1.08
    x0 = (S - S * width) / 2
    y0 = (S - (step * (len(rows) - 1) + cell)) / 2
    font = ImageFont.truetype(str(FONT), int(cell * 0.7))
    for r, row in enumerate(rows):
        for c, ch in enumerate(row):
            if ch == " ":
                continue
            n = round(cell)
            shape = Image.new("L", (n, n), 0)
            ImageDraw.Draw(shape).rounded_rectangle([0, 0, n - 1, n - 1], radius=n * 0.14, fill=255)
            tile = Image.new("RGBA", (n, n), WHITE if plain else CREAM)
            if ch == "X" and not plain:
                tile = slope(n, GOLD, AMBER)
            if ch != ".":
                # Centered on the letter itself, not on its line.
                l, t, rt, b = font.getbbox(ch)
                at = ((n - (rt - l)) / 2 - l, (n - (b - t)) / 2 - t)
                if plain:
                    ImageDraw.Draw(shape).text(at, ch, font=font, fill=0)
                else:
                    ImageDraw.Draw(tile).text(at, ch, font=font, fill=INK)
            tile.putalpha(shape)
            img.alpha_composite(tile, (round(x0 + c * step), round(y0 + r * step)))
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)

    night = slope(256, INDIGO, NAVY)
    draw_mark(1024, MARK, width=0.68, background=night).convert("RGB").save(OUT / "icon.png")

    # Android adaptive foreground: transparent, and the art must survive an
    # aggressive circular mask, so it sits well inside the safe zone.
    draw_mark(1024, MARK, width=0.42).save(OUT / "adaptive-icon.png")
    draw_mark(1024, MARK, width=0.42, plain=True).save(OUT / "monochrome-icon.png")

    draw_mark(1024, FULL, width=0.62).save(OUT / "splash-icon.png")

    # Android notification icons are drawn as a white-on-transparent
    # silhouette; anything else shows up as a grey blob.
    draw_mark(96, MARK, width=0.86, plain=True).save(OUT / "notification-icon.png")

    # A browser tab has room for one letter.
    draw_mark(48, ["X"], width=0.94).save(OUT / "favicon.png")

    for p in sorted(OUT.glob("*.png")):
        with Image.open(p) as im:
            print(f"  {p.name:<24} {im.size[0]}x{im.size[1]} {im.mode}")


if __name__ == "__main__":
    main()
