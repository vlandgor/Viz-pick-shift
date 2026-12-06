// The save: only the best score for now, in localStorage.
// (A run in progress is not saved yet: reloading starts a new run.)
const BEST = "vizpick-best";

function get(k: string) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function set(k: string, v: string) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

export const loadBest = () => +(get(BEST) || 0);
export const saveBest = (v: number) => set(BEST, String(v));

