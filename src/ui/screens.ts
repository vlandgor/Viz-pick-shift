// The four tabs (Shift, Shelf, Market, Book), the label details panel that slides up over the
// Shift tab, and the dialog.
import { ART, DONE_EXTRA_X, RAR, SET_BONUS } from "../config/data";
import type { Label, SetDef } from "../core/types";
import { $, money } from "../core/util";
import { S, newGame } from "../game/game";

export type View = "play" | "shelfV" | "marketV" | "codesV" | "infoV";
let tab: Exclude<View, "infoV"> = "play", details = false;
/** the open tab, or "infoV" while the details panel is up */
export const view = (): View => details ? "infoV" : tab;
/** called when a tab or panel opens, so it can redraw what only it shows */
export const panelHooks = { opened: (_v: View) => {} };

export function show(v: View) {
  details = v === "infoV";
  if (v !== "infoV") tab = v;
  document.querySelectorAll<HTMLElement>(".view").forEach(e => e.classList.toggle("on", e.id === tab));
  $("infoV").classList.toggle("on", details); $("scrim").classList.toggle("on", details);
  document.querySelectorAll<HTMLElement>("#nav button").forEach(b => {
    if (b.dataset.v === tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  if (v !== "play") document.getElementById(v)!.scrollTop = 0;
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

export function showFinished(newBest: boolean) {
  const again = () => { closeDialog(); show("play"); newGame(); };
  dialogBack = again;
  const fc = Object.keys(S.book).length;
  openDialog(`<h2>Last shift done</h2><p class="price">${money(S.cash)}</p><p>${newBest ? "New best!" : "Best so far: $" + S.best}</p>
 <p>Sold ${S.soldN} cases, ${S.lost} expired, ${fc} of ${ART.length} collectables in the book. Opened ${S.packs} sheets, earned ${money(S.earned)} in sales. Unsold stock left on the shelf counts for nothing.</p>`,
    "New game", again);
}

/** a short message above the tab bar, e.g. when a replaced collectable is sold */
let toastTimer = 0;
export function showToast(msg: string) {
  const t = $("toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove("on"), 2600);
}
