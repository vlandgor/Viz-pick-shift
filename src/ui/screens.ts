// What is on screen: the five tabs, and what can open over them (the menu from the left, see
// menu.ts, a panel from the bottom, a full-screen reveal, the scanner).
import { LABELS, RAR, SETS, TWIN } from "../config/data";
import type { Copy } from "../core/types";
import { $, esc, plural } from "../core/util";
import { S, printing, bookCopy, canGive, countOf, def, dayNo, hooks, labelOf, labelsOf, collected, setOf, spareOf, specials, today } from "../game/game";
import { copyName, labelHTML, miniHTML } from "../render/label";
import { backBtn, bookPage, render, setPage } from "./render";
import { reprintBack } from "./reprint";
import { stopScan } from "./scan";
import { shine } from "./shine";
import { stopStrip, stripMoves } from "./strip";
import { sfx } from "./sound";
import { buzz } from "./buzz";
import { menuBack } from "./menu";

export type Tab = "home" | "print" | "book" | "reprint" | "swap";
export const TABS: Tab[] = ["home", "print", "book", "reprint", "swap"];
export let tab: Tab = "home";

export function show(t: Tab) {
  if (S.intro) t = "print";
  stopStrip(); closeOver(); closeSpecials(); $("lab").classList.remove("on"); tab = t;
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
  ["sheet", "menu", "scrim"].forEach(id => $(id).classList.remove("on"));
  if (isOn("scan")) { stopScan(); $("scan").classList.remove("on"); }
  if (isOn("reveal")) { $("reveal").classList.remove("on"); const f = afterReveal; afterReveal = null; f?.(); }
}
/** a reload now would interrupt something */
export const busy = () => ["menu", "sheet", "reveal", "scan", "specials", "lab"].some(isOn) || stripMoves();
/** the Android back button. false = nothing left to close, so leave the app */
export function back(): boolean {
  if (locked) return false;
  if (isOn("menu") && menuBack()) return true;
  if (["menu", "sheet", "reveal", "scan"].some(isOn)) { closeOver(); return true; }
  if (isOn("specials")) { closeSpecials(); return true; }
  if (isOn("lab")) { $("lab").querySelector<HTMLElement>(".back")!.click(); return true; }
  if (tab === "reprint" && reprintBack()) { render(); return true; }
  if (tab === "book" && bookPage() !== null) { toShelf(); return true; }
  if (tab !== "home" && !S.intro) { show("home"); return true; }
  return false;
}

/** open the book at a set, and go back to the shelf where you left it */
let shelfTop = 0;
export function openSet(set: number) {
  shelfTop = tab === "book" ? $("book").scrollTop : 0;
  setPage(set); show("book");
}
export function toShelf() { setPage(null); render(); $("book").scrollTop = shelfTop; }

export function openSheet(html: string, label: string) {
  $("menu").classList.remove("on");
  $("sheet").innerHTML = html; $("sheet").setAttribute("aria-label", label);
  $("sheet").classList.add("on"); $("scrim").classList.add("on"); $("sheet").scrollTop = 0;
}

/** the first open: only the printer is there. once the first batch is out, the name is asked and the
 *  book opens (see the nameForm in input.ts) */
