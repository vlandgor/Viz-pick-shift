// The save: the whole game, in localStorage, written after every action. There is no last
// shift any more, so progress has to survive closing the app.
const KEY = "vizpick-game";

function get(k: string) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function set(k: string, v: string) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

export function loadGame(): unknown {
  const raw = get(KEY); if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
export const saveGame = (state: unknown) => set(KEY, JSON.stringify(state));
