// The strip: the labels of a batch come out of the printer in one piece, one tap for each or all with one
// tap. render.ts draws the strip lying still, always as the save has it. Here it moves: a label is
// printed first (so it is yours already), drawn, and then slides from the printer into its place.
import { BATCH_SIZE, TWIN, isSpecial } from "../config/data";
import type { Copy } from "../core/types";
import { $ } from "../core/util";
import { S, def, print, printing } from "../game/game";
import { batchDone, isBig, lcd, live, render, startPart } from "./render";
import { buzz } from "./buzz";
import { sfx } from "./sound";

/** what happens around it, see input.ts. finished = celebrate a full set, and call then once it is closed.
 *  false if there is none */
export const stripHooks = { finished: (_then: () => void): boolean => false, torn: () => {} };

// ---- time: everything here can be stopped (another screen opens) or hurried (a tap) ----
class Stopped extends Error {}
let run = 0, fast = false, moving = false, auto = false;
const pending = new Set<() => void>();
const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

/** a label is on its way out: the Print tab must not be redrawn */
export const stripMoves = () => moving;
/** the rest of the batch prints by itself */
export const stripAuto = () => auto;
const flush = () => { [...pending].forEach(f => f()); };
/** leave it as it is. what was printed is saved, and render() draws it lying still */
export function stopStrip() {
  if (!moving && !auto) return;
  run++; moving = auto = false; sfx.cut(); flush(); pending.clear();
}
/** finish the label that is coming out now */
export function hurry() { if (moving && !fast) { fast = true; sfx.cut(); flush(); } }

function wait(ms: number) {
  const me = run;
  return new Promise<void>((ok, no) => {
    const end = () => { pending.delete(end); clearTimeout(t); if (me === run) ok(); else no(new Stopped()); };
    const t = setTimeout(end, fast ? 0 : ms); pending.add(end);
  });
}
/** calls f with 0 to 1 over ms. in one step if the phone asks for no motion */
function tween(ms: number, f: (p: number) => void) {
  const me = run, t0 = performance.now(), jump = still();
  return new Promise<void>((ok, no) => {
    let id = 0;
    const step = () => {
      if (me !== run) { pending.delete(end); no(new Stopped()); return; }
      const p = fast || jump ? 1 : Math.min(1, (performance.now() - t0) / ms);
      f(p);
      if (p < 1) id = requestAnimationFrame(step); else { pending.delete(end); ok(); }
    };
    const end = () => { cancelAnimationFrame(id); step(); };
    pending.add(end); step();
  });
}
const glide = (p: number) => p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2;
const q = (s: string) => $("print").querySelector<HTMLElement>(s);

// ---- the buttons ----
/** print the next label, or finish the one that is coming out */
export function printOne() { if (moving) hurry(); else void go(); }
/** print the rest of the batch without stopping */
export function printAll() {
  auto = true;
  if (moving) { const b = q(".pr"); b?.classList.add("busy"); if (b) b.firstElementChild!.textContent = "Printing all"; } else void go();
}
/** the strip is complete: put it away and show what the batch gave */
export function tearOff() { if (moving) hurry(); else void quietly(tear); }

/** a stop is not an error */
async function quietly(f: () => Promise<void>) {
  const me = run;
  moving = true; fast = false;
  try { await f(); } catch (e) { if (!(e instanceof Stopped)) { if (me === run) moving = auto = false; throw e; } }
  if (me === run) { moving = auto = false; }
}
const go = () => quietly(async () => {
  do { fast = false; if (!await one()) return; } while (auto && printing());
  if (auto) { await wait(300); await tear(); }
});

/** how long a label takes to come out, by rarity: a good one slows down */
const OUT = [480, 480, 900, 1700, 2300];

async function one(): Promise<boolean> {
  if (!printing() && S.waiting < 1) return false;
  const lit = q(".lights"), from = lit ? +lit.style.opacity : 0;
  if (from) await tween(350, p => { lit!.style.opacity = String(from * (1 - p)); });
  const start = startPart();
  live(true); moving = false;
  const c = print();
  moving = true;
  if (!c) return false;
  await comeOut(c, start);
  const me = run;
  await new Promise<void>(ok => { if (!stripHooks.finished(ok) || !auto) ok(); });
  if (me !== run) throw new Stopped();
  // the pause between two labels
  if (auto) await wait(isBig(c) ? 1400 : def(c).r === 2 || isSpecial(c.v) || c.v === TWIN ? 900 : 170);
  return true;
}

