// Drawing a label: the card on the Shift screen (the code, big), the full printed label in the
// details panel, and the mini one on the shelf and in the book.
import { ANIMALS, RAR } from "../config/data";
import type { Label } from "../core/types";
import { money, rng } from "../core/util";
import { S, priceOf } from "../game/game";

/** the two-block pixel code, or one wide block holding an animal */
export function codeSVG(l: Pick<Label, "animal" | "ri" | "seed">, attrs = "") {
  const ink = RAR[l.ri].c, paper = "#fbfaf6";
  if (l.animal >= 0) {
    const a = ANIMALS[l.animal].p; let px = "";
    a.forEach((row, y) => [...row.padEnd(16, ".")].slice(0, 16).forEach((ch, x) => {
      if (ch === "#") px += `<rect x="${2.5 + x}" y="${1 + y}" width="1.02" height="1.02"/>`;
    }));
    return `<svg viewBox="0 0 21 10" ${attrs}><rect x="1.5" width="18" height="10" fill="${ink}"/><g fill="${paper}">${px}</g></svg>`;
  }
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

const rarName = (l: Label) => RAR[l.ri].n + (l.animal >= 0 ? " · " + ANIMALS[l.animal].n : "");

export function labelHTML(l: Label) {
  return `<div class="label${l.animal >= 0 ? " anim" : ""}" style="--r:${RAR[l.ri].c}">
  <span class="tag">${rarName(l)}</span>
  <div class="nm">${l.name}</div>
  <div class="row"><span>Label ID: ${l.id}</span><span>Dept ${l.dept.id}</span></div>
  <div class="code">${codeSVG(l)}</div>
  <div class="bars">${bars(l)}</div>
  <div class="ft"><span>UPC: ...${l.upc}</span><span>CASE PACK: ${l.pack}</span></div>
  <div class="ft"><span>${l.loc}</span><span>EXP: S${S.shift + l.left - 1}</span></div></div>`;
}

export function miniHTML(l: Label, cur = false) {
  const inBook = S.book[l.name] === l;
  return `<div class="mini${cur ? " cur" : ""}" style="--r:${RAR[l.ri].c}" title="${l.name}"><div>${l.name}</div>${codeSVG(l, 'preserveAspectRatio="xMinYMid meet"')}<div class="d">${inBook
    ? `<span>${rarName(l)}</span>`
    : `<span>D${l.dept.id} · ${money(priceOf(l))}</span><span>${l.left <= 1 ? "exp now" : l.left + " sh"}</span>`}</div></div>`;
}

/** the Shift screen card: product name, rarity and the big code. everything else is in details */
export function cardHTML(l: Label) {
  return `<div class="card enter${l.animal >= 0 ? " anim" : ""}" style="--r:${RAR[l.ri].c}" role="button" tabindex="0" aria-label="${l.name}, ${rarName(l)}. Show details">
  <div class="ct"><span class="nm">${l.name}</span><span class="tag">${rarName(l)}</span></div>
  <div class="code">${codeSVG(l)}</div></div>`;
}
