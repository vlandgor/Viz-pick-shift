import { back } from "../ui/screens";

// ---- inside the Android app (Capacitor). in a plain browser this does nothing.
// the hardware back button closes what is open, then goes back to the Home tab, then leaves the app.
export function appPlugin() {
  return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) || null;
}
export function initNative() {
  const App = appPlugin();
  if (!App || !App.addListener) return;
  App.addListener("backButton", () => {
    if (!back()) App.exitApp();
  });
}
