// The shine on Rare and better labels, and tilting a label with a finger.
// Everything that moves follows two numbers on the label, --u (left/right) and --v (up/down),
// from -1 to 1: 0,0 is flat. The style sheet turns them into the lean, the glint, the shadow and
// the gold. Only the hologram needs a drawing: a small canvas, one pixel for each foil square.

const W = 42, H = 20;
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

/** every square leans a little differently, so each catches the light at another angle */
function paint(c: HTMLCanvasElement, u: number, v: number) {
  const x = c.getContext("2d"); if (!x) return;
  const gold = c.dataset.gold === "1", im = x.createImageData(W, H), px = im.data;
  for (let j = 0, i = 0; j < H; j++) for (let a = 0; a < W; a++, i++) {
    const n = NOISE[i], d = (a + j * .8) / W;
    const raw = d * 1.15 - u * .55 - v * .35 + (n - .5) * .16, h = raw - Math.floor(raw);
    const band = Math.exp(-(((d - .68 - u * .62 + v * .3) / .17) ** 2));
    const spark = Math.max(0, Math.cos((n * 7.3 + u * 1.6 + v * 1.1) * 6.283)) ** 14;
    const l = gold ? Math.min(.98, .73 + band * .18 + spark * .17 + (n - .5) * .08) : Math.min(.97, .8 + band * .11 + spark * .08 + (n - .5) * .05);
    const s = gold ? .95 : .85, m = gold ? .2 * (1 - band) : 0, o = i * 4;
    px[o] = 255 * (channel(h, s, l, 0) * (1 - m) + m);
    px[o + 1] = 255 * (channel(h, s, l, 8) * (1 - m) + .8 * m);
    px[o + 2] = 255 * (channel(h, s, l, 4) * (1 - m) + .36 * m);
    px[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
}

/** draw the holograms of the labels that were just put on screen */
export function shine(root: HTMLElement) {
  root.querySelectorAll<HTMLCanvasElement>(".foil").forEach(c => { c.width = W; c.height = H; paint(c, -.25, .1); });
}

// ---- tilt: a label inside .tilt leans towards the finger, and settles flat when let go ----
const calm = matchMedia("(prefers-reduced-motion:reduce)");
let box: HTMLElement | null = null, held = false, frame = 0;
let u = 0, v = 0, toU = 0, toV = 0;
/** when the opening sway began, 0 = no sway */
let sway = 0;
const SWAY_MS = 2200;

function step(now: number) {
  frame = 0;
  const lab = box?.querySelector<HTMLElement>(".lab");
  if (!lab || !box!.isConnected) { box = null; return; }
  if (sway) {
    // one slow turn in the light, fading out: it shows that the label can move
    const t = Math.max(0, now - sway) / SWAY_MS;
    if (t >= 1) { sway = 0; toU = toV = 0; }
    else { const k = Math.sin(t * Math.PI); toU = -Math.sin(t * 6.283) * k * .75; toV = Math.sin(t * 12.566) * k * .35; }
  }
  u += (toU - u) * .2; v += (toV - v) * .2;
  const rest = !sway && !held && Math.abs(u) + Math.abs(v) < .004;
  if (rest) u = v = 0;
  lab.style.setProperty("--u", u.toFixed(4)); lab.style.setProperty("--v", v.toFixed(4));
  const c = lab.querySelector<HTMLCanvasElement>(".foil"); if (c) paint(c, u - .25, v + .1);
  if (!rest) wake();
}
function wake() { if (!frame) frame = requestAnimationFrame(step); }

/** a big label just opened: paint it, and let it sway once after `wait` ms */
export function present(root: HTMLElement, wait: number) {
  shine(root);
  box = root.querySelector<HTMLElement>(".tilt"); held = false; u = v = toU = toV = 0;
  sway = 0;
  if (box && !calm.matches) { sway = performance.now() + wait; wake(); }
}

export function initTilt() {
  const aim = (e: PointerEvent) => {
    // measured on the box around the label, which stays flat
    const r = box!.getBoundingClientRect(), at = (p: number, from: number, size: number) => Math.max(-1, Math.min(1, ((p - from) / size - .5) * 2));
    toU = at(e.clientX, r.left, r.width); toV = at(e.clientY, r.top, r.height); wake();
  };
  const drop = () => { if (!held) return; held = false; toU = toV = 0; wake(); };
  document.addEventListener("pointerdown", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".tilt"); if (!b || !e.isPrimary) return;
    box = b; held = true; sway = 0; aim(e);
  });
  document.addEventListener("pointermove", e => { if (held && box && e.isPrimary) aim(e); });
  document.addEventListener("pointerup", drop);
  document.addEventListener("pointercancel", drop);
}
