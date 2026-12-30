// Drawing a label: the picture or the two-block code, the printed label, and the small one in the book.
import { COLOURS, PALETTE, RAR, SETS, TWIN, WHITES, WHITES_PALE, isSpecial } from "../config/data";
import type { Copy, LabelDef } from "../core/types";
import { plural, rng } from "../core/util";
import { dayOf, def, labelOf, labelsOf, setOf } from "../game/game";

/** the special prints, as places in PRINTS */
const CUT = 3, DOUBLE = 4, NEGATIVE = 5;

/** two blocks with a thin gap, or one wide area for a picture */
const WIDE = 20.5;
const svg = (inner: string) => `<svg viewBox="0 0 ${WIDE} 10" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;

/** how light a colour is, 0 to 255 */
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11; };
/** the ink for every letter of a picture. "w" is a highlight: there the area shows
 *  through. a Legendary keeps its own colours, except on a negative */
function inks(l: LabelDef, neg: boolean): Record<string, string> {
  if (l.r === 4 && !neg) return PALETTE;
  const n: Record<string, number> = {}, k = l.r - 2;
  for (const ch of l.art!.join("")) if (PALETTE[ch] && ch !== "w") n[ch] = (n[ch] ?? 0) + 1;
  const mostlyWhite = (n.i ?? 0) > Object.values(n).reduce((a, b) => a + b, 0) / 4;
  const [dark, main, pale, white] = (neg ? COLOURS : mostlyWhite ? WHITES_PALE : WHITES)[k];
  // the most used colour, but not a white or a light grey
  const top = Object.keys(n).filter(ch => !"ih".includes(ch)).sort((a, b) => n[b] - n[a])[0];
  const ink: Record<string, string> = {};
  for (const ch in n) {
    const at = light(PALETTE[ch]);
    ink[ch] = ch === top ? main : at > 225 ? white : at < light(PALETTE[top]) - 12 ? dark : pale;
  }
  return ink;
}
/** a picture label: the picture, on its area. Epic and Legendary lie on paper(), so they have no area
 *  of their own. ghost = the grey shape in the book for one you are missing, one = all of it in this
 *  colour, without an area */
function picture(l: LabelDef, ghost: boolean, v = 0, one = "") {
  const neg = v === NEGATIVE, ink = inks(l, neg), area = ghost ? "#eef1f5" : one ? "" : neg ? "#ffffff" : l.r === 2 ? RAR[l.r].c : "";
  const rows = l.art!, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const ox = .75 + Math.floor((19 - w) / 2), oy = 1 + Math.floor((8 - h) / 2);
  const own = l.r === 4 && !ghost && !one && !neg, E = .32;
  let px = "", holes = "", edge = "";
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = ghost ? ch === "w" ? "" : "#c3ccd8" : ch === "w" && one ? "" : one || ink[ch];
    if (!PALETTE[ch] || !c) return;
    px += `<rect x="${ox + x}" y="${oy + y}" width="1" height="1" fill="${c}"/>`; holes += `M${ox + x} ${oy + y}v1h1v-1z`;
    if (own) edge += `M${(ox + x - E).toFixed(2)} ${(oy + y - E).toFixed(2)}h${1 + 2 * E}v${1 + 2 * E}h-${1 + 2 * E}z`;
  }));
  // a negative Legendary: white with holes, and the hologram shows through them
  if (neg && l.r === 4) return svg(`<path fill="${area}" d="M-2-2h${WIDE + 4}v14h-${WIDE + 4}z${holes}"/>${px}`);
  // a thin white edge keeps a Legendary apart from its scene
  return svg((area ? `<rect width="${WIDE}" height="10" fill="${area}"/>` : "") + (edge ? `<path fill="#fff" d="${edge}"/>` : "") + px);
}
/** the picture on the cover of a set, cropped to its squares */
export function coverHTML(set: number) {
  const rows = labelOf(SETS[set].cover)!.art!, w = Math.max(...rows.map(r => r.length));
  const px = rows.map((row, y) => [...row].map((ch, x) => PALETTE[ch] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PALETTE[ch]}"/>` : "").join("")).join("");
  return `<span class="cover"><svg viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${px}</svg></span>`;
}
/** which squares of the two blocks are white, as places in 5 by 5 inside a dark edge: a few big shapes,
 *  like on the printed ones. always the same for the same label */
