// ---------------------------------------------------------------------------
// The rules. Every day you get one batch of labels to print. New labels go into your book,
// the rest are spares to swap with coworkers (swap.ts). No DOM here.
// ---------------------------------------------------------------------------
import { BATCH_SIZE, LABELS, LEGENDARY_AFTER, MAX_WAITING, MISPRINTS, MISPRINT_ODDS, ODDS, SETS } from "../config/data";
import type { Copy, GameState, LabelDef } from "../core/types";

/** save format version: a save with another version is thrown away */
export const SAVE_V = 1;

export let S: GameState;
/** called after every change: the UI redraws and saves */
export const hooks = { changed: () => {} };

/** the local calendar day as a number, so "tomorrow" starts at the player's midnight */
export function today(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }

export const rand20 = () => Math.floor(Math.random() * (1 << 20));

export function newGame(name = "") {
  const t = today();
  S = {
    v: SAVE_V, name, pid: rand20(), start: t, lastDay: t, waiting: 1, batch: null, have: {},
    offer: null, pending: null, closing: null, last: null, used: [], swaps: 0, done: [],
  };
  hooks.changed();
}

export function loadState(saved: unknown): boolean {
  const g = saved as GameState | null;
  if (!g || g.v !== SAVE_V || !g.have) return false;
  // a book from before there were several sets: it was all produce
  const old = g as GameState & { finished?: boolean };
  g.done ??= old.finished ? [30] : [];
  delete old.finished;
  S = g; newDay(); hooks.changed();
  return true;
}

/** hand out the batches of the days since the last visit. true if there is a new one.
 *  a clock set back gives nothing */
export function newDay(t = today()): boolean {
  if (t <= S.lastDay) return false;
  const before = S.waiting;
  S.waiting = Math.min(MAX_WAITING, S.waiting + t - S.lastDay); S.lastDay = t;
  return S.waiting > before;
}
/** minutes until the next free batch, at the player's midnight. 1 at the least */
export function nextBatchIn(d = new Date()): number {
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1 + S.lastDay - today(d));
  return Math.max(1, Math.ceil((end.getTime() - d.getTime()) / 6e4));
}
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
/** how many different labels you have, and how many spares: of one set, or of all */
export const owned = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).filter(l => count(l.id) > 0).length;
/** the same without "unlock everything" */
export const collected = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).filter(l => held(l.id) > 0).length;
export const spareCount = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).reduce((a, l) => a + Math.max(0, count(l.id) - 1), 0);
/** a copy can be swapped away as long as one of that label stays in the book */
export const canGive = (c: Copy) => count(c.id) > 1 && countOf(c) > 0;
/** the copy shown in the book: a misprint if you have one, it is the one to show off */
export function bookCopy(id: number): Copy | null {
  const h = S.have[id] ?? [];
  for (let v = MISPRINTS.length - 1; v >= 0; v--) if (h[v] > 0) return { id, v };
  return S.unlocked ? { id, v: 0 } : null;
}
/** everything you could offer in a swap, of all sets, best first */
export function spares(): (Copy & { n: number })[] {
  return LABELS.flatMap(l => MISPRINTS.map((_, v) => ({ id: l.id, v, n: Math.min(countOf({ id: l.id, v }), count(l.id) - 1) })))
    .filter(c => c.n > 0).sort((a, b) => def(b).r - def(a).r || b.v - a.v || a.id - b.id);
}
export function addCopy(c: Copy): boolean {
  const isNew = held(c.id) === 0;
  const h = S.have[c.id] ??= []; h[c.v] = (h[c.v] ?? 0) + 1;
  for (let k = 0; k < h.length; k++) h[k] ??= 0;
  return isNew;
}
export function removeCopy(c: Copy) { S.have[c.id][c.v]--; }

// ---- printing ----
const LEGENDARY = ODDS.length - 1;
function rollRarity(): number {
  let x = Math.random() * ODDS.reduce((a, b) => a + b, 0), r = 0;
  while (r < LEGENDARY && x >= ODDS[r]) { x -= ODDS[r]; r++; }
  return r;
}
/** a random label of one rarity, of any set, every label with the same chance */
export function rollOf(r: number): Copy {
  const pool = LABELS.filter(l => l.r === r);
  return { id: pool[Math.floor(Math.random() * pool.length)].id, v: rollMisprint() };
}
export const rollMisprint = () => Math.random() < MISPRINT_ODDS ? 1 + Math.floor(Math.random() * (MISPRINTS.length - 1)) : 0;
/** a batch is on the printer and not all of it is out yet */
export const printing = () => !!S.batch && S.batch.out < S.batch.labels.length;

/** the rarities of one batch: every label rolls on its own, and all commons is rolled again */
function rollRarities(): number[] {
  for (;;) {
    const rs = Array.from({ length: BATCH_SIZE }, rollRarity);
    if (rs.some(r => r > 0)) return rs;
  }
}
/** the chance (0 to 1) that a batch has at least one label of this colour, for any but the commons.
 *  without the bad luck limit */
export const batchChance = (r: number) => (1 - (1 - ODDS[r] / 100) ** BATCH_SIZE) / (1 - (ODDS[0] / 100) ** BATCH_SIZE);

/** every batch is mixed: each label can come from any set */
const toBatch = (rs: number[]) => ({ labels: rs.map(r => rollOf(r)), out: 0, isNew: [] });
/** a normal batch. too many in a row without a legendary, and one label turns into one */
function rollBatch() {
  const rs = rollRarities();
  if (!rs.includes(LEGENDARY) && (S.dry ?? 0) >= LEGENDARY_AFTER) rs[Math.floor(Math.random() * rs.length)] = LEGENDARY;
  S.dry = rs.includes(LEGENDARY) ? 0 : (S.dry ?? 0) + 1;
  return toBatch(rs);
}
/** the show pack: one legendary, always last and never a misprint. it leaves the bad luck count alone */
function showBatch() {
  const rs = rollRarities().map(r => Math.min(r, LEGENDARY - 1)); rs[BATCH_SIZE - 1] = LEGENDARY;
  const b = toBatch(rs); b.labels[BATCH_SIZE - 1].v = 0;
  return b;
}
/** dev option: put a batch on the printer that is not one of the daily ones. the waiting
 *  batches and the day of the next free one stay as they are. false = finish the open batch first */
export function extraBatch(show = false): boolean {
  if (printing()) return false;
  S.batch = show ? showBatch() : rollBatch();
  return true;
}

/** print the next label: starts a waiting batch if none is running. the whole batch is rolled
 *  at the start and each label is yours as soon as it is out, so closing the app loses nothing */
export function print(): Copy | null {
  if (!printing()) {
    if (S.waiting < 1) return null;
    S.waiting--; S.batch = rollBatch();
  }
  const b = S.batch!, c = b.labels[b.out];
  b.isNew.push(addCopy(c)); b.out++;
  hooks.changed();
  return c;
}

/** the set whose last missing label has just arrived. each set is given once (again if it has
 *  grown since), else null */
export function justFinished(): number | null {
  const set = SETS.findIndex((_, s) => S.done[s] !== BY_SET[s].length && collected(s) === BY_SET[s].length);
  if (set < 0) return null;
  for (let s = 0; s < set; s++) S.done[s] ??= 0;
  S.done[set] = BY_SET[set].length; hooks.changed();
  return set;
}