export function enterIntro() {
  if (!S.intro) return;
  show("print"); introDone();
}
/** the first batch is out and looked at: ask the name */
export function introDone() { if (S.intro && !printing()) askName(true); }
/** a change of name, or the end of the first open. the name is what a coworker sees in a swap */
export function askName(first = false) {
  openSheet(`<form id="nameForm"><h2>${first ? "Put them in your book" : "Your name"}</h2>
 <p>${first ? "Whose book is it? Coworkers see this name when you swap." : "What should coworkers call you?"}</p>
 <input id="nameIn" maxlength="14" autocomplete="off" placeholder="First name or nickname" aria-label="Name" value="${esc(S.name)}">
 <button class="pri">${first ? "Open my book" : "Save"}</button></form>`, "Your name");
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

/** the dev options are behind a code outside the Dev build */
export function askCode() {
  openSheet(`<form id="devForm"><h2>Dev options</h2><p>Type the code to turn them on.</p>
 <input id="devIn" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Code"><button class="pri">Turn on</button></form>`, "Dev options");
  $("devIn").focus();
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
  const n = spareOf(id), offer = n && !S.intro;
  openSheet(`<div class="cen"><div class="tilt">${labelHTML(c, "xl")}</div><p>${n ? `In your book, plus ${plural(n, "spare")}.` : "In your book. No spares."}</p></div>
 <div class="bt"><button data-do="close">Close</button>${offer ? `<button class="pri" data-do="offerOf" data-id="${id}">Offer a spare</button>` : ""}</div>`, l.n);
  shine($("sheet"));
}
/** the copy to offer for a label: a clean one before a twin. a special one is only offered from Specials */
export const plainSpare = (id: number): Copy | null => spareOf(id) ? { id, v: countOf({ id, v: 0 }) ? 0 : TWIN } : null;

// ---- Specials: a page over the tabs that nobody hears about before their first special label.
// it never says how many kinds there are, or what is still missing ----
const when = (day: number) => {
  const d = new Date(day * 864e5), y = d.getUTCFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC", ...(y ? { year: "numeric" } : {}) });
};
export function openSpecials() {
  const all = specials(); if (!all.length) return;
  closeOver();
  $("specials").innerHTML = `<header>${backBtn("specialsBack")}<b>Specials</b></header><div class="in"><div class="sps">${all.map(f =>
    `<button data-do="special" data-id="${f.id}" data-v="${f.v}" aria-label="${copyName(f)}">${labelHTML(f, "sm", f.day)}${f.from === undefined ? "" : `<small>${f.from ? `Swapped with ${esc(f.from)}` : "From a swap"}</small>`}${f.day ? `<small>${when(f.day)}</small>` : ""}</button>`).join("")}</div></div>`;
  $("specials").classList.add("on"); shine($("specials"));
  if (S.freshFind) { S.freshFind = false; hooks.changed(); }
}
export function closeSpecials() { $("specials").classList.remove("on"); }
/** one special label, big */
export function openSpecial(c: Copy) {
  const ok = canGive(c) && !S.intro;
  openSheet(`<div class="cen"><div class="tilt">${labelHTML(c, "xl")}</div><p>${canGive(c) ? "Keep it, or swap it with a coworker." : "It's your only copy, so it can't be swapped yet."}</p></div>
 <div class="bt"><button data-do="close">Close</button>${ok ? `<button class="pri" data-do="offerSpecial" data-id="${c.id}" data-v="${c.v}">Offer it</button>` : ""}</div>`, copyName(c));
  shine($("sheet"));
}

/** the big dark blue moment: a great label, or one you just got in a swap */
export function reveal(c: Copy, small: string, isNew: boolean, note: string, then?: () => void, chime = () => sfx.rare(def(c).r)) {
  const r = def(c).r;
  $("reveal").innerHTML = `<p>${small}</p><h1>${RAR[r].n}!</h1><div class="halo tilt" style="--g:${r === 4 ? "#ffc220" : RAR[r].c}">${labelHTML(c, "xl", today())}</div>
 <div class="new">${isNew ? "✓ New for your book" : "You already have this one"}</div><p class="odd">${note}</p><i class="grow"></i>
 <button data-do="stick" data-to="${isNew ? "book" : "swap"}">${isNew ? "Stick it in my book" : "Put it with my spares"}</button>`;
  $("reveal").className = `full t${r}`; $("reveal").setAttribute("aria-label", copyName(c));
  afterReveal = then ?? null;
  $("reveal").classList.add("on"); shine($("reveal")); chime(); buzz("great");
}
/** the label on the big screen shrinks into its tab: the book, or Swap for a spare */
export function stick(to: string) {
  const lab = $("reveal").querySelector<HTMLElement>(".lab"), icon = document.querySelector(`#nav [data-tab="${to}"] svg`);
  const from = lab?.parentElement!.getBoundingClientRect();
  closeOver();
  // the next big screen is up already (a finished set), or the phone asks for no motion
  if (!lab || !from || !icon?.getClientRects().length || isOn("reveal") || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const end = icon.getBoundingClientRect(), fly = document.createElement("div");
  fly.className = "fly"; fly.setAttribute("aria-hidden", "true");
  fly.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px`;
  lab.style.removeProperty("--u"); lab.style.removeProperty("--v");
  fly.append(lab); document.body.append(fly);
  const x = end.left + end.width / 2 - from.left - from.width / 2, y = end.top + end.height / 2 - from.top - from.height / 2;
  const a = fly.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: .8 }, { transform: `translate(${x}px,${y}px) scale(.08)`, opacity: 0 }], { duration: 480, easing: "cubic-bezier(.5,0,.3,1)" });
  a.onfinish = a.oncancel = () => fly.remove();
}
/** a full set: its picture labels, the best first */
export function showFinished(set: number, then?: () => void) {
  const best = labelsOf(set).filter(l => l.art).sort((a, b) => b.r - a.r);
  $("reveal").innerHTML = `<p>All ${labelsOf(set).length} labels</p><h1>Set finished!</h1><div class="new">${SETS[set].n}</div>
 <div class="best">${best.map(l => miniHTML(l, bookCopy(l.id), 0, `tabindex="-1"`, l.r === 4 ? "top" : "")).join("")}</div>
 <p class="odd">Day ${dayNo()}, ${plural(S.swaps, "swap")}. Your spares can still help a coworker finish.</p><i class="grow"></i><button data-do="close">Nice</button>`;
  $("reveal").className = "full t4 fin"; $("reveal").setAttribute("aria-label", "Set finished"); afterReveal = then ?? null;
  $("reveal").classList.add("on"); shine($("reveal")); sfx.rare(4); buzz("great");
}

let toastTimer = 0;
export function toast(msg: string) {
  $("toast").textContent = msg; $("toast").classList.add("on");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => $("toast").classList.remove("on"), 3200);
}
