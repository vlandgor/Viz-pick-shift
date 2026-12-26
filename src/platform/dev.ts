import { busy } from "../ui/screens";
import { appPlugin } from "./native";

// ---------------------------------------------------------------------------
// DEV CHANNEL — the build on GitHub Pages that the "Viz Pick Shift Dev" app loads. The
// "Dev web build" workflow builds it on every merge to main, with VITE_CHANNEL=dev,
// VITE_COMMIT=<sha> and VITE_BRANCH=<branch>.
// Every other build (the Play app, npm run dev) leaves IS_DEV false and only the menu's
// dev options are left, hidden (see below).
// ---------------------------------------------------------------------------
export const IS_DEV = import.meta.env.VITE_CHANNEL === "dev";
const COMMIT = String(import.meta.env.VITE_COMMIT || "local").slice(0, 7);
const BRANCH = String(import.meta.env.VITE_BRANCH || "");
/** which build is running, for the last line of the menu. empty outside the Dev build */
export const BUILD = IS_DEV ? ["Dev build", BRANCH, COMMIT].filter(Boolean).join(" · ") : "";

// The dev options in the menu (unlock everything, extra packs). Always there in the Dev build.
// In every other build they are hidden until the version line in the menu is tapped 5 times, and
// 5 more taps hide them again.
const KEY = "vizpick-dev", TAPS = 5;
let shown = IS_DEV, taps = 0, lastTap = 0;
try { shown ||= localStorage.getItem(KEY) === "1"; } catch (e) { /* private mode */ }
export const devOptions = () => shown;
/** the version line was tapped. true = the options just appeared or went away */
export function versionTap(now = Date.now()): boolean {
  if (IS_DEV) return false;
  taps = now - lastTap < 1500 ? taps + 1 : 1; lastTap = now;
  if (taps < TAPS) return false;
  taps = 0; shown = !shown;
  try { localStorage.setItem(KEY, shown ? "1" : "0"); } catch (e) { /* private mode */ }
  return true;
}

// GitHub Pages lets browsers cache the page for up to 10 minutes, so a fresh deploy can
// open as the previous build. on start and on resume, ask for version.json (never cached);
// if a newer commit is live, reload with ?v=<commit>, which the cache has never seen.
// never while a scan or a reveal is open. everything else is saved, so a reload loses nothing.
// a guard stops a reload loop if Pages itself is still serving the old build.
function checkForUpdate() {
  fetch("./version.json?t=" + Date.now(), { cache: "no-store" })
    .then(r => r.ok ? r.json() : null)
    .then((v: { commit?: string } | null) => {
      if (!v || !v.commit || v.commit.slice(0, 7) === COMMIT) return;
      if (busy()) return;                      // the next resume checks again
      let tried = "";
      try { tried = sessionStorage.getItem("devReload") || ""; } catch (e) { /* ignore */ }
      if (tried === v.commit) return;          // already tried this one: don't loop
      try { sessionStorage.setItem("devReload", v.commit); } catch (e) { /* ignore */ }
      location.replace(location.pathname + "?v=" + v.commit.slice(0, 7));
    })
    .catch(() => {});                          // offline: keep playing this build
}

export function initDev() {
  if (!IS_DEV) return;
  const App = appPlugin();
  if (App && App.addListener) App.addListener("resume", checkForUpdate);
  checkForUpdate();                            // a cold start can come from the cache too
}
