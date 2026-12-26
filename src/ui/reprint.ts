// The Reprint tab: choose what to make, pick the spares, see what they make, print it.
import { MISPRINTS, RAR, REPRINT_CHOOSE_MAX, REPRINT_COST, SETS } from "../config/data";
import type { Copy } from "../core/types";
import { count, def, labelOf, labelsOf, setOf } from "../game/game";
import { canAdd, fill, result, usable, usableCount, valid } from "../game/reprint";
import { labelHTML, miniHTML } from "../render/label";
import { PRINTER_TOP, backBtn, foot } from "./render";

let tray: Copy[] = [];
/** the colour being used up. null = still choosing what to make */
let from: number | null = null;
export function setFrom(r: number | null) { tray = []; pick = null; from = r; }
/** the label chosen, when all of the tray is the same label */
let pick: number | null = null;
/** the label that just came out. fresh = its slide hasn't played yet */
let out: { c: Copy; isNew: boolean; fresh: boolean } | null = null;

/** back to the list of what to make. false = it is on screen already, or a new label is */
export function reprintBack(): boolean { if (out || from === null) return false; setFrom(null); return true; }

export function resetReprint() { tray = []; pick = null; out = null; from = null; }
export function trayAdd(c: Copy) { if (canAdd(tray, c)) tray.push(c); }
export function trayRemove(k: number) { tray.splice(k, 1); pick = null; }
/** put in every plain spare that fits. returns what to tell the player if the tray isn't full */
export function trayFill(r: number): string {
  tray = fill(r, tray);
  if (tray.length === REPRINT_COST) return "";
  return usable(r, tray).length ? "Misprints only go in if you tap them." : `That's all you have. It takes ${REPRINT_COST}.`;
}
export function setPick(id: number) { pick = id; }
/** what is in the tray, to send to the server */
export const order = () => ({ tray: [...tray], pick: pick ?? undefined });
/** the new label came: the tray is empty and the label slides out */
export function reprinted(c: Copy, isNew: boolean) { tray = []; pick = null; out = { c, isNew, fresh: true }; }

const dot = (r: number) => `<i style="background:${RAR[r].c}"></i>`;

