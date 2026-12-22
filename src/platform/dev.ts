import { busy } from "../ui/screens";
import { appPlugin } from "./native";

// ---------------------------------------------------------------------------
// DEV CHANNEL — the build on GitHub Pages that the "Viz Pick Shift Dev" app loads. The
// "Dev web build" workflow builds it on every merge to main, with VITE_CHANNEL=dev,
// VITE_COMMIT=<sha> and VITE_BRANCH=<branch>.
// Every other build (the Play app, npm run dev) leaves IS_DEV false and this does nothing.
// ---------------------------------------------------------------------------
export const IS_DEV = import.meta.env.VITE_CHANNEL === "dev";
const COMMIT = String(import.meta.env.VITE_COMMIT || "local").slice(0, 7);
const BRANCH = String(import.meta.env.VITE_BRANCH || "");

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
  // which commit is running: small in the header, with the branch as a tooltip
  const tag = document.getElementById("devtag")!;
  tag.textContent = "DEV " + COMMIT; tag.title = BRANCH;

  const App = appPlugin();
  if (App && App.addListener) App.addListener("resume", checkForUpdate);
  checkForUpdate();                            // a cold start can come from the cache too
}
