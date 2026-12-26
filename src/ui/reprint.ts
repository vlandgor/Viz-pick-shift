// The Reprint side of the Print tab: pick the spares, see what they make, print it.
import { MISPRINTS, RAR, REPRINT_COST, SETS } from "../config/data";
import type { Copy } from "../core/types";
import { S, count, def, labelOf, labelsOf } from "../game/game";
import { canAdd, cost, fill, reprint, result, usable, usableCount, valid } from "../game/reprint";
import { labelHTML, miniHTML } from "../render/label";
import { PRINTER_TOP, foot } from "./render";

let tray: Copy[] = [];
/** the label chosen, when all of the tray is the same label */
let pick: number | null = null;
/** the label that just came out. fresh = its slide hasn't played yet */
let out: { c: Copy; isNew: boolean; fresh: boolean } | null = null;

/** a reprinted label is on screen, until Done */
export const reprintOut = () => !!out;

export function resetReprint() { tray = []; pick = null; out = null; }
export function trayAdd(c: Copy) { if (canAdd(tray, c)) tray.push(c); }
export function trayRemove(k: number) { tray.splice(k, 1); pick = null; }
/** false if there weren't enough plain spares to fill it */
export function trayFill(r: number) { tray = fill(S.set, r, tray); return tray.length === REPRINT_COST[r]; }
export function setPick(id: number) { pick = id; }
export function runReprint() {
  const cs = tray, p = pick ?? undefined;
  // the redraw inside reprint() must already show an empty tray
  tray = []; pick = null;
  const res = reprint(cs, p);
  if (!res) { tray = cs; return null; }
  out = { ...res, fresh: true };
  return res;
}

const dot = (r: number) => `<i style="background:${RAR[r].c}"></i>`;

function done() {
  const { c, isNew, fresh } = out!; out!.fresh = false;
  // an Epic or a Legendary only peeks out: the big reveal shows it, and closing that ends this
  if (def(c).r >= 3) return `${PRINTER_TOP}<div class="feedbox"><div class="feed peek ${fresh ? "slide" : ""}" aria-hidden="true">${labelHTML(c)}</div></div>`;
  return `${PRINTER_TOP}<div class="feedbox"><div class="feed ${fresh ? "slide" : ""}">${labelHTML(c)}</div></div>
 <div class="note ${fresh ? "late" : ""}"><b>${isNew ? "New for your book" : "You already have this one"}</b><span>${c.v ? `And it's a misprint: ${MISPRINTS[c.v].toLowerCase()}!` : isNew ? "It's stuck in and safe." : "It goes to your spares."}</span></div>
 ${foot(`<button class="pri" data-do="reDone">Done</button>`)}`;
}

export function reprintView(): string {
  if (out) return done();
  if (!valid(tray)) { tray = []; pick = null; }
  const res = result(tray), r = tray.length ? def(tray[0]).r : -1;
  let body: string;
  if (res?.choose) {
    body = `<div class="sh">${dot(res.r)}<b>Pick your ${RAR[res.r].n} label</b></div><p class="hint">${tray.length} of the same label, so you choose what comes out.</p>
 <div class="gr">${labelsOf(S.set).filter(l => l.r === res.r).map(l => miniHTML(l, count(l.id) ? { id: l.id, v: 0 } : null, count(l.id) - 1, `data-do="rePick" data-id="${l.id}" aria-pressed="${pick === l.id}"`, pick === l.id ? "fresh" : "")).join("")}</div>`;
  } else {
    body = [0, 1, 2, 3].filter(k => r < 0 || k === r).map(k => {
      const n = usableCount(S.set, k), cs = usable(S.set, k, tray); if (!n) return "";
      const need = REPRINT_COST[k], enough = n >= need;
      return `<div class="sh">${dot(k)}<b>${RAR[k].n}</b><em>${need} make 1 ${RAR[k + 1].n}</em>${enough ? tray.length < need ? `<button class="fillb" data-do="reFill" data-r="${k}">Fill for me</button>` : "" : `<span>${n} of ${need} spares</span>`}</div>
 <div class="gr ${enough && tray.length < need ? "" : "dim"}">${cs.map(c => miniHTML(labelOf(c.id)!, c, c.n, `data-do="reAdd" data-id="${c.id}" data-v="${c.v}"${enough ? "" : " disabled"}`)).join("")}</div>`;
    }).join("") || `<p class="empty">You have no ${SETS[S.set].short} spares to reprint yet. When you print a label you already have, it shows up here.</p>`;
  }
  const need = cost(tray), left = need - tray.length;
  const slots = Array.from({ length: need }, (_, k) => tray[k]
    ? miniHTML(def(tray[k]), tray[k], 0, `data-do="reOut" data-k="${k}"`) : `<div class="slotx"></div>`).join("");
  const go = !res ? `<button class="pri" disabled>${tray.length ? `Add ${left} more` : "Pick spares of one color"}</button>`
    : res.choose && pick === null ? `<button class="pri" disabled>Pick a label above</button>`
    : `<button class="pri" data-do="reGo">${res.choose ? `Reprint as ${labelOf(pick!)!.n}` : `Reprint for a random ${RAR[res.r].n}`}</button>`;
  const lead = `<p class="lead">Spares of one color make 1 label a color higher. All the same label? You choose it.</p>`;
  return `<div class="wide">${res?.choose ? "" : lead}${body}</div><i class="grow"></i>
 <div class="foot dock"><div class="gr five">${slots}</div>${go}</div>`;
}
