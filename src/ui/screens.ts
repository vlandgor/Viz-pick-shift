// What is on screen: the five tabs, and what can open over them (the menu from the left, see
// menu.ts, a panel from the bottom, a full-screen reveal, the code to share the game, the scanner).
import { LABELS, RAR, SETS, TWIN } from "../config/data";
import { APP_NAME } from "../platform/channel";
import { iosSteps } from "../platform/ios";
import { installWay } from "../platform/web";
import type { Copy } from "../core/types";
import { $, esc, plural } from "../core/util";
import { S, bookCopy, canGive, clock, countOf, def, dayNo, hooks, labelOf, labelsOf, collected, intro, printing, setOf, spareOf, specials } from "../game/game";
import { copyName, labelHTML, miniHTML } from "../render/label";
import { backBtn, bookPage, qrSvg, render, setPage } from "./render";
import { reprintBack } from "./reprint";
import { stopScan } from "./scan";
import { shine } from "./shine";
import { stopStrip, stripMoves } from "./strip";
import { sfx } from "./sound";
import { buzz } from "./buzz";
import { X, menuBack } from "./menu";

export type Tab = "home" | "print" | "book" | "reprint" | "swap";
export const TABS: Tab[] = ["home", "print", "book", "reprint", "swap"];
export let tab: Tab = "home";

