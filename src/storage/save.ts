// The save: only the best score and the Shift screen layout for now, in localStorage.
// (A run in progress is not saved yet: reloading starts a new run.)
const BEST = "vizpick-best", LAYOUT = "vizpick-layout";

function get(k: string) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function set(k: string, v: string) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

export const loadBest = () => +(get(BEST) || 0);
export const saveBest = (v: number) => set(BEST, String(v));

export type Layout = "a" | "b" | "c";
export const loadLayout = (): Layout => { const v = get(LAYOUT); return v === "b" || v === "c" ? v : "a"; };
export const saveLayout = (v: Layout) => set(LAYOUT, v);
