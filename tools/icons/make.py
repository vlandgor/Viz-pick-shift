"""Draws the app icon in code: python3 tools/icons/make.py (needs Pillow).

The pixel whale from the book, white with a gold spout, on the app's blue.
Writes the adaptive icon foreground plus legacy square and round icons for every density,
the web page's Home Screen icons and the favicon in public/."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "android/app/src/main/res"
BLUE, WHITE, NAVY, YELLOW = "#0053e2", "#ffffff", "#0a1f5c", "#ffc220"
DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
INK = {"#": WHITE, "o": NAVY, "y": YELLOW}
WHALE = [
    "...y.y........",
    "....y.........",
    "...........#.#",
    "..#####....###",
    ".########...#.",
    "###########.#.",
    "##o##########.",
    "#############.",
    ".###########..",
    "..#########...",
]
COLS, ROWS = len(WHALE[0]), len(WHALE)
PIXEL = 0.048  # one whale pixel, as a share of the icon's visible width


def whale(im: Image.Image, visible: float) -> Image.Image:
    """the whale in the middle. Its pixels are whole screen pixels, so the edges stay sharp"""
    d = ImageDraw.Draw(im)
    s = max(1, round(visible * PIXEL))
    ox, oy = round((im.width - COLS * s) / 2), round((im.height - ROWS * s) / 2)
    for y, row in enumerate(WHALE):
        for x, ch in enumerate(row):
            if ch in INK:
                d.rectangle([ox + x * s, oy + y * s, ox + (x + 1) * s - 1, oy + (y + 1) * s - 1], fill=INK[ch])
    return im


def plate(size: int, round_: bool) -> Image.Image:
    """the blue shape behind the whale on phones without adaptive icons"""
    big = size * 4
    im = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if round_:
        d.ellipse([0, 0, big - 1, big - 1], fill=BLUE)
    else:
        d.rounded_rectangle([0, 0, big - 1, big - 1], big * 0.16, fill=BLUE)
    return im.resize((size, size), Image.LANCZOS)


for name, k in DENS.items():
    out = RES / f"mipmap-{name}"
    out.mkdir(parents=True, exist_ok=True)
    # adaptive foreground: a 108dp canvas of which the phone shows the middle 72dp
    fg = Image.new("RGBA", (round(108 * k),) * 2, (0, 0, 0, 0))
    whale(fg, 72 * k).save(out / "ic_launcher_foreground.png")
    whale(plate(round(48 * k), False), 48 * k).save(out / "ic_launcher.png")
    whale(plate(round(48 * k), True), 48 * k).save(out / "ic_launcher_round.png")

# the web page's icons, for a phone's Home Screen: full squares, the phone rounds the corners
for px in (180, 192, 512):
    whale(Image.new("RGB", (px, px), BLUE), px).save(ROOT / f"public/icon-{px}.png")

# the favicon: 18 units wide, so the whale stays readable in a browser tab
paths = "".join(
    f'<path fill="{color}" d="'
    + "".join(f"M{x + 2} {y + 4}h1v1h-1z" for y, row in enumerate(WHALE) for x, ch in enumerate(row) if ch == key)
    + '"/>'
    for key, color in INK.items())
(ROOT / "public/icon.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">'
    f'<rect width="18" height="18" rx="4" fill="{BLUE}"/><g shape-rendering="crispEdges">{paths}</g></svg>\n')

(RES / "values/ic_launcher_background.xml").write_text(
    f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{BLUE.upper()}</color>\n</resources>\n')
print("icons written to", RES)
