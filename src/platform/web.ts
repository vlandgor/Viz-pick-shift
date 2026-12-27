import { askInstall, back, busy, idle, redrawInstall, toast } from "../ui/screens";
import { IS_WEB, storageKey } from "./channel";
import { inIosBrowser, standalone } from "./ios";

// ---------------------------------------------------------------------------
// VIZ PICK WEB — the build people add to their Home Screen. In every other build this does nothing.
// ---------------------------------------------------------------------------

/** Chrome's own install question, kept until someone asks for it. Not every browser has one, and Chrome
 *  has it only after a tap and about 30 seconds on the page */
interface InstallPrompt extends Event { prompt(): Promise<unknown>; userChoice?: Promise<{ outcome: string }> }
let question: InstallPrompt | null = null;
if (IS_WEB) {
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); question = e as InstallPrompt; redrawInstall(); offer(); });
  window.addEventListener("appinstalled", () => { question = null; toast("Added! Open it from your Home Screen."); });
}
const UA = navigator.userAgent, ANDROID = /Android/.test(UA);
/** the page is open inside another app (a QR scanner, a chat), which can't add it to the Home Screen */
const IN_APP = /; wv\)|FBAN|FBAV|Instagram|\bLine\//.test(UA);
const CHROME = ANDROID && !IN_APP && /Chrome\//.test(UA) && !/SamsungBrowser|EdgA|OPR\/|DuckDuckGo|YaBrowser/.test(UA);

/** how this browser adds the game to the Home Screen. "button" = one tap. "wait" = Chrome, before it has its
 *  button. "chrome" = another Android browser: only Chrome does it reliably. null = it is there already, or it can't */
export function installWay(): "ios" | "button" | "wait" | "chrome" | null {
  if (inIosBrowser()) return "ios";
  if (!IS_WEB || standalone()) return null;
  return question ? "button" : CHROME ? "wait" : ANDROID ? "chrome" : null;
}

// the game offers it by itself once, when the button works and nobody is in the middle of something
const ASKED = storageKey("install-asked");
let offering = 0;
function offer() {
  try { if (localStorage.getItem(ASKED)) return; } catch (e) { return; }
  clearInterval(offering);
  offering = window.setInterval(() => {
    if (!question || standalone()) { clearInterval(offering); return; }
    if (!idle()) return;
    clearInterval(offering);
    try { localStorage.setItem(ASKED, "1"); } catch (e) { /* private mode */ }
    askInstall();
  }, 700);
}
export async function askBrowserToInstall() {
  const q = question; question = null;           // it can be asked only once
  try {
    await q!.prompt();
    // Chrome takes a while and shows little of it, so say that it is on its way
    if ((await q!.userChoice)?.outcome === "accepted") toast("Adding it. This can take a minute.");
  } catch (e) { askInstall(false, true); }
}
/** opens this page in Safari, from another app on an iPhone. Like openChrome, it may not be allowed */
export function openSafari(failed: (link: string, copied: boolean) => void) { leave(`x-safari-${location.origin}${location.pathname}`, failed); }
/** the way out when a step isn't there: the link, to paste in Safari */
export async function copyLink() {
  const link = location.origin + location.pathname;
  try { await navigator.clipboard.writeText(link); toast("Link copied. Open Safari and paste it."); }
  catch (e) { toast(`Type this in Safari: ${link.replace("https://", "")}`); }
}
/** opens this page in Chrome. Not every app allows that, so the link is copied too, and failed() runs if
 *  the page is still here after a moment */
export function openChrome(failed: (link: string, copied: boolean) => void) {
  leave(`intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end`, failed);
}
function leave(to: string, failed: (link: string, copied: boolean) => void) {
  const link = location.origin + location.pathname;
  let copied = false;
  navigator.clipboard?.writeText(link).then(() => { copied = true; }, () => {});
  setTimeout(() => { if (!document.hidden && document.hasFocus()) failed(link.replace("https://", ""), copied); }, 1800);
  location.href = to;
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
