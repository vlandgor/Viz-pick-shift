// The four tabs (Shift, Shelf, Market, Book), the label details panel that slides up over the
// Shift tab, and the dialog.
import { DONE_EXTRA_X, DONE_X, SET_BONUS, ANIMALS } from "../config/data";
import type { Dept } from "../core/types";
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
function openDialog(html: string, button: string, onOk: () => void) {
  $("dlg").innerHTML = html + `<div class="btns"><button class="sell" id="dlgOk">${button}</button></div>`;
  $("over").classList.add("on");
  $("dlgOk").onclick = () => { closeDialog(); onOk(); };
}
/** what the Android back button does with the dialog open */
let dialogBack = () => closeDialog();
export function backFromDialog() { dialogBack(); }

export function showSetComplete(d: Dept) {
  dialogBack = closeDialog;
  openDialog(`<h2>${d.n} set complete!</h2><p class="price">+${money(SET_BONUS)}</p><p>From now on ${d.n} labels sell for ${DONE_X}× and extras for ${DONE_EXTRA_X}× regular.</p>`,
    "Nice", () => {});
}

export function showFinished(newBest: boolean) {
  const again = () => { closeDialog(); show("play"); newGame(); };
  dialogBack = again;
  const fc = Object.keys(S.found).length;
  openDialog(`<h2>Last shift done</h2><p class="price">${money(S.cash)}</p><p>${newBest ? "New best!" : "Best so far: $" + S.best}</p>
 <p>Sold ${S.soldN} cases, ${S.lost} expired, ${fc} of ${ANIMALS.length} animal codes found. Opened ${S.packs} sheets, earned ${money(S.earned)} in sales. Unsold stock left on the shelf counts for nothing.</p>`,
    "New game", again);
}
