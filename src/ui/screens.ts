// The three tabs (Shift, Ledger, Book), the panels that slide up over them (label details, the
// store, the manager's tasks), and the dialog.
import { ART, DONE_EXTRA_X, RAR, SET_BONUS } from "../config/data";
import type { Label, SetDef, TierDef } from "../core/types";
import { $, money } from "../core/util";
import { S, restart } from "../game/game";

export type View = "play" | "marketV" | "codesV" | "infoV" | "storeV" | "tasksV";
type Sheet = "infoV" | "storeV" | "tasksV";
const SHEETS: Sheet[] = ["infoV", "storeV", "tasksV"];
const isSheet = (v: View): v is Sheet => (SHEETS as View[]).includes(v);
let tab: Exclude<View, Sheet> = "play", sheet: Sheet | null = null;
/** the open tab, or the panel (label details, store) that is up over it */
export const view = (): View => sheet ?? tab;
/** called when a tab or panel opens, so it can redraw what only it shows */
export const panelHooks = { opened: (_v: View) => {} };

export function show(v: View) {
  sheet = isSheet(v) ? v : null;
  if (!isSheet(v)) tab = v;
  document.querySelectorAll<HTMLElement>(".view").forEach(e => e.classList.toggle("on", e.id === tab));
  SHEETS.forEach(id => $(id).classList.toggle("on", sheet === id));
  $("scrim").classList.toggle("on", !!sheet);
  document.querySelectorAll<HTMLElement>("#nav button").forEach(b => {
    if (b.dataset.v === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  if (v !== "play") document.getElementById(v)!.scrollTop = 0;
  // Rosa's speech bubble and a shelf price only belong to the Shift screen
  $("bubble").classList.remove("on");
  document.querySelectorAll(".pricepop").forEach(e => e.remove());
  panelHooks.opened(v);
}

export const dialogOpen = () => $("over").classList.contains("on");
export function closeDialog() { $("over").classList.remove("on"); }
function openDialog(html: string, button: string, onOk: () => void, cancel = "") {
  $("dlg").innerHTML = html + `<div class="btns${cancel ? " two" : ""}">${cancel ? `<button id="dlgNo">${cancel}</button>` : ""}<button class="sell" id="dlgOk">${button}</button></div>`;
  $("over").classList.add("on");
  $("dlgOk").onclick = () => { closeDialog(); onOk(); };
  if (cancel) $("dlgNo").onclick = closeDialog;
}
/** what the Android back button does with the dialog open */
let dialogBack = () => closeDialog();
export function backFromDialog() { dialogBack(); }

/** selling a label that could go in the book asks first */
export function confirmSellCollectable(l: Label, price: number, onSell: () => void) {
  dialogBack = closeDialog;
  openDialog(`<h2>Sell this collectable?</h2><p>${RAR[l.ri].n} ${ART[l.art].n} ${S.book[l.art] ? "is better than the copy in your book" : "isn't in your book yet"}. Sell it for <b>${money(price)}</b> instead of collecting it?</p>`,
    "Sell", onSell, "Cancel");
}

export function showSetComplete(st: SetDef) {
  dialogBack = closeDialog;
  openDialog(`<h2>${st.n} page complete!</h2><p class="price">+${money(SET_BONUS)}</p><p>From now on extra ${st.n} cards sell for ${DONE_EXTRA_X}× to collectors.</p>`,
    "Nice", () => {});
}

/** the celebration when the store moves up a tier: what just opened */
export function showTierUp(t: TierDef) {
  dialogBack = closeDialog;
  openDialog(`<div class="celebrate"><div class="burst" aria-hidden="true">${"<i></i>".repeat(12)}</div>
 <small>Store upgraded</small><h2>Welcome to ${t.n}!</h2></div>
 <ul class="perks">${t.perks.map(p => `<li>${p}</li>`).join("")}</ul>`, "Let's go", () => {});
}

/** start a new store: asks first, since the old one is gone for good */
export function confirmRestart() {
  dialogBack = closeDialog;
  openDialog(`<h2>Start over?</h2><p>Your store, cash, upgrades and book are wiped and you start again as a corner store. Sold ${S.soldN} cases, ${Object.keys(S.book).length} of ${ART.length} cards so far.</p>`,
    "Start over", () => { show("play"); restart(); }, "Cancel");
}

/** a short message above the tab bar, e.g. when a replaced collectable is sold */
let toastTimer = 0;
export function showToast(msg: string) {
  const t = $("toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove("on"), 2600);
}
