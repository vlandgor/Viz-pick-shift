import { back, busy } from "../ui/screens";
import { IS_WEB } from "./channel";
import { inIosBrowser, standalone } from "./ios";

// ---------------------------------------------------------------------------
// VIZ PICK WEB — the build people add to their Home Screen. In every other build this does nothing.
// ---------------------------------------------------------------------------

/** Chrome's own install question, kept until someone asks for it. Not every browser has one */
interface InstallPrompt extends Event { prompt(): Promise<unknown> }
let question: InstallPrompt | null = null;
if (IS_WEB) {
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); question = e as InstallPrompt; });
  window.addEventListener("appinstalled", () => { question = null; });
}
/** how this browser adds the game to the Home Screen. null = it is there already, or it can't */
export function installWay(): "ios" | "button" | "menu" | null {
  if (inIosBrowser()) return "ios";
  if (!IS_WEB || standalone()) return null;
  return question ? "button" : /Android/.test(navigator.userAgent) ? "menu" : null;
}
export function askBrowserToInstall() {
  const q = question; question = null;           // it can be asked only once
  void q?.prompt();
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
