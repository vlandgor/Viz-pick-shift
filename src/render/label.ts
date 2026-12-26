// Drawing a label: the picture or the two-block code, the printed label, and the small one in the book.
import { MISPRINTS, PALETTE, RAR, SETS } from "../config/data";
import type { Copy, LabelDef } from "../core/types";
import { rng } from "../core/util";
import { def, labelsOf, setOf } from "../game/game";

const svg = (inner: string) => `<svg viewBox="0 0 21 10" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;

/** a picture label: only the picture, its background is the paper (see paper()).
 *  ghost = the grey shape in the book for one you are missing */
function picture(l: LabelDef, ghost: boolean) {
  const rows = l.art!, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const ox = 1 + Math.floor((19 - w) / 2), oy = 1 + Math.floor((8 - h) / 2);
  let px = "";
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (PALETTE[ch] && !(ghost && ch === "w")) px += `<rect x="${ox + x}" y="${oy + y}" width="1" height="1" fill="${ghost ? "#c3ccd8" : PALETTE[ch]}"/>`;
  }));
  return svg((ghost ? `<rect width="21" height="10" fill="#eef1f5"/>` : "") + px);
}
/** the two-block code, always the same for the same label */
function blocks(l: LabelDef, ghost: boolean) {
  const R = rng(l.id * 7919 + 31); let out = "";
  [0, 11].forEach(ox => {
    out += `<rect x="${ox}" width="10" height="10" fill="${ghost ? "#e6eaf0" : RAR[l.r].c}"/>`;
    const on = new Set<string>(); let x = Math.floor(R() * 8), y = Math.floor(R() * 8);
    for (let k = 0; k < 22; k++) {
      on.add(x + "," + y); const d = Math.floor(R() * 4);
      x = Math.min(7, Math.max(0, x + [1, -1, 0, 0][d])); y = Math.min(7, Math.max(0, y + [0, 0, 1, -1][d]));
    }
    if (!ghost) on.forEach(k => { const [a, b] = k.split(","); out += `<rect x="${ox + 1 + +a}" y="${1 + +b}" width="1" height="1" fill="#fff"/>`; });
  });
  return svg(out);
}
const code = (l: LabelDef, ghost = false) => l.art ? picture(l, ghost) : blocks(l, ghost);

/** what a picture is printed on: gloss for Rare, hologram for Epic, hologram and gold for
 *  Legendary. ui/shine.ts paints the canvas */
const paper = (l: LabelDef) => l.r < 3 ? "" : `<canvas class="foil"${l.r === 4 ? ` data-gold="1"` : ""}></canvas>`;

/** the print itself, inside a box that crops it. a misprint is a class on the box */
function ink(l: LabelDef, v: number) {
  const print = code(l) + (v === 4 ? `<div class="twice">${code(l)}</div>` : "");
  if (!l.art) return `<div class="ink v${v}">${print}</div>`;
  return `<div class="ink shiny v${v}">${paper(l)}<div class="shade" aria-hidden="true">${code(l)}</div><div class="pic">${print}</div><i class="glint"></i></div>`;
}

/** its number in its own set */
const no = (l: LabelDef) => { const all = labelsOf(setOf(l.id)); return `No. ${String(all.indexOf(l) + 1).padStart(2, "0")} / ${all.length}`; };
export const copyName = (c: Copy) => def(c).n + (c.v ? ` (${MISPRINTS[c.v].toLowerCase()})` : "");

/** the printed label. size: "" on the printer, "xl" on a big reveal, "md" in a deal, "sm" on offer */
export function labelHTML(c: Copy, size = "") {
  const l = def(c);
  return `<div class="lab r${l.r} ${size}" style="--r:${RAR[l.r].c};${fit(l.n)}"><div class="ln"><b>${l.n}</b><em>${RAR[l.r].n}</em></div>${ink(l, c.v)}
 <div class="lf"><span>${c.v ? "MISPRINT: " + MISPRINTS[c.v] : SETS[setOf(l.id)].n}</span><span>${no(l)}</span></div></div>`;
}

/** about how wide a name is, in em of the label font, and when split over two lines. the
 *  small labels shrink their name by it, so no name is ever cut off */
const em = (s: string) => [...s].reduce((a, ch) => a + (ch === " " ? .25 : /[MW]/i.test(ch) ? .78 : /I/i.test(ch) ? .29 : /[EFL\d]/i.test(ch) ? .52 : /[AGHNO]/i.test(ch) ? .62 : .59), 0);
const fit = (n: string) => {
  const w = n.split(" "), two = Math.min(em(n), ...w.slice(1).map((_, k) => Math.max(em(w.slice(0, k + 1).join(" ")), em(w.slice(k + 1).join(" ")))));
  return `--w:${em(n).toFixed(2)};--ww:${two.toFixed(2)}`;
};

/** a label in the book or in a list of spares. c = null for a missing one, n = number in the corner */
export function miniHTML(l: LabelDef, c: Copy | null, n: number, attrs: string, cls = "") {
  const what = c ? `${copyName(c)}, ${RAR[l.r].n}${n > 1 ? `, ${n} copies` : ""}` : `${l.n}, missing`;
  return `<button class="mi r${l.r} ${c ? "" : "no"} ${cls}" style="--r:${RAR[l.r].c};${fit(l.n)}" ${attrs} aria-label="${what}">${c ? ink(l, c.v) : `<div class="ink">${code(l, true)}</div>`}<span>${l.n}</span>${n > 1 ? `<i>×${n}</i>` : ""}${c?.v ? `<u title="Misprint">★</u>` : ""}</button>`;
}
