import { back, busy, redrawInstall, toast } from "../ui/screens";
import { IS_WEB } from "./channel";
import { inIosBrowser, standalone } from "./ios";

// ---------------------------------------------------------------------------
// VIZ PICK WEB — the build people add to their Home Screen. In every other build this does nothing.
// ---------------------------------------------------------------------------

/** Chrome's own install question, kept until someone asks for it. Not every browser has one, and Chrome
 *  has it only after a tap and about 30 seconds on the page, so it often comes after the game's tip */
interface InstallPrompt extends Event { prompt(): Promise<unknown>; userChoice?: Promise<{ outcome: string }> }
let question: InstallPrompt | null = null;
if (IS_WEB) {
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); question = e as InstallPrompt; redrawInstall(); });
  window.addEventListener("appinstalled", () => { question = null; });
}
const UA = navigator.userAgent, ANDROID = /Android/.test(UA);
/** the page is open inside another app (a QR scanner, a chat), which can't add it to the Home Screen */
const IN_APP = ANDROID && /; wv\)|FBAN|FBAV|Instagram|\bLine\//.test(UA);
export const SAMSUNG = /SamsungBrowser/.test(UA);
export const CHROME = ANDROID && !IN_APP && /Chrome\//.test(UA) && !/SamsungBrowser|EdgA|OPR\/|DuckDuckGo|YaBrowser/.test(UA);

/** how this browser adds the game to the Home Screen: its button, its menu, or only in Chrome ("inapp").
 *  null = it is there already, or it can't */
export function installWay(): "ios" | "button" | "menu" | "inapp" | null {
  if (inIosBrowser()) return "ios";
  if (!IS_WEB || standalone()) return null;
  return question ? "button" : IN_APP ? "inapp" : ANDROID ? "menu" : null;
}
/** Chrome takes a while to add the app and shows little of it, so say that it is on its way */
export async function askBrowserToInstall() {
  const q = question; question = null;           // it can be asked only once
  try {
    await q?.prompt();
    if ((await q?.userChoice)?.outcome === "accepted") toast("Adding it. It can take a minute to show up.");
  } catch (e) { redrawInstall(true); }
}
const page = () => location.origin + location.pathname;
/** an Android link that opens this page in Chrome */
export function openChrome() {
  location.href = `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`;
}
export async function copyLink() {
  try { await navigator.clipboard.writeText(page()); toast("Link copied. Paste it in Chrome."); }
  catch (e) { toast(`Type this in Chrome: ${page().replace("https://", "")}`); }
}

const AWAY = 60000;
/** tools/web/sw.js keeps the whole game on the phone. A newer version downloads in the background and
 *  starts when nobody is in the middle of something: before the first tap, or back after a while */
function keepOffline() {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  let taps = 0, left = 0;
  addEventListener("pointerdown", () => { taps++; }, true);
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(reg => {
    const start = () => {
      const next = reg.waiting;
      if (!next || !reg.active || busy()) return;
      // it takes a moment. if you tapped meanwhile, this page stays and the next start is the new version
      const before = taps;
      next.addEventListener("statechange", () => { if (next.state === "activated" && taps === before) location.reload(); });
      next.postMessage("start");
    };
    start();
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      w?.addEventListener("statechange", () => { if (w.state === "installed" && !taps) start(); });
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { left = Date.now(); return; }
      if (Date.now() - left < AWAY) return;
      start(); reg.update().catch(() => {});     // offline: keep playing this version
    });
  }).catch(() => {});
}

/** Android's back button closes what is open and then goes Home, like in the Android app. The browser
 *  only tells us about it when there is a page to go back to, so there is always one extra */
function backButton() {
  if (!standalone() || !/Android/.test(navigator.userAgent)) return;
  let extra = false;
  const add = () => { if (!extra) { extra = true; history.pushState(null, ""); } };
  document.addEventListener("click", add);
  addEventListener("popstate", () => { extra = false; if (back()) add(); });
}

export function initWeb() {
  if (!IS_WEB) return;
  navigator.storage?.persist?.().catch(() => {});   // ask the browser not to clear the book
  keepOffline(); backButton();
}
