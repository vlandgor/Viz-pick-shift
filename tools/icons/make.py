"""Draws the Android launcher icons in code: python3 tools/icons/make.py (needs Pillow).

A white viz-pick label with a purple two-block code and a yellow strip, on the game's blue.
Writes the adaptive icon foreground plus legacy square and round icons for every density,
and the web page's Home Screen icons in public/.
Placeholder art until there is a real icon."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "android/app/src/main/res"
BLUE, WHITE, PURPLE, YELLOW = "#0071dc", "#ffffff", "#8e44ec", "#ffc220"
DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
# the two code blocks' lit pixels, on an 8x8 grid each
BLOCK_A = ["........", ".###....", ".#.##...", ".####...", "...###..", "....#...", "..###...", "........"]
BLOCK_B = ["........", "..##....", ".####...", "..#.##..", "..####..", ".##.....", "..##....", "........"]


def label(d: ImageDraw.ImageDraw, x: float, y: float, w: float):
    """the label, w wide, top-left at x,y"""
    h = w * 0.72
    r = w * 0.08
    d.rounded_rectangle([x, y, x + w, y + h], r, fill=WHITE)
    pad = w * 0.1
    bw = (w - pad * 3) / 2
    for i, pat in enumerate((BLOCK_A, BLOCK_B)):
        bx, by = x + pad + i * (bw + pad), y + pad
        d.rectangle([bx, by, bx + bw, by + bw], fill=PURPLE)
        px = bw / 8
        for row, line in enumerate(pat):
            for col, ch in enumerate(line):
                if ch == "#":
                    d.rectangle([bx + col * px, by + row * px, bx + (col + 1) * px - 0.5, by + (row + 1) * px - 0.5], fill=WHITE)
    sy = y + pad + bw + pad * 0.6
    d.rectangle([x + pad, sy, x + w - pad, min(y + h - pad * 0.5, sy + w * 0.07)], fill=YELLOW)


def draw(size: int, scale: int, content: float, bg: bool, round_: bool) -> Image.Image:
    big = size * scale
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if bg:
        if round_:
            d.ellipse([0, 0, big - 1, big - 1], fill=BLUE)
        else:
            d.rounded_rectangle([0, 0, big - 1, big - 1], big * 0.16, fill=BLUE)
    w = big * content
    label(d, (big - w) / 2, (big - w * 0.72) / 2, w)
    return im.resize((size, size), Image.LANCZOS)


for name, k in DENS.items():
    out = RES / f"mipmap-{name}"
    out.mkdir(parents=True, exist_ok=True)
    # adaptive foreground: 108dp canvas, keep the art inside the 66dp safe zone
    draw(round(108 * k), 4, 0.58, False, False).save(out / "ic_launcher_foreground.png")
    draw(round(48 * k), 4, 0.66, True, False).save(out / "ic_launcher.png")
    draw(round(48 * k), 4, 0.6, True, True).save(out / "ic_launcher_round.png")

# the web page's icons, for a phone's Home Screen: full squares, the phone rounds the corners
for px in (180, 192, 512):
    im = Image.new("RGB", (px * 4, px * 4), BLUE)
    label(ImageDraw.Draw(im), px * 4 * 0.17, px * 4 * (1 - 0.66 * 0.72) / 2, px * 4 * 0.66)
    im.resize((px, px), Image.LANCZOS).save(ROOT / f"public/icon-{px}.png")

(RES / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0071DC</color>\n</resources>\n')
print("icons written to", RES)