export function cells(id: number): number[][] {
  return [0, 1].map(b => {
    const R = rng(id * 577 + b * 131 + 9); R();
    const on = new Set<number>();
    for (const size of [4 + Math.floor(R() * 3), 2 + Math.floor(R() * 2), 1 + Math.floor(R() * 2)]) {
      let at: number; do at = Math.floor(R() * 25); while (on.has(at));
      const shape = [at]; on.add(at);
      for (let t = 0; shape.length < size && t < 60; t++) {
        const p = shape[Math.floor(R() * shape.length)], [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(R() * 4)];
        const x = p % 5 + dx, y = Math.floor(p / 5) + dy, k = y * 5 + x;
        if (x < 0 || y < 0 || x > 4 || y > 4 || on.has(k)) continue;
        on.add(k); shape.push(k);
      }
    }
    return [...on].sort((a, z) => a - z);
  });
}
/** the two-block code. a twin has the first block on both sides, a negative swaps ink and paper */
function blocks(l: LabelDef, ghost: boolean, v = 0, ink = RAR[l.r].c) {
  const Q = 10 / 7, [a, z] = cells(l.id), neg = v === NEGATIVE, f = (n: number) => +n.toFixed(3);
  return svg([a, v === TWIN ? a : z].map((on, b) => {
    const d = ghost ? "" : on.map(k => `M${f(Q * (1 + k % 5))} ${f(Q * (1 + Math.floor(k / 5)))}h1.45v1.45h-1.45z`).join("");
    return `<g transform="translate(${b * 10.5})"><rect width="10" height="10" fill="${ghost ? "#e6eaf0" : neg ? "#fff" : ink}"/>${d ? `<path fill="${neg ? ink : "#fff"}" d="${d}"/>` : ""}</g>`;
  }).join(""));
}
/** the barcode on the side, always the same for the same label. it means nothing */
function bars(id: number) {
  const R = rng(id * 91 + 5); let y = 0, s = "";
  while (y < 70) { const h = 1 + Math.floor(R() * 3); s += `M0 ${y}h10v${Math.min(h, 70 - y)}h-10z`; y += h + 1 + Math.floor(R() * 2); }
  return `<div class="bar"><svg viewBox="0 0 10 70" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${s}"/></svg></div>`;
}
const code = (l: LabelDef, ghost = false, v = 0) => l.art ? picture(l, ghost, v) : blocks(l, ghost, v);
/** the second print of a double one, in another ink */
const again = (l: LabelDef) => `<div class="two">${l.art ? picture(l, false, 0, "#f0469a") : blocks(l, false, 0, l.r ? "#d6336c" : "#e8590c")}</div>`;

/** what a picture is printed on: a blue area for Rare (in the picture), solid purple for Epic, a hologram with its own scene for each
 *  Legendary (render/scenes.ts). ui/shine.ts paints the canvas */
const paper = (l: LabelDef) => l.r < 4 ? "" : `<canvas class="foil" data-l="${l.id}"></canvas>`;

/** the print itself, inside a box that crops it. the faded and crooked ones are a
 *  class on the box */
function ink(l: LabelDef, v = 0) {
  const print = code(l, false, v) + (v === DOUBLE ? again(l) : "");
  if (l.r < 3) return `<div class="ink v${v}">${print}</div>`;
  const shade = v === NEGATIVE ? "" : `<div class="shade" aria-hidden="true">${code(l)}</div>`;
  return `<div class="ink shiny v${v}" style="background:${RAR[l.r].c}">${paper(l)}${shade}<div class="pic">${print}</div><i class="glint"></i></div>`;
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

/** a day number (see today()) as on a printed label: 12/30/26. nothing if it is not known */
const date = (day: number) => day ? new Date(day * 864e5).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "2-digit", timeZone: "UTC" }) : "";

/** the printed label, laid out like a real one. size: "" on the printer, "xl" on a big reveal, "md" in
 *  a deal, "sm" on offer. day = the day on it, the one you got it if left out */
export function labelHTML(c: Copy, size = "", day = dayOf(c)) {
  const l = def(c), top = `<div class="ln"><b>${l.n}</b><span>${date(day)}</span></div><div class="id"><span>Label ID: ${String(l.id).padStart(6, "0")}</span><em>${RAR[l.r].n}</em></div>`;
  const mid = (x: LabelDef, print: string) => `<div class="mid">${print}${bars(x.id)}</div>`;
  const end = (x: LabelDef, stamp = false) => `<div class="lf">${stamp ? STAMP : `<span>${SETS[setOf(x.id)].n}${c.v === TWIN ? TAG : ""}</span>`}<span>${no(x)}</span></div>`;
  // the parts of a bad cut lie over a hidden label, which gives them the size of a normal one
  const inner = c.v === CUT
    ? `<div class="pt own">${top}${mid(l, ink(l))}</div><div class="pt prev" aria-hidden="true">${mid(before(l), ink(before(l)))}${end(before(l))}</div><div class="size" aria-hidden="true">${top}${mid(l, `<div class="ink">${code(l)}</div>`)}${end(l)}</div>${STAMP}`
    : top + mid(l, ink(l, c.v)) + end(l, isSpecial(c.v));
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
