import { backFromDialog, dialogOpen, show, view } from "../ui/screens";

// ---- inside the Android app (Capacitor). in a plain browser this does nothing.
// the hardware back button closes the dialog or the details panel, then goes back to the Shift tab, then leaves the app.
export function appPlugin() {
  return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) || null;
}
export function initNative() {
  const App = appPlugin();
  if (!App || !App.addListener) return;
  App.addListener("backButton", () => {
    if (dialogOpen()) return backFromDialog();
    if (view() !== "play") return show("play");
    App.exitApp();
  });
}
