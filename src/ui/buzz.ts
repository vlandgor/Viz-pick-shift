// A light vibration, on phones that have it (Android; an iPhone ignores it). Very short: it should
// feel like paper leaving a printer. The menu turns it off; the choice is kept on the device.
import { storageKey } from "../platform/channel";

const KEY = storageKey("buzz");
let on = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } })();

export const canBuzz = () => typeof navigator.vibrate === "function" && matchMedia("(pointer:coarse)").matches;
export const buzzOn = () => on;
export function setBuzz(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch (e) { /* private mode */ }
}
/** label = one is out of the printer. bump = the printer stops, or a stamp comes down. great = the big screen: a rare label, a swap, a full set */
export function buzz(what: "label" | "bump" | "great") {
  if (on && canBuzz()) navigator.vibrate(what === "label" ? 12 : what === "bump" ? 20 : [14, 70, 22]);
}
