// ---------------------------------------------------------------------------
// The book on this phone: what the server sent last, and what the screens ask about it. The
// labels are rolled and moved on the server (supabase/migrations). No DOM here.
// ---------------------------------------------------------------------------
import { BATCH_SIZE, LABELS, ODDS, SETS, TWIN, isSpecial } from "../config/data";
import type { Copy, Find, GameState, LabelDef } from "../core/types";

/** the local calendar day as a number, so "tomorrow" starts at the player's midnight */
export function today(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }

/** before anyone is signed in */
export const blank = (): GameState => ({ name: "", start: today(), lastDay: today(), waiting: 0, batch: null, dry: 0, have: {},
  offer: null, asked: null, pending: null, news: null, swaps: 0, done: {}, dev: false });

export let S: GameState = blank();
/** called after every change: the UI redraws and keeps a copy */
export const hooks = { changed: () => {} };

/** the server's answer replaces everything, except what is only on this phone */
export function setState(g: GameState) {
  S = { ...g, unlocked: g.dev && (S.unlocked ?? g.unlocked) };
  hooks.changed();
}
/** nobody is signed in, and the first open is on screen. the account is made with the first label */
let fresh = false;
export function setFresh(on: boolean) { fresh = on; }
/** only the printer is there: until the first batch is out, and the player has given a name */
export const intro = () => !!S.guest || (fresh && !S.name);
export function clearState() { S = blank(); hooks.changed(); }

/** how far this phone's clock is behind the server's, in ms. 0 until the server has answered */
let behind = 0;
export function setClock(server: number, phone = Date.now()) { behind = server - phone; }
/** the server's time, so a phone with a wrong clock still shows the right day and countdown */
export const clock = (phone = Date.now()) => new Date(phone + behind);

/** when the next free batch comes. a copy from an older version doesn't say: then the phone's midnight */
export function nextBatchAt(d = clock()): Date {
  return S.nextAt ? new Date(S.nextAt) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1 + S.lastDay - today(d));
}
/** minutes until then. 1 at the least */
export const nextBatchIn = (d = clock()) => Math.max(1, Math.ceil((nextBatchAt(d).getTime() - d.getTime()) / 6e4));
/** the next batch should be there: time to ask the server */
export const batchDue = (d = clock()) => d >= nextBatchAt(d);
export const dayNo = () => Math.max(1, S.lastDay - S.start + 1);

// ---- labels you own ----
const BY_ID = new Map(LABELS.map(l => [l.id, l]));
export const labelOf = (id: number): LabelDef | undefined => BY_ID.get(id);
export const def = (c: Copy) => BY_ID.get(c.id)!;
/** how many copies you really have */
export const held = (id: number) => (S.have[id] ?? []).reduce((a, n) => a + (n || 0), 0);
/** the same, but "unlock everything" shows one of each. that one is never a spare */
export const count = (id: number) => Math.max(held(id), S.unlocked ? 1 : 0);
export const countOf = (c: Copy) => S.have[c.id]?.[c.v] ?? 0;
/** which set a label is from, as an index into SETS */
export const setOf = (id: number) => { let s = 0; while (SETS[s + 1] && id >= SETS[s + 1].from) s++; return s; };
const BY_SET = SETS.map((_, s) => LABELS.filter(l => setOf(l.id) === s));
export const labelsOf = (set: number) => BY_SET[set];
/** the ordinary copies of a label: clean ones and twins */
export const ordinary = (id: number) => countOf({ id, v: 0 }) + countOf({ id, v: TWIN });
/** how many ordinary copies of a label you can give away. special ones are never counted as spares */
export const spareOf = (id: number) => Math.max(0, Math.min(ordinary(id), count(id) - 1));
/** how many different labels you have, and how many spares: of one set, or of all */
export const owned = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).filter(l => count(l.id) > 0).length;
/** the same without "unlock everything" */
export const collected = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).filter(l => held(l.id) > 0).length;
export const spareCount = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).reduce((a, l) => a + spareOf(l.id), 0);
/** a label promised in an open swap is not free to use */
export const promised = () => S.pending?.give ?? S.asked?.give ?? null;
/** a copy can be swapped away as long as one of that label stays in the book */
export const canGive = (c: Copy) => count(c.id) > 1 && countOf(c) > 0;
/** the copy shown in the book: a twin if you have one, or else a clean one. a special label fills
 *  the place too */
export const bookCopy = (id: number): Copy | null => count(id) > 0 ? { id, v: countOf({ id, v: TWIN }) ? TWIN : 0 } : null;
/** the ordinary spares you could offer in a swap, of all sets, best first. clean ones count first, so
 *  the twin in the book is there with n 0: you can give it and keep a clean one */
export function spares(): (Copy & { n: number })[] {
  return LABELS.flatMap(l => {
    const n = spareOf(l.id), clean = Math.min(countOf({ id: l.id, v: 0 }), n);
    return n ? [{ id: l.id, v: 0, n: clean }, { id: l.id, v: TWIN, n: n - clean }].filter(c => countOf(c) > 0) : [];
  }).sort((a, b) => def(b).r - def(a).r || a.id - b.id || a.v - b.v);
}
/** your special labels, the newest first */
export const specials = (): Find[] => [...(S.finds ?? [])].reverse();
/** the day on a label of yours: when you got this special one, or your first one of an ordinary label.
 *  one the server has no day for has the first day of the book, and one you only see because of
 *  "unlock everything" has the current day */
export const dayOf = (c: Copy) => (isSpecial(c.v) ? specials().find(f => f.id === c.id && f.v === c.v)?.day : S.days?.[c.id])
  || (held(c.id) ? S.start : S.lastDay);

// ---- printing ----
/** a batch is on the printer and not all of it is out yet */
export const printing = () => !!S.batch && S.batch.out < S.batch.labels.length;
/** the chance (0 to 1) that a batch has at least one label of this colour, for any but the commons.
 *  without the bad luck limit */
export const batchChance = (r: number) => (1 - (1 - ODDS[r] / 100) ** BATCH_SIZE) / (1 - (ODDS[0] / 100) ** BATCH_SIZE);

/** the set whose last missing label has just arrived. each set is given once (again if it has
 *  grown since), else null */
export function justFinished(): number | null {
  const set = SETS.findIndex((_, s) => S.done[s] !== BY_SET[s].length && collected(s) === BY_SET[s].length);
  if (set < 0) return null;
  S.done[set] = BY_SET[set].length; hooks.changed();
  return set;
}
