// The save: the whole game, in localStorage, written after every change.
// (The store version of the game used the key "vizpick-game". It is left alone.)
import { storageKey } from "../platform/channel";

const KEY = storageKey("cards");

export function loadGame(): unknown {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch (e) { return null; }
}
export function saveGame(state: unknown) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
}
