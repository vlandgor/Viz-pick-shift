// The place behind the picture of each Legendary label. A scene is drawn once into a grid of small
// squares, and ui/shine.ts lays the hologram over it. Places and sizes are in squares of the picture:
// 20.5 wide and 10 high, in steps of half a square.
import { rng } from "../core/util";

export const SCENE_W = 41, SCENE_H = 20;

/** "#rrggbb", or "#rrggbbaa" to let what is behind show through */
const rgba = (hex: string) => [1, 3, 5, 7].map(i => i < hex.length ? parseInt(hex.slice(i, i + 2), 16) : 255);

class Scene {
  /** red, green and blue for each square */
  readonly px = new Uint8Array(SCENE_W * SCENE_H * 3);
  constructor(sky: string) { this.box(0, 0, 21, 10, sky); }
  box(x: number, y: number, w: number, h: number, colour: string) {
    const c = rgba(colour), a = c[3] / 255, at = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n * 2)));
    for (let j = at(y, SCENE_H); j < at(y + h, SCENE_H); j++) for (let i = at(x, SCENE_W); i < at(x + w, SCENE_W); i++)
      for (let k = 0; k < 3; k++) { const p = (j * SCENE_W + i) * 3 + k; this.px[p] = Math.round(this.px[p] * (1 - a) + c[k] * a); }
    return this;
  }
  /** the same box in many places */
  boxes(places: number[][], w: number, h: number, colour: string) { for (const [x, y] of places) this.box(x, y, w, h, colour); return this; }
  disc(cx: number, cy: number, radius: number, colour: string) {
    for (let y = -radius; y < radius; y += .5) for (let x = -radius; x < radius; x += .5)
      if ((x + .25) ** 2 + (y + .25) ** 2 < radius * radius) this.box(cx + x, cy + y, .5, .5, colour);
    return this;
  }
  /** single squares, down to the height h: stars, snow or sparks */
  dots(seed: number, n: number, h: number, colour: string) {
    const R = rng(seed * 911 + 17); R();
    for (let i = 0; i < n; i++) this.box(Math.floor(R() * 40) / 2, Math.floor(R() * h * 2) / 2, .5, .5, colour);
    return this;
  }
  /** ground with an uneven top, at about y */
  hills(seed: number, y: number, colour: string) {
    const R = rng(seed * 911 + 17); R(); let top = y;
    for (let x = 0; x < 21; x++) { top = Math.max(y - 2, Math.min(y + 1, top + Math.round((R() - .5) * 2))); this.box(x, top, 1, 10, colour); }
    return this;
  }
  /** a slope of rows, each one wider by `grow` than the one above */
  peak(cx: number, y: number, rows: number, w: number, grow: number, colour: string, cap = 0, capColour = "") {
    for (let i = 0; i < rows; i++) this.box(cx - (w + i * grow) / 2, y + i, w + i * grow, 1, i < cap ? capColour : colour);
    return this;
  }
}

/** by label id */
const SCENES: Record<number, () => Scene> = {
  // Whale: the sea at sunset
  29: () => new Scene("#ff9e6b").box(0, 0, 21, 2, "#f7768e").box(0, 2, 21, 1.5, "#ff8a73").disc(16.5, 5.5, 2.5, "#ffe08a").box(0, 6.5, 21, 4, "#123a6b")
    .boxes([[1, 7.5], [5, 7.5], [9, 7.5], [14, 7.5], [18, 7.5]], 2, .5, "#2f6fb0").boxes([[3, 9], [11, 9], [16, 9]], 2.5, .5, "#2f6fb0"),
  // UFO: a night field, with its light on the ground
  30: () => new Scene("#1a1446").dots(3, 26, 7, "#cfc6ff").box(0, 8.5, 21, 2, "#2c2470").peak(10.25, 7, 3, 5.5, 1.5, "#b8f36b99"),
  // Gingerbread: snow between two trees
  79: () => { const s = new Scene("#f58fb0").dots(6, 34, 8, "#ffffff").box(0, 8, 21, 2, "#e4f0fb");
    for (const x of [3, 18]) { s.box(x - .5, 8.5, 1, .5, "#7c4a1e"); for (let i = 0; i < 6; i++) s.box(x - .5 - i * .5, 2.5 + i, 1 + i, 1, i % 2 ? "#23804a" : "#2f9e5c"); s.box(x - .25, 2, .5, .5, "#ffd43b"); }
    return s; },
  // Dragon: a burning land
  80: () => new Scene("#5c1020").hills(4, 6, "#8f1d22").hills(9, 8, "#e8590c").dots(12, 18, 8, "#ffb02e").box(0, 9.5, 21, .5, "#ffd43b"),
  // T-Rex: a volcano behind the palms
  120: () => new Scene("#ffd8a0").peak(15.5, 2.5, 5, 2, 1.5, "#a0532d").box(14.5, 1.5, 2, 1, "#f76707").box(0, 7.5, 21, 3, "#3f8f5a")
    .boxes([[1.5, 5], [4, 5], [18.5, 5]], .5, 3, "#6b4423").boxes([[.5, 4.5], [3, 4.5], [17.5, 4.5]], 2.5, .5, "#1f6b3a").boxes([[1, 4], [3.5, 4], [18, 4]], 1.5, .5, "#1f6b3a"),
  // Cheese Moon: a clear night
  174: () => new Scene("#0b1f4d").dots(2, 40, 9, "#bcd2ff").box(0, 6, 5, .5, "#2b4a8f").box(15, 3, 6, .5, "#2b4a8f").box(0, 8.5, 21, 1.5, "#16336f"),
  // Yeti: snowy mountains
  175: () => new Scene("#5db4ea").peak(4.5, 3, 7, 1, 1, "#3a7fb8", 2, "#ffffff").peak(16, 2.5, 7, 1, 1, "#3a7fb8", 2, "#ffffff").dots(9, 26, 8, "#ffffff").box(0, 8.5, 21, 1.5, "#d8ecfa"),
};

const drawn = new Map<number, Uint8Array | null>();
/** the colours of the scene of a label, or null if it has none: then the hologram is plain gold */
export function sceneOf(id: number) {
  let s = drawn.get(id);
  if (s === undefined) drawn.set(id, s = SCENES[id]?.().px ?? null);
  return s;
}
