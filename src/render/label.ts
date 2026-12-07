// Drawing a label: the card on the Shift screen (the code, big), the full printed label in the
// details panel, and the mini one on the shelf and in the book.
import { ART, PALETTE, RAR } from "../config/data";
import type { Label } from "../core/types";
import { money, rng } from "../core/util";
import { S, priceOf } from "../game/game";

/** a collectable picture on its own: one wide block, same square size as the two-block code.
 *  ghost = the grey silhouette shown in the book for a card you don't have yet */
export function artSVG(art: number, ri: number, attrs = "", ghost = false) {
  const rows = ART[art].p, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const ox = 1 + Math.floor((19 - w) / 2), oy = 1 + Math.floor((8 - h) / 2);
  let px = "";
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === "." || !PALETTE[ch]) return;
    px += `<rect x="${ox + x}" y="${oy + y}" width="1.02" height="1.02" fill="${ghost ? "#c3ccd8" : PALETTE[ch]}"/>`;
  }));
  // the block is tinted with the rarity colour, so the picture's own colours stay readable
  const bg = ghost ? "#eef1f5" : RAR[ri].c + "2e";
  return `<svg viewBox="0 0 21 10" ${attrs}><rect width="21" height="10" fill="#fff"/><rect width="21" height="10" fill="${bg}"/>${px}</svg>`;
}

/** the two-block pixel code, or the picture of a collectable */
export function codeSVG(l: Pick<Label, "art" | "ri" | "seed">, attrs = "") {
  if (l.art >= 0) return artSVG(l.art, l.ri, attrs);
  const ink = RAR[l.ri].c, paper = "#fbfaf6";
  const R = rng(l.seed); let out = "";
  [0, 11].forEach(ox => {
    const on = new Set<string>(); let x = Math.floor(R() * 8), y = Math.floor(R() * 8);
    for (let k = 0; k < 22; k++) {
      on.add(x + "," + y); const d = Math.floor(R() * 4);
      x = Math.min(7, Math.max(0, x + [1, -1, 0, 0][d])); y = Math.min(7, Math.max(0, y + [0, 0, 1, -1][d]));
    }
    let px = "";
    on.forEach(k => { const [a, b] = k.split(","); px += `<rect x="${ox + 1 + +a}" y="${1 + +b}" width="1.02" height="1.02"/>`; });
    out += `<rect x="${ox}" width="10" height="10" fill="${ink}"/><g fill="${paper}">${px}</g>`;
  });
  return `<svg viewBox="0 0 21 10" ${attrs}>${out}</svg>`;
}

function bars(l: Label) {
  const R = rng(l.seed + 7); let s = "";
  for (let k = 0; k < 14; k++) {
    const h = 1 + Math.floor(R() * 3), w = 40 + Math.floor(R() * 60);
    s += `<i style="height:${h * 2}px;width:${w}%"></i>`;
  }
  return s;
}

export const rarName = (l: Label) => RAR[l.ri].n + (l.art >= 0 ? " · " + ART[l.art].n : "");

export function labelHTML(l: Label) {
  return `<div class="label${l.art >= 0 ? " anim" : ""}" style="--r:${RAR[l.ri].c}">
  <span class="tag">${rarName(l)}</span>
  <div class="nm">${l.name}</div>
  <div class="row"><span>Label ID: ${l.id}</span><span>Dept ${l.dept.id}</span></div>
  <div class="code">${codeSVG(l)}</div>
  <div class="bars">${bars(l)}</div>
  <div class="ft"><span>UPC: ...${l.upc}</span><span>CASE PACK: ${l.pack}</span></div>
  <div class="ft"><span>${l.loc}</span><span>EXP: S${S.shift + l.left - 1}</span></div></div>`;
}

export function miniHTML(l: Label, cur = false) {
  const inBook = l.art >= 0 && S.book[l.art] === l;
  return `<div class="mini${cur ? " cur" : ""}" style="--r:${RAR[l.ri].c}" title="${l.name}"><div>${l.name}</div>${codeSVG(l, 'preserveAspectRatio="xMinYMid meet"')}<div class="d">${inBook
    ? `<span>${rarName(l)}</span>`
    : `<span>D${l.dept.id} · ${money(priceOf(l))}</span><span>${l.left <= 1 ? "exp now" : l.left + " sh"}</span>`}</div></div>`;
}

/** the Shift screen card: product name, rarity and the big code. everything else is in details */
export function cardHTML(l: Label, unbox = false) {
  return `<div class="card ${unbox ? "unbox r" + l.ri : "enter"}${l.art >= 0 ? " anim" : ""}" style="--r:${RAR[l.ri].c}" role="button" tabindex="0" aria-label="${l.name}, ${rarName(l)}. Show details">
  <div class="ct"><span class="nm">${l.name}</span><span class="tag">${rarName(l)}</span></div>
  <div class="code">${codeSVG(l)}</div>${unbox ? CASE_FACE : ""}</div>`;
}

/** a small label sitting on the backroom shelf: just the name and the code */
export function shelfMiniHTML(l: Label, cls = "") {
  return `<span class="smini${cls}" style="--r:${RAR[l.ri].c}"><span class="nm">${l.name}</span>${codeSVG(l, 'preserveAspectRatio="xMidYMid meet"')}</span>`;
}

/** the cardboard flap that covers a new case until it is opened */
export const CASE_FACE = `<div class="caseface" aria-hidden="true"><i></i></div>`;