function done() {
  const { c, isNew, fresh } = out!; out!.fresh = false;
  // an Epic or a Legendary only peeks out: the big reveal shows it, and closing that ends this
  if (def(c).r >= 3) return `${PRINTER_TOP}<div class="feedbox"><div class="feed peek ${fresh ? "slide" : ""}" aria-hidden="true">${labelHTML(c)}</div></div>`;
  return `${PRINTER_TOP}<div class="feedbox"><div class="feed ${fresh ? "slide" : ""}">${labelHTML(c)}</div></div>
 <div class="note ${fresh ? "late" : ""}"><b>${isNew ? "New for your book" : "You already have this one"}</b><span>${c.v ? `And it's a misprint: ${MISPRINTS[c.v].toLowerCase()}!` : isNew ? "It's stuck in and safe." : "It goes to your spares."}</span></div>
 ${foot(`<button class="pri" data-do="reDone">Done</button>`)}`;
}

/** a small drawing: a pile of labels of one colour, or the one that comes out, still a secret */
const card = (r: number, x: number, y: number, rot: number, secret = false) => `<g transform="translate(${x} ${y}) rotate(${rot} 19 15)"><rect width="38" height="30" rx="4" fill="#fff" stroke="#d5dae2"/><path d="M0 26h38a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" fill="${RAR[r].c}"/>${secret
  ? `<rect x="4" y="4" width="30" height="19" rx="2" fill="${RAR[r].c}"/><text x="19" y="18.500" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">?</text>`
  : `<path d="M4 4h14v14H4zM20 4h14v14H20z" fill="${RAR[r].c}"/><path d="M7 7h4v3H7zM12 12h3v3h-3zM23 11h3v4h-3zM28 7h3v4h-3z" fill="#fff"/>`}</g>`;
const recipe = (r: number) => `<svg class="rcp" viewBox="0 0 132 46" aria-hidden="true">${card(r, 4, 9, -9)}${card(r, 12, 8, 7)}${card(r, 9, 7, -1)}<path d="M61 23h16M71 17l6 6-6 6" fill="none" stroke="#2e2f32" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${card(r + 1, 88, 7, 0, true)}</svg>`;

const ARROW = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;

/** first: which better label to make. a tap on the card opens it, also without
 *  enough spares: then it has an arrow in place of Make */
function menu() {
  const rows = [0, 1, 2, 3].map(r => {
    const n = usableCount(r), need = REPRINT_COST, ok = n >= need;
    return `<button class="cd rcd" data-do="reFrom" data-r="${r}">${recipe(r)}<span><b>1 ${RAR[r + 1].n}</b><small>${ok ? `from ${need}` : `${n} of ${need}`} ${RAR[r].n}</small>${ok ? "" : `<div class="pb"><i style="width:${n / need * 100}%"></i></div>`}</span>${ok ? `<em>Make</em>` : ARROW}</button>`;
  }).join("");
  return `<h1>Make a better label</h1><div class="yl"></div><p class="lead">Trade in your spares and print one label a color higher. Your book stays safe.</p>
 ${rows}`;
}

export function reprintView(): string {
  if (out) return done();
  if (from === null) return menu();
  if (!valid(tray)) { tray = []; pick = null; }
  const k = from, need = REPRINT_COST, res = result(tray), left = need - tray.length, cs = usable(k, tray), better = RAR[k + 1].n;
  const body = res?.choose
    ? `<div class="sh">${dot(res.r)}<b>Pick your ${better} label</b></div><p class="hint">${need} of the same label, so you choose one from its collection, ${SETS[setOf(tray[0].id)].short}.</p>
 <div class="gr">${labelsOf(setOf(tray[0].id)).filter(l => l.r === res.r).map(l => miniHTML(l, count(l.id) ? { id: l.id, v: 0 } : null, count(l.id) - 1, `data-do="rePick" data-id="${l.id}" aria-pressed="${pick === l.id}"`, pick === l.id ? "fresh" : "")).join("")}</div>`
    : `<div class="cd rcd">${recipe(k)}<p>${need} ${RAR[k].n} spares make 1 random ${better}.${k + 1 <= REPRINT_CHOOSE_MAX ? ` <b>All the same label? You choose it.</b>` : ""}</p></div>
 <div class="sh">${dot(k)}<b>Your ${RAR[k].n} spares</b>${left && cs.length ? `<button class="fillb" data-do="reFill" data-r="${k}">Fill for me</button>` : ""}</div>
 ${cs.length || tray.length ? "" : `<p class="empty">No ${RAR[k].n} spares yet. When you print a label you already have, it shows up here.</p>`}
 <div class="gr ${left ? "" : "dim"}">${cs.map(c => miniHTML(labelOf(c.id)!, c, c.n, `data-do="reAdd" data-id="${c.id}" data-v="${c.v}"`)).join("")}</div>`;
  const slots = Array.from({ length: need }, (_, i) => tray[i]
    ? miniHTML(def(tray[i]), tray[i], 0, `data-do="reOut" data-k="${i}"`) : `<div class="slotx"></div>`).join("");
  const go = !res ? `<button class="pri" disabled>${tray.length ? `Add ${left} more` : `Tap ${need} spares to add them`}</button>`
    : res.choose && pick === null ? `<button class="pri" disabled>Pick a label above</button>`
    : `<button class="pri" data-do="reGo">${res.choose ? `Reprint as ${labelOf(pick!)!.n}` : `Reprint for a random ${better}`}</button>`;
  return `<div class="wide"><div class="bh">${backBtn("reBack")}<h1>Make 1 ${better}</h1></div>${body}</div><i class="grow"></i>
 <div class="foot dock"><div class="gr tray">${slots}</div>${go}</div>`;
}
