// What is on screen: the four tabs, and what can open over them (a panel from the bottom, a
// full-screen reveal, the scanner).
import { BATCH, LABELS, MAX_WAITING, RAR, REPRINT_COST, SETS } from "../config/data";
import type { Copy } from "../core/types";
import { $, esc, plural } from "../core/util";
import { BUILD, devOptions } from "../platform/dev";
import { inIosBrowser } from "../platform/ios";
import { S, bookCopy, canGive, count, def, dayNo, labelOf, labelsOf, collected, setOf } from "../game/game";
import { copyName, labelHTML } from "../render/label";
import { render } from "./render";
import { stopScan } from "./scan";
import { shine } from "./shine";
import { sfx, soundOn } from "./sound";

export type Tab = "home" | "print" | "book" | "swap";
export const TABS: Tab[] = ["home", "print", "book", "swap"];
export let tab: Tab = "home";

export function show(t: Tab) {
  closeOver(); tab = t;
  TABS.forEach(id => $(id).classList.toggle("on", id === t));
  document.querySelectorAll<HTMLElement>("#nav button").forEach(b => {
    if (b.dataset.tab === t) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  render(); $(t).scrollTop = 0;
}

const isOn = (id: string) => $(id).classList.contains("on");
/** a panel that must be answered (your name, on the first start) */
let locked = false;
/** what runs when the open reveal is closed */
let afterReveal: (() => void) | null = null;

export function closeOver() {
  if (locked) return;
  $("sheet").classList.remove("on"); $("scrim").classList.remove("on");
  if (isOn("scan")) { stopScan(); $("scan").classList.remove("on"); }
  if (isOn("reveal")) { $("reveal").classList.remove("on"); const f = afterReveal; afterReveal = null; f?.(); }
}
/** a reload now would interrupt something */
export const busy = () => ["sheet", "reveal", "scan"].some(isOn);
/** the Android back button. false = nothing left to close, so leave the app */
export function back(): boolean {
  if (locked) return false;
  if (busy()) { closeOver(); return true; }
  if (tab !== "home") { show("home"); return true; }
  return false;
}

function openSheet(html: string, label: string) {
  $("sheet").innerHTML = html; $("sheet").setAttribute("aria-label", label);
  $("sheet").classList.add("on"); $("scrim").classList.add("on"); $("sheet").scrollTop = 0;
}

/** the first start, or a change of name. the name is what a coworker sees in a swap */
export function askName(first = false) {
  openSheet(`<form id="nameForm"><h2>${first ? "Welcome to Viz Pick" : "Your name"}</h2>
 <p>${first ? "Print 5 labels a day, fill your book and swap spares with coworkers. " : ""}What should coworkers call you?</p>
 <input id="nameIn" maxlength="14" autocomplete="off" placeholder="First name or nickname" aria-label="Name" value="${esc(S.name)}">
 <button class="pri">${first ? "Start" : "Save"}</button></form>`, "Your name");
  locked = first;
  if (!first) $("nameIn").focus();
}
/** iPhone in a browser: how to add the game to the Home Screen. first = before the book is started */
export function askInstall(first = false) {
  openSheet(`<h2>Add Viz Pick to your Home Screen</h2>
 <p>It opens like an app, and your labels stay safe. Safari can delete them if you skip a week.</p>
 <ol class="how"><li>Open this page in Safari.</li><li>Tap Share. If you don't see it, tap ••• first.</li><li>Tap Add to Home Screen, then Add.</li><li>Open Viz Pick from your Home Screen.</li></ol>
 ${first ? "" : `<p>The Home Screen app starts a new book. The one here stays in this browser.</p>`}
 <button data-do="${first ? "playHere" : "close"}">${first ? "Play in the browser instead" : "Close"}</button>`, "Add to Home Screen");
  locked = first;
}
export function nameDone() { locked = false; closeOver(); }

const pctLast = (r: number) => BATCH[BATCH.length - 1][r];
export function openMenu() {
  openSheet(`<h2>Viz Pick</h2><div class="menu">
 <button data-do="rename"><span>Name</span><em>${esc(S.name)}</em></button>
 <button data-do="sound"><span>Sounds</span><em>${soundOn() ? "On" : "Off"}</em></button>${inIosBrowser() ? `
 <button data-do="install"><span>Add to Home Screen</span></button>` : ""}</div>
 ${devOptions() ? `<h3>Dev options</h3><div class="menu">
 <button data-do="unlock" role="switch" aria-checked="${!!S.unlocked}"><span>Unlock everything</span><em>${S.unlocked ? "On" : "Off"}</em></button>
 <button data-do="extra"><span>Get a regular pack</span><em>Random labels</em></button>
 <button data-do="showPack"><span>Get a show pack</span><em>Legendary last</em></button></div>` : ""}
 <h3>How it works</h3><ul class="how">
 <li>You get one free batch of ${BATCH.length} labels a day. Missed days wait, up to ${MAX_WAITING} batches.</li>
 <li>You choose the collection each batch comes from: ${SETS.map(s => s.short).join(", ")}.</li>
 <li>The last label is always Rare or better: ${[2, 3, 4].map(r => `${RAR[r].n} ${pctLast(r)}%`).join(", ")}.</li>
 <li>New labels go in your book. Extra copies are spares.</li>
 <li>Reprint ${REPRINT_COST} spares of one color into a random label a color higher. With ${REPRINT_COST} of the same label you choose it, except for a legendary. The spares and the new label are from the same collection.</li>
 <li>Swap a spare with a coworker, one for one, any color for any color.</li>
 <li>About 1 label in 20 is a misprint, marked ★.</li></ul>
 <div class="menu"><button class="danger" data-do="wipe"><span>Start over</span></button></div>
 <p class="fine" data-do="version">Made for fun by Playcebo Games. This is not a work app. Version ${__APP_VERSION__}.${BUILD ? `<br>${esc(BUILD)}` : ""}</p>`, "Menu");
}
export function confirmWipe() {
  openSheet(`<h2>Start over?</h2><p>Your whole book (${collected()} of ${LABELS.length}) and all your spares will be gone for good.</p>
 <div class="bt"><button data-do="close">Keep them</button><button class="danger" data-do="wipeYes">Start over</button></div>`, "Start over?");
}

/** one label from the book, big */
export function openLabel(id: number) {
  const c = bookCopy(id), l = labelOf(id)!;
  if (!c) {
    openSheet(`<h2 class="cap">${l.n}</h2><p>${SETS[setOf(id)].n}, ${RAR[l.r].n}. You're still missing this one. Ask your coworkers if someone has a spare.</p><button data-do="close">Close</button>`, l.n);
    return;
  }
  const n = count(id);
  openSheet(`<div class="cen"><div class="tilt">${labelHTML(c, "xl")}</div><p>${n > 1 ? `In your book, plus ${plural(n - 1, "spare")}.` : "In your book. No spares."}</p></div>
 <div class="bt"><button data-do="close">Close</button>${n > 1 ? `<button class="pri" data-do="offerOf" data-id="${id}">Offer a spare</button>` : ""}</div>`, l.n);
  shine($("sheet"));
}
/** the copy to offer for a label: a plain one before a misprint */
export function plainSpare(id: number): Copy | null {
  for (let v = 0; v < 5; v++) if (canGive({ id, v })) return { id, v };
  return null;
}

/** the big dark blue moment: a great label, or one you just got in a swap */
export function reveal(c: Copy, small: string, isNew: boolean, note: string, then?: () => void, chime = () => sfx.rare(def(c).r)) {
  const r = def(c).r;
  $("reveal").innerHTML = `<p>${small}</p><h1>${RAR[r].n}!</h1><div class="halo tilt" style="--g:${r === 4 ? "#ffc220" : RAR[r].c}">${labelHTML(c, "xl")}</div>
 <div class="new">${isNew ? "✓ New for your book" : "You already have this one"}</div><p class="odd">${note}</p><i class="grow"></i>
 <button data-do="stick">${isNew ? "Stick it in my book" : "Put it with my spares"}</button>`;
  $("reveal").setAttribute("aria-label", copyName(c));
  afterReveal = then ?? null;
  $("reveal").classList.add("on"); shine($("reveal")); chime();
}
export function showFinished(set: number) {
  $("reveal").innerHTML = `<p>All ${labelsOf(set).length} labels</p><h1>Set finished!</h1><div class="medal" aria-hidden="true">★</div>
 <div class="new">${SETS[set].n}</div><p class="odd">Day ${dayNo()}, ${plural(S.swaps, "swap")}. Your spares can still help a coworker finish.</p><i class="grow"></i><button data-do="close">Nice</button>`;
  $("reveal").setAttribute("aria-label", "Set finished"); afterReveal = null;
  $("reveal").classList.add("on"); sfx.rare(4);
}

let toastTimer = 0;
export function toast(msg: string) {
  $("toast").textContent = msg; $("toast").classList.add("on");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => $("toast").classList.remove("on"), 3200);
}
