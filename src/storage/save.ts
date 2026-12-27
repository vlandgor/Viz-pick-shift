// The save: the whole game, in localStorage, written after every change.
// (The store version of the game used the key "vizpick-game". It is left alone.)
const KEY = "vizpick-cards";
// the Dev build's Test lab: its own book, and its settings (ui/lab.ts)
const TEST_KEY = "vizpick-test", LAB_KEY = "vizpick-lab";
let key = KEY;
/** which book is loaded and saved from now on */
export function useBook(test: boolean) { key = test ? TEST_KEY : KEY; }

const read = (k: string): unknown => {
  try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch (e) { return null; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
export const loadGame = () => read(key);
export const saveGame = (state: unknown) => write(key, state);
export const loadLab = () => read(LAB_KEY);
export const saveLab = (v: unknown) => write(LAB_KEY, v);
