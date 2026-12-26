// The last thing the server sent, so the book opens at once and also without internet. It is only
// a copy: changing it changes nothing in the game.
import type { GameState } from "../core/types";
import { storageKey } from "../platform/channel";

const KEY = storageKey("book");

export function loadCopy(): GameState | null {
  try { const g = JSON.parse(localStorage.getItem(KEY) ?? "null"); return g?.have ? g : null; } catch (e) { return null; }
}
export function saveCopy(state: GameState | null) {
  try { if (state) localStorage.setItem(KEY, JSON.stringify(state)); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ }
}
