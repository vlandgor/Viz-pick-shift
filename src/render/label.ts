// Drawing a label: the picture or the two-block code, the printed label, and the small one in the book.
import { BLUES, PALETTE, RAR, SETS, TWIN, WHITES, WHITES_PALE, isSpecial } from "../config/data";
import type { Copy, LabelDef } from "../core/types";
import { plural, rng } from "../core/util";
import { def, labelOf, labelsOf, setOf } from "../game/game";

/** the special prints, as places in PRINTS */
const CUT = 3, DOUBLE = 4, NEGATIVE = 5;

const svg = (inner: string) => `<svg viewBox="0 0 21 10" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;

/** how light a colour is, 0 to 255 */
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11; };
/** the area behind a Rare picture: blue, and white on a negative */
const rareArea = (l: LabelDef, v: number) => v === NEGATIVE ? PALETTE.w : RAR[l.r].c;
/** the ink for every letter of a Rare picture. "w" is a highlight: there the area shows through */
function rareInk(l: LabelDef, v: number): Record<string, string> {
  const n: Record<string, number> = {};
  for (const ch of l.art!.join("")) if (PALETTE[ch] && ch !== "w") n[ch] = (n[ch] ?? 0) + 1;
  const mostlyWhite = (n.i ?? 0) > Object.values(n).reduce((a, b) => a + b, 0) / 4;
  const [dark, main, pale, white] = v === NEGATIVE ? BLUES : mostlyWhite ? WHITES_PALE : WHITES;
  // the most used colour, but not a white or a light grey
  const top = Object.keys(n).filter(ch => !"ih".includes(ch)).sort((a, b) => n[b] - n[a])[0];
  const ink: Record<string, string> = { w: rareArea(l, v) };
  for (const ch in n) {
    const at = light(PALETTE[ch]);
    ink[ch] = ch === top ? main : at > 225 ? white : at < light(PALETTE[top]) - 12 ? dark : pale;
  }
  return ink;
}
/** a picture label: the picture, and the blue area of a Rare one. the others lie on paper().
 *  ghost = the grey shape in the book for one you are missing, one = all of it in this colour */
function picture(l: LabelDef, ghost: boolean, v = 0, one = "") {
  const rare = l.r === 2, inks = rare ? rareInk(l, v) : PALETTE, area = ghost ? "#eef1f5" : rare && !one ? rareArea(l, v) : "";
  const rows = l.art!, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const ox = 1 + Math.floor((19 - w) / 2), oy = 1 + Math.floor((8 - h) / 2);
  let px = "";
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (PALETTE[ch] && !(ghost && ch === "w")) px += `<rect x="${ox + x}" y="${oy + y}" width="1" height="1" fill="${ghost ? "#c3ccd8" : one || inks[ch]}"/>`;
  }));
  return svg((area ? `<rect width="21" height="10" fill="${area}"/>` : "") + px);
}
/** the picture on the cover of a set, cropped to its squares */
export function coverHTML(set: number) {
  const rows = labelOf(SETS[set].cover)!.art!, w = Math.max(...rows.map(r => r.length));
  const px = rows.map((row, y) => [...row].map((ch, x) => PALETTE[ch] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PALETTE[ch]}"/>` : "").join("")).join("");
  return `<span class="cover"><svg viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${px}</svg></span>`;
}
/** which squares of the two blocks are white: 6 by 6 inside a dark edge, like the printed ones,
 *  about half of them. always the same for the same label */
export function cells(id: number): boolean[][] {
  const R = rng(id * 7919 + 31); R();
  return [0, 1].map(() => {
    const order = Array.from({ length: 36 }, (_, k) => ({ k, at: R() })).sort((a, b) => a.at - b.at), n = 15 + Math.floor(R() * 5);
    const on = Array<boolean>(36).fill(false); order.slice(0, n).forEach(o => { on[o.k] = true; });
    return on;
  });
}
/** the two-block code. a twin has the first block on both sides, a negative swaps ink and paper */
function blocks(l: LabelDef, ghost: boolean, v = 0, ink = RAR[l.r].c) {
  const Q = 1.25, [a, z] = cells(l.id), neg = v === NEGATIVE;
  return svg([a, v === TWIN ? a : z].map((on, b) => {
    const ox = b * 11; let d = "";
    if (!ghost) on.forEach((w, k) => { if (w) d += `M${ox + Q * (1 + k % 6)} ${Q * (1 + Math.floor(k / 6))}h${Q}v${Q}h-${Q}z`; });
    return `<rect x="${ox}" width="10" height="10" fill="${ghost ? "#e6eaf0" : neg ? "#fff" : ink}"/>${d ? `<path fill="${neg ? ink : "#fff"}" d="${d}"/>` : ""}`;
  }).join(""));
}
const code = (l: LabelDef, ghost = false, v = 0) => l.art ? picture(l, ghost, v) : blocks(l, ghost, v);
/** the second print of a double one, in another ink */
const again = (l: LabelDef) => `<div class="two">${l.art ? picture(l, false, 0, "#f0469a") : blocks(l, false, 0, l.r ? "#d6336c" : "#e8590c")}</div>`;

/** what a picture is printed on: nothing for Rare, purple gloss for Epic (only css), a hologram
 *  for Legendary. ui/shine.ts paints the canvas */
const paper = (l: LabelDef) => l.r < 4 ? "" : `<canvas class="foil"></canvas>`;

/** the print itself, inside a box that crops it. the faded and crooked ones are a
 *  class on the box */
function ink(l: LabelDef, v = 0) {
  const print = code(l, false, v) + (v === DOUBLE ? again(l) : "");
  if (l.r < 3) return `<div class="ink v${v}">${print}</div>`;
  return `<div class="ink shiny v${v}">${paper(l)}<div class="shade" aria-hidden="true">${code(l)}</div><div class="pic">${print}</div><i class="glint"></i></div>`;
}

/** its number in its own set */
const no = (l: LabelDef) => { const all = labelsOf(setOf(l.id)); return `No. ${String(all.indexOf(l) + 1).padStart(2, "0")} / ${all.length}`; };
export const copyName = (c: Copy) => def(c).n + (isSpecial(c.v) ? " (special)" : c.v === TWIN ? " (twin)" : "");
/** all special labels get the same stamp: the player finds out what is different */
const STAMP = `<span class="stp">Special</span>`;
/** the small tag of a twin */
const TAG = `<em class="tw">Twin</em>`;
/** a class for the look of a special label */
const look = (v: number) => v === CUT ? "cut" : v === DOUBLE ? "dbl" : v === NEGATIVE ? "neg" : "";
/** a bad cut shows the end of the label before this one in its set */
const before = (l: LabelDef) => { const all = labelsOf(setOf(l.id)); return all[(all.indexOf(l) + all.length - 1) % all.length]; };

/** the printed label. size: "" on the printer, "xl" on a big reveal, "md" in a deal, "sm" on offer */
export function labelHTML(c: Copy, size = "") {
  const l = def(c), name = `<div class="ln"><b>${l.n}</b><em>${RAR[l.r].n}</em></div>`;
  const end = (x: LabelDef, stamp = false) => `<div class="lf">${stamp ? STAMP : `<span>${SETS[setOf(x.id)].n}${c.v === TWIN ? TAG : ""}</span>`}<span>${no(x)}</span></div>`;
  // the parts of a bad cut lie over a hidden label, which gives them the size of a normal one
  const inner = c.v === CUT
    ? `<div class="pt own">${name}${ink(l)}</div><div class="pt prev" aria-hidden="true">${ink(before(l))}${end(before(l))}</div><div class="size" aria-hidden="true">${name}<div class="ink">${code(l)}</div>${end(l)}</div>${STAMP}`
    : name + ink(l, c.v) + "\n " + end(l, isSpecial(c.v));
  return `<div class="lab r${l.r} ${size} ${look(c.v)}" style="--r:${RAR[l.r].c};${fit(l.n)}">${inner}</div>`;
}

/** about how wide a name is, in em of the label font: a long one shrinks by it to fit its line */
const em = (s: string) => [...s].reduce((a, ch) => a + (ch === " " ? .25 : /[MW]/i.test(ch) ? .78 : /I/i.test(ch) ? .29 : /[EFL\d]/i.test(ch) ? .52 : /[AGHNO]/i.test(ch) ? .62 : .59), 0);
const fit = (n: string) => `--w:${em(n).toFixed(2)}`;

/** a label in the book or in a list of spares. c = null for a missing one, extra = how
 *  many spares, shown in the corner. isNew = a "New" tag there instead */
export function miniHTML(l: LabelDef, c: Copy | null, extra: number, attrs: string, cls = "", isNew = false) {
  const cut = c?.v === CUT ? `<div class="ink cuts"><div class="size">${code(l)}</div><div class="pt prev">${ink(before(l))}</div><div class="pt own">${ink(l)}</div></div>` : "";
  const what = c ? `${copyName(c)}, ${RAR[l.r].n}${extra > 0 ? `, ${plural(extra, "spare")}` : ""}${isNew ? ", new" : ""}` : `${l.n}, missing`;
  return `<button class="mi r${l.r} ${c ? look(c.v) : "no"} ${cls}" style="--r:${RAR[l.r].c};${fit(l.n)}" ${attrs} aria-label="${what}">${cut || (c ? ink(l, c.v) : "") || `<div class="ink">${code(l, true)}</div>`}<span>${l.n}</span>${extra > 0 ? `<i>+${extra}</i>` : isNew ? `<i class="n">New</i>` : ""}${c && isSpecial(c.v) ? `<u title="Special">★</u>` : c?.v === TWIN ? TAG : ""}</button>`;
}