export function show(t: Tab) {
  if (intro()) t = "print";
  stopStrip(); closeOver(); closeSpecials(); tab = t;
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
  ["sheet", "menu", "scrim", "share"].forEach(id => $(id).classList.remove("on"));
  if (isOn("scan")) { stopScan(); $("scan").classList.remove("on"); }
  if (isOn("reveal")) { $("reveal").classList.remove("on"); const f = afterReveal; afterReveal = null; f?.(); }
}
/** a reload now would interrupt something */
export const busy = () => ["menu", "sheet", "reveal", "share", "scan", "specials"].some(isOn) || stripMoves();
/** the Android back button. false = nothing left to close, so leave the app */
export function back(): boolean {
  if (locked) return false;
  if (isOn("menu") && menuBack()) return true;
  if (["menu", "sheet", "reveal", "share", "scan"].some(isOn)) { closeOver(); return true; }
  if (isOn("specials")) { closeSpecials(); return true; }
  if (tab === "reprint" && reprintBack()) { render(); return true; }
  if (tab === "book" && bookPage() !== null) { toShelf(); return true; }
  if (tab !== "home" && !intro()) { show("home"); return true; }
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

const nameIn = (v = "") => `<input id="nameIn" name="username" maxlength="14" autocomplete="username" autocapitalize="words" spellcheck="false" placeholder="First name or nickname" aria-label="Name" value="${esc(v)}">`;
const passIn = (fresh: boolean) => `<input id="passIn" name="password" type="password" maxlength="72" autocomplete="${fresh ? "new" : "current"}-password" placeholder="Password${fresh ? ", 6 letters or more" : ""}" aria-label="Password">`;
/** a problem with a form, next to its button: a toast would be under the phone's keyboard */
export function formMsg(form: HTMLElement, msg: string) {
  const b = form.querySelector("button")!;
  let p = form.querySelector<HTMLElement>(".err");
  if (!p) { p = document.createElement("p"); p.className = "err"; p.setAttribute("role", "alert"); b.before(p); }
  p.textContent = msg;
}
/** the first open: only the printer is there. once the first batch is out, the player gives a name and a password and
 *  the book opens (see submit in input.ts) */
export function enterIntro() {
  if (!intro()) return;
  show("print"); introDone();
}
/** the first batch is out and looked at: ask the name */
export function introDone() { if (S.guest && S.batch && !printing()) welcome(); }
/** the end of the first open: a guest gets a name and a password ("new"). or sign in to a book from before */
export function welcome(way: "new" | "in" = "new") {
  // typed already: keep the name when going from one to the other
  const typed = (document.getElementById("nameIn") as HTMLInputElement | null)?.value ?? "";
  locked = false;
  openSheet(way === "new"
    ? `<form id="joinForm"><h2>Put them in your book</h2><p>Whose book is it? Coworkers see this name when you swap.</p>
 ${nameIn(typed)}${passIn(true)}<p>Pick a new password, not one you use at work. With your name and password you can open your book on any phone.</p>
 <button class="pri">Open my book</button></form><button class="link mid" data-do="toSignIn">I already have a book</button>`
    : `<form id="signForm"><h2>Welcome back</h2><p>Your name in the game and your password.</p>
 ${nameIn(typed)}${passIn(false)}<button class="pri">Sign in</button></form><button class="link mid" data-do="toJoin">I'm new here</button>`, way === "new" ? "Your name" : "Sign in");
  locked = true;
}
/** a change of name. it is what a coworker sees in a swap, and what you sign in with */
export function askName() {
  openSheet(`<form id="nameForm"><h2>Your name</h2><p>What should coworkers call you? You also sign in with it.</p>
 ${nameIn(S.name)}<button class="pri">Save</button></form>`, "Your name");
  $("nameIn").focus();
}
export function askPassword() {
  openSheet(`<form id="passForm"><h2>Change password</h2><p>You need it to open your book on another phone.</p>
 <input name="username" autocomplete="username" value="${esc(S.name)}" hidden>${passIn(true)}<button class="pri">Save</button></form>`, "Change password");
  $("passIn").focus();
}
export function confirmLeave() {
  openSheet(`<h2>Sign out?</h2><p>Your book stays in your account. To open it again you need your name, ${esc(S.name)}, and your password. If you forgot it, change it first.</p>
 <div class="bt"><button data-do="close">Stay</button><button class="pri" data-do="leaveYes">Sign out</button></div>`, "Sign out?");
}
/** in a browser: how to add the game to the Home Screen. first = before the book is started, where the app
 *  won't be in this browser. byHand = the button isn't coming */
let handTimer = 0;
const pic = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const SHARE = pic('<path d="M8 9.500H5.500v11h13v-11H16M12 15V3.500M8.500 7 12 3.500 15.500 7"/>');
const PAGE = pic('<rect x="4" y="4" width="16" height="9" rx="2"/><path d="M4 16.500h16M4 20h10"/>');
const PLUS = pic('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>');
export function askInstall(first = false, byHand = false) {
  const way = installWay(), add = `Add ${APP_NAME} to your Home Screen`;
  clearTimeout(handTimer);
  if (way === "chrome") {
    openSheet(`<h2>Open ${APP_NAME} in Chrome</h2><p>Chrome can add it to your Home Screen, so it opens like an app.${first ? "" : " Sign in there with the same name and password. It is the same book."}</p>
 <p class="err" id="noChrome" role="alert" hidden></p><button class="pri" data-do="openChrome">Open in Chrome</button>
 <button class="link mid" data-do="${first ? "playHere" : "close"}">${first ? "Play here instead" : "Close"}</button>`, "Open in Chrome");
    locked = first;
    return;
  }
  if (way === "button" || way === "wait") {
    // the app shares the sign-in with Chrome
    const hand = way === "wait" && byHand;
    openSheet(`<div data-install><h2>${add}</h2>${hand
      ? `<p>It may be there already. If it isn't:</p><ol class="how"><li>Tap ⋮ in the top corner.</li><li>Tap Add to Home screen.</li><li>Tap Install.</li></ol><button data-do="close">Close</button>`
      : `<p>It opens full screen like an app. Your labels come along.</p><div class="bt"><button data-do="close">Not now</button><button class="pri" data-do="addHome" ${way === "wait" ? "disabled" : ""}>${way === "wait" ? "Getting ready…" : "Add"}</button></div>`}</div>`, "Add to Home Screen");
    if (way === "wait" && !hand) handTimer = window.setTimeout(() => redrawInstall(true), 35000);
    return;
  }
  const kind = iosSteps(), stay = `<button class="link mid" data-do="${first ? "playHere" : "close"}">${first ? "Play in the browser instead" : "Close"}</button>`;
  const same = first ? "" : `<p>Sign in there with the same name and password. It is the same book.</p>`;
  if (kind === "app") {
    openSheet(`<h2>Open ${APP_NAME} in Safari</h2><p>This page is open inside another app. Safari can add it to your Home Screen, so it opens like an app.</p>${same}
 <p class="err" id="noChrome" role="alert" hidden></p><button class="pri" data-do="openSafari">Open in Safari</button>${stay}`, "Open in Safari");
    locked = first;
    return;
  }
  // an iPhone has no install button for web pages: it is always done by hand
  const share = `Tap <b>Share</b> ${SHARE}`;
  const start = kind === "27" ? [`Tap ${PAGE} on the left of the address bar. Not there? Hold your finger on the address.`, `${share}.`]
    : kind === "26" ? ["Tap <b>•••</b> on the right of the address bar.", `${share}.`]
    : [`${share} ${kind === "old" ? "at the bottom of the screen" : "next to the address"}.`];
  openSheet(`<h2>${add}</h2><p>It opens full screen, like an app. On ${kind === "ipad" ? "an iPad" : "an iPhone"} you add it by hand:</p>
 <ol class="how ios">${[...start, `Scroll down and tap <b>Add to Home Screen</b> ${PLUS}. Not there? Tap <b>View More</b> first.`,
    `${kind === "27" || kind === "26" ? "Leave <b>Open as Web App</b> on and tap" : "Tap"} <b>Add</b>.`].map(t => `<li>${t}</li>`).join("")}</ol>
 <p>Then open ${APP_NAME} from your Home Screen.</p>${same}
 <button data-do="copyLink">${kind === "other" ? "Use Safari instead: copy link" : "Can't find it? Copy the link for Safari"}</button>${stay}`, "Add to Home Screen");
  locked = first;
}
/** the button came, or it isn't coming: draw the panel again if it is still open */
export function redrawInstall(byHand = false) {
  if (isOn("sheet") && $("sheet").querySelector("[data-install]")) askInstall(false, byHand);
}
/** Chrome (or Safari, on an iPhone) didn't open: say how to get there */
export function noChrome(link: string, copied: boolean, app = "Chrome") {
  const p = document.getElementById("noChrome"); if (!p) return;
  p.hidden = false; p.textContent = copied ? `${app} didn't open. The link is copied: open ${app} and paste it.` : `${app} didn't open. Open it yourself and type: ${link}`;
}
/** a calm moment, to offer something */
export const idle = () => !document.hidden && !!S.name && !busy() && (tab === "home" || tab === "book");
export function nameDone() { locked = false; closeOver(); }

/** the dev options are behind a code outside the Dev build */
export function askCode() {
  openSheet(`<form id="devForm"><h2>Dev options</h2><p>Type the code to turn them on.</p>
 <input id="devIn" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Code"><button class="pri">Turn on</button></form>`, "Dev options");
  $("devIn").focus();
}
export function confirmWipe() {
  openSheet(`<h2>Start over?</h2><p>Your whole book (${collected()} of ${LABELS.length}) and all your spares will be gone for good. You keep your name, and your next batch comes on time.</p>
 <div class="bt"><button data-do="close">Keep them</button><button class="danger" data-do="wipeYes">Start over</button></div>`, "Start over?");
}


/** one label from the book, big */
export function openLabel(id: number) {
  const c = bookCopy(id), l = labelOf(id)!;
  if (!c) {
    openSheet(`<h2 class="cap">${l.n}</h2><p>${SETS[setOf(id)].n}, ${RAR[l.r].n}. You're still missing this one. Ask your coworkers if someone has a spare.</p><button data-do="close">Close</button>`, l.n);
    return;
  }
  const n = spareOf(id), offer = n && !intro();
  openSheet(`<div class="cen"><div class="tilt">${labelHTML(c, "xl")}</div><p>${n ? `In your book, plus ${plural(n, "spare")}.` : "In your book. No spares."}</p></div>
 <div class="bt"><button data-do="close">Close</button>${offer ? `<button class="pri" data-do="offerOf" data-id="${id}">Offer a spare</button>` : ""}</div>`, l.n);
  shine($("sheet"));
}
/** the copy to offer for a label: a clean one before a twin. a special one is only offered from Specials */
export const plainSpare = (id: number): Copy | null => spareOf(id) ? { id, v: countOf({ id, v: 0 }) ? 0 : TWIN } : null;

// ---- Specials: a page over the tabs that nobody hears about before their first special label.
// it never says how many kinds there are, or what is still missing ----
const when = (day: number) => {
  const d = new Date(day * 864e5), y = d.getUTCFullYear() !== clock().getFullYear();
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
  const ok = canGive(c) && !intro();
  openSheet(`<div class="cen"><div class="tilt">${labelHTML(c, "xl")}</div><p>${canGive(c) ? "Keep it, or swap it with a coworker." : "It's your only copy, so it can't be swapped yet."}</p></div>
 <div class="bt"><button data-do="close">Close</button>${ok ? `<button class="pri" data-do="offerSpecial" data-id="${c.id}" data-v="${c.v}">Offer it</button>` : ""}</div>`, copyName(c));
  shine($("sheet"));
}

/** the big dark blue moment: a great label, or one you just got in a swap */
export function reveal(c: Copy, small: string, isNew: boolean, note: string, then?: () => void, chime = () => sfx.rare(def(c).r)) {
  const r = def(c).r;
  $("reveal").innerHTML = `<p>${small}</p><h1>${RAR[r].n}!</h1><div class="halo tilt" style="--g:${r === 4 ? "#ffc220" : RAR[r].c}">${labelHTML(c, "xl", S.lastDay)}</div>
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

/** a QR code of this page's own address, for a coworker's camera. Viz Pick Web only: an app has no address */
export function openShare() {
  closeOver();
  $("share").innerHTML = `<button class="burger" data-do="close" aria-label="Close">${X}</button><h1>Viz Pick</h1><div class="yl"></div>
 <div class="bx">${qrSvg(new URL("./", location.href).href, "Code to open the game")}</div><p>Scan with your phone's camera</p>`;
  $("share").classList.add("on");
}

let toastTimer = 0;
export function toast(msg: string) {
  $("toast").textContent = msg; $("toast").classList.add("on");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => $("toast").classList.remove("on"), 3200);
}
