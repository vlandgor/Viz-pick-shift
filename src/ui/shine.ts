// The shine on Epic and Legendary labels, and tilting a label with a finger.
// Everything that moves follows two numbers on the label, --u (left/right) and --v (up/down),
// from -1 to 1: 0,0 is flat. The style sheet turns them into the lean, the glint, the shadow and
// the gold. Only the hologram needs a drawing: a small canvas, one pixel for each foil square.

import { SCENE_H as H, SCENE_W as W, sceneOf } from "../render/scenes";

/** a fixed random number for each foil square */
const NOISE = Array.from({ length: W * H }, (_, i) => {
  const h = Math.imul(i + 1, 0x9e3779b1); const k = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((k ^ (k >>> 13)) >>> 0) / 4294967296;
});
/** one channel of a colour: hue, saturation and lightness from 0 to 1, n = 0 red, 8 green, 4 blue */
const channel = (h: number, s: number, l: number, n: number) => {
  const k = (n + h * 12) % 12;
  return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
};

/** the foil has the colours of the label's own scene, or is a strong gold without one. the rainbow
 *  only shows, soft, where the light falls on it. every square leans a little differently, so the edge of the light is not smooth */
const TINT = [236, 152, 10];
function paint(c: HTMLCanvasElement, u: number, v: number) {
  const x = c.getContext("2d"); if (!x) return;
  const im = x.createImageData(W, H), px = im.data, scene = sceneOf(+c.dataset.l!);
  for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i++) {
    const n = NOISE[i] - .5, d = (a + j * .8) / W;
    const raw = d * .9 - u * .4 - v * .25 + n * .06, h = raw - Math.floor(raw);
    const light = .124 + .62 * Math.exp(-(((d - .69 - u * .6 + v * .3 + n * .1) / .3) ** 2));
    for (let k = 0; k < 3; k++) px[i * 4 + k] = (scene ? scene[i * 3 + k] : TINT[k]) * (1 - light) + 255 * channel(h, .8, .7, k * 8 % 12) * light + n * 7;
    px[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0);
}

/** draw the holograms of the labels that were just put on screen */
export function shine(root: HTMLElement) {
  root.querySelectorAll<HTMLCanvasElement>(".foil").forEach(c => { c.width = W; c.height = H; paint(c, -.25, .1); });
}

// ---- tilt: a label inside .tilt leans towards the finger, and settles flat when let go. it never
// moves by itself: only the player moves a label ----
let box: HTMLElement | null = null, held = false, frame = 0;
let u = 0, v = 0, toU = 0, toV = 0;

function step() {
  frame = 0;
  const lab = box?.querySelector<HTMLElement>(".lab");
  if (!lab || !box!.isConnected) { box = null; return; }
  u += (toU - u) * .2; v += (toV - v) * .2;
  const rest = !held && Math.abs(u) + Math.abs(v) < .004;
  if (rest) u = v = 0;
  lab.style.setProperty("--u", u.toFixed(4)); lab.style.setProperty("--v", v.toFixed(4));
  const c = lab.querySelector<HTMLCanvasElement>(".foil"); if (c) paint(c, u - .25, v + .1);
  if (!rest) wake();
}
function wake() { if (!frame) frame = requestAnimationFrame(step); }

export function initTilt() {
  const aim = (e: PointerEvent) => {
    // measured on the box around the label, which stays flat
    const r = box!.getBoundingClientRect(), at = (p: number, from: number, size: number) => Math.max(-1, Math.min(1, ((p - from) / size - .5) * 2));
    toU = at(e.clientX, r.left, r.width); toV = at(e.clientY, r.top, r.height); wake();
  };
  const drop = () => { if (!held) return; held = false; toU = toV = 0; wake(); };
  document.addEventListener("pointerdown", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".tilt"); if (!b || !e.isPrimary) return;
    if (b !== box) { box = b; u = v = 0; }
    held = true; aim(e);
  });
  document.addEventListener("pointermove", e => { if (held && box && e.isPrimary) aim(e); });
  document.addEventListener("pointerup", drop);
  document.addEventListener("pointercancel", drop);
}