/** the strip is drawn with the new label already out. start = how much of it was out before, 0 to 1 */
async function comeOut(c: Copy, start: number) {
  const strip = q(".roll")!, out = q(".out")!, box = q(".one:last-child")!, lights = q(".lights")!, screen = q(".lcd")!;
  const r = def(c).r, big = isBig(c), odd = isSpecial(c.v), twin = c.v === TWIN, n = S.batch!.out, h = box.offsetHeight;
  const mark = box.querySelector<HTMLElement>(".mark"), after = screen.innerHTML, led = q(".mt i")!;
  const put = (part: number) => { out.style.transform = `translateY(${(-h * (1 - part)).toFixed(1)}px)`; };
  const feed = (a: number, z: number, ms: number) => {
    const steps = Math.max(3, Math.round(ms / 85)); if (!still()) sfx.feed(ms / 1000);
    return tween(ms, p => put(a + (z - a) * Math.ceil(p * steps) / steps));
  };
  const dark = (ms: number) => big ? tween(ms, p => { lights.style.opacity = String(p); }) : null;
  // back to how it was before
  put(start); lights.style.opacity = "0"; strip.classList.remove("lit"); if (mark) mark.style.opacity = "0";
  led.classList.remove("r"); screen.innerHTML = lcd("Printing", `Label ${n} of ${S.batch!.labels.length}`);
  // the dot on the menu waits for a special label too
  $("fresh").style.animationDelay = odd ? "2.4s" : "";

  if (odd) {
    const half = Math.max(start, .5);
    if (start < half) await feed(start, half, 300);
    sfx.bump(); buzz("bump"); led.classList.add("r"); screen.innerHTML = lcd("Print error", "Something's wrong", true);
    await wait(1200); await Promise.all([feed(half, 1, 420), dark(420)]);
  } else await Promise.all([feed(start, 1, OUT[r]), dark(1500)]);
  strip.classList.toggle("lit", r > 1 || odd);
  if (big) { sfx.rare(r); buzz("great"); } else if (r === 2 && !odd) { sfx.rare(2); buzz("label"); } else { sfx.land(); buzz("label"); }
  if (odd && mark) { await wait(350); await stamp(mark, true); }
  if (twin && mark) await match(box, mark);
  screen.innerHTML = after;
}

/** the stamp of a special label comes down hard, the tag of a twin softly */
async function stamp(mark: HTMLElement, hard: boolean) {
  const el = mark.firstElementChild as HTMLElement; mark.style.opacity = "";
  await tween(hard ? 240 : 320, p => { el.style.opacity = String(Math.min(1, p * 3)); el.style.transform = `rotate(-5deg) scale(${1 + (hard ? .8 : .25) * (1 - glide(p))})`; });
  el.style.opacity = el.style.transform = "";
  if (hard) { sfx.stamp(); buzz("bump"); }
}
/** a twin: one side lights up, then the other with the same kind of note */
async function match(box: HTMLElement, mark: HTMLElement) {
  box.querySelector(".ink")!.insertAdjacentHTML("beforeend", `<i class="same"></i><i class="same"></i>`);
  const both = [...box.querySelectorAll<HTMLElement>(".same")], show = (el: HTMLElement) => tween(140, p => { el.style.opacity = String(p); });
  await wait(250); sfx.pair();
  await show(both[0]); await wait(120); await show(both[1]); await stamp(mark, false); await wait(380);
  await tween(300, p => both.forEach(el => { el.style.opacity = String(1 - p); }));
  both.forEach(el => el.remove());
}

/** the strip drops out of the printer, and the labels lie there side by side */
async function tear() {
  const out = q(".out"), lights = q(".lights"), from = lights ? +lights.style.opacity : 0;
  if (out) {
    sfx.tear(); buzz("label"); q(".edge")?.remove();
    await tween(420, p => { out.style.transform = `translateY(${(420 * p * p).toFixed(1)}px)`; out.style.opacity = String(1 - p); if (lights) lights.style.opacity = String(from * (1 - p)); });
  }
  moving = auto = false; batchDone(); moving = true;
  const mine = [...$("print").querySelectorAll<HTMLElement>(".got .mi")].slice(0, S.batch?.labels.length ?? BATCH_SIZE);
  sfx.book();
  await tween(540, p => mine.forEach((m, k) => {
    const x = Math.max(0, Math.min(1, (p * 540 - k * 70) / 260));
    m.style.opacity = x < 1 ? String(x) : ""; m.style.transform = x < 1 ? `translateY(${-24 * (1 - x) ** 3}px)` : "";
  }));
  moving = false; render(); stripHooks.torn();
}
