// ---------------------------------------------------------------------------
// The rules. Every day you get one batch of labels to print. New labels go into your book,
// the rest are spares to swap with coworkers (swap.ts). No DOM here.
// ---------------------------------------------------------------------------
import { BATCH_SIZE, FREE_BEST, LABELS, LEGENDARY_AFTER, MAX_WAITING, ODDS, PRINTS, SETS, START_BATCHES, STREAK_DAYS, TWIN, isSpecial } from "../config/data";
import type { Copy, Find, GameState, LabelDef } from "../core/types";

/** save format version: a save with another version is thrown away */
export const SAVE_V = 1;

export let S: GameState;
/** called after every change: the UI redraws and saves */
export const hooks = { changed: () => {} };

/** the local calendar day as a number, so "tomorrow" starts at the player's midnight */
export function today(d = new Date()) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }

export const rand20 = () => Math.floor(Math.random() * (1 << 20));

/** intro = begin with the first open: the first batch is on the printer already */
export function newGame(name = "", intro = !name) {
  const t = today();
  S = {
    v: SAVE_V, name, pid: rand20(), start: t, lastDay: t, waiting: START_BATCHES, streak: 1, batch: null, have: {},
    offer: null, pending: null, closing: null, last: null, used: [], swaps: 0, done: [], starter: START_BATCHES,
  };
  if (intro) startIntro();
  hooks.changed();
}

function startIntro() {
  S.intro = true;
  if (!S.batch && S.waiting) { S.waiting--; S.batch = nextBatch(); }
}

export function loadState(saved: unknown): boolean {
  const g = saved as GameState | null;
  if (!g || g.v !== SAVE_V || !g.have) return false;
  // a book from before there were several sets: it was all produce
  const old = g as GameState & { finished?: boolean };
  g.done ??= old.finished ? [30] : [];
  delete old.finished;
  // a book from before the streak: its last day was the first in a row
  g.streak ??= 1;
  S = g; syncFinds(); newDay();
  // opened before, but never started
  if (!S.name) startIntro();
  hooks.changed();
  return true;
}

/** more batches to print, up to the limit. a book that already has more keeps them */
export function addWaiting(n: number) { S.waiting = Math.max(S.waiting, Math.min(MAX_WAITING, S.waiting + n)); }
/** one more day in a row, or the first one again after a missed day. the last one gives a free batch.
 *  with no room for it, it waits for the next print. only one can wait like that */
export function countStreak(inRow: boolean) {
  S.streak = inRow ? (S.streak ?? 1) % STREAK_DAYS + 1 : 1;
  if (S.streak === STREAK_DAYS) { S.owed = true; takeFree(); }
}
function takeFree() {
  if (!S.owed || S.waiting >= MAX_WAITING) return;
  S.owed = false; S.waiting++; S.free = (S.free ?? 0) + 1;
}
/** hand out the batches of the days since the last visit. true if there is a new one.
 *  a clock set back gives nothing */
export function newDay(t = today()): boolean {
  if (t <= S.lastDay) return false;
  const before = S.waiting;
  addWaiting(t - S.lastDay); countStreak(t === S.lastDay + 1); S.lastDay = t;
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
/** the ordinary copies of a label: clean ones and twins */
export const ordinary = (id: number) => countOf({ id, v: 0 }) + countOf({ id, v: TWIN });
/** how many ordinary copies of a label you can give away. special ones are never counted as spares */
export const spareOf = (id: number) => Math.max(0, Math.min(ordinary(id), count(id) - 1));
/** how many different labels you have, and how many spares: of one set, or of all */
export const owned = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).filter(l => count(l.id) > 0).length;
/** the same without "unlock everything" */
export const collected = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).filter(l => held(l.id) > 0).length;
export const spareCount = (set?: number) => (set === undefined ? LABELS : BY_SET[set]).reduce((a, l) => a + spareOf(l.id), 0);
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
/** from = the name of the coworker it came from, for a swap */
export function addCopy(c: Copy, from?: string): boolean {
  const isNew = held(c.id) === 0;
  const h = S.have[c.id] ??= []; h[c.v] = (h[c.v] ?? 0) + 1;
  for (let k = 0; k < h.length; k++) h[k] ??= 0;
  if (isNew) (S.days ??= {})[c.id] = today();
  if (isSpecial(c.v)) { (S.finds ??= []).push({ id: c.id, v: c.v, day: today(), ...(from === undefined ? {} : { from }) }); S.freshFind = true; }
  return isNew;
}
export function removeCopy(c: Copy) {
  S.have[c.id][c.v]--;
  const k = isSpecial(c.v) && S.finds ? S.finds.map(f => f.id === c.id && f.v === c.v).lastIndexOf(true) : -1;
  if (k >= 0) S.finds!.splice(k, 1);
}
/** your special labels, the newest first */
export const specials = (): Find[] => [...(S.finds ?? [])].reverse();
/** the day on a label of yours: when you got this special one, or your first one of an ordinary label.
 *  one from before days were saved has the first day of the book, and one you only see because of
 *  "unlock everything" has today */
export const dayOf = (c: Copy) => (isSpecial(c.v) ? specials().find(f => f.id === c.id && f.v === c.v)?.day : S.days?.[c.id])
  || (held(c.id) ? S.start : today());
/** a book from before there was a list of specials: put the ones in it on the list. and one from when
 *  twins were special: take them off it, they are in the book */
function syncFinds() {
  if (S.finds?.some(f => !isSpecial(f.v))) {
    S.finds = S.finds.filter(f => isSpecial(f.v));
    if (!S.finds.length) S.freshFind = false;
  }
  const old: Find[] = [];
  for (const id in S.have) S.have[id].forEach((n, v) => {
    if (!isSpecial(v) || !BY_ID.has(+id)) return;
    const known = (S.finds ?? []).filter(f => f.id === +id && f.v === v).length;
    for (let k = known; k < n; k++) old.push({ id: +id, v, day: 0 });
  });
  if (old.length) { S.finds = [...old, ...(S.finds ?? [])]; S.freshFind = true; }
}

// ---- printing ----
const LEGENDARY = ODDS.length - 1;
/** other chances than the real ones (the Test lab, ui/lab.ts). special = out of 100, null = the real luck */
export interface Luck { odds: number[]; special: number | null }
export const REAL: Luck = { odds: ODDS, special: null };
let daily = REAL;
/** the chances of the daily batches and of a regular pack */
export function setDailyLuck(l: Luck) { daily = l; }
export function rollRarity(odds = ODDS): number {
  let x = Math.random() * odds.reduce((a, b) => a + b, 0), r = 0;
  while (r < LEGENDARY && x >= odds[r]) { x -= odds[r]; r++; }
  return r;
}
/** a random label of one rarity, of any set, every label with the same chance */
export function rollOf(r: number, special: number | null = null): Copy {
  const pool = LABELS.filter(l => l.r === r);
  return { id: pool[Math.floor(Math.random() * pool.length)].id, v: rollPrint(r, special) };
}
/** the kinds of print, other than clean, a label of this colour can have */
const kinds = (r: number) => PRINTS.map((p, v) => ({ v, odds: p.codeOnly && r > 1 ? 0 : p.odds })).filter(p => p.odds > 0);
const anyKind = (r: number) => { const ks = kinds(r).filter(p => isSpecial(p.v)); return ks[Math.floor(Math.random() * ks.length)].v; };
/** pure luck: almost always 0, a clean print. special = other chances for the special ones, not for twins */
export function rollPrint(r: number, special: number | null = null): number {
  if (special !== null && Math.random() * 100 < special) return anyKind(r);
  let x = Math.random();
  for (const p of kinds(r).filter(p => special === null || !isSpecial(p.v))) { if (x < p.odds) return p.v; x -= p.odds; }
  return 0;
}
/** a batch is on the printer and not all of it is out yet */
export const printing = () => !!S.batch && S.batch.out < S.batch.labels.length;

/** the rarities of one batch: every label rolls on its own, and all commons is rolled again */
function rollRarities(odds = ODDS): number[] {
  const onlyCommon = odds.every((o, r) => !r || !o);
  for (;;) {
    const rs = Array.from({ length: BATCH_SIZE }, () => rollRarity(odds));
    if (onlyCommon || rs.some(r => r > 0)) return rs;
  }
}
/** the chance (0 to 1) that a batch has at least one label of this colour, for any but the commons.
 *  without the bad luck limit */
export const batchChance = (r: number) => (1 - (1 - ODDS[r] / 100) ** BATCH_SIZE) / (1 - (ODDS[0] / 100) ** BATCH_SIZE);

/** every batch is mixed: each label can come from any set */
const toBatch = (rs: number[]) => ({ labels: rs.map(r => rollOf(r)), out: 0, isNew: [] });
/** the labels of a normal batch. dry = the batches in a row without a legendary before it: too many,
 *  and one label turns into one */
export function rollLabels(dry: number, luck = REAL): Copy[] {
  const rs = rollRarities(luck.odds);
  if (!rs.includes(LEGENDARY) && dry >= LEGENDARY_AFTER) rs[Math.floor(Math.random() * rs.length)] = LEGENDARY;
  return rs.map(r => rollOf(r, luck.special));
}
function rollBatch(luck = daily) {
  const labels = rollLabels(S.dry ?? 0, luck);
  S.dry = labels.some(c => def(c).r === LEGENDARY) ? 0 : (S.dry ?? 0) + 1;
  return { labels, out: 0, isNew: [] };
}
/** the next batch in the queue */
function nextBatch() {
  const b = rollBatch();
  if (S.starter && !--S.starter) ensureSpare(b.labels);
  return b;
}
/** a new player has something to swap after the starting batches: if there would be no spare yet, one
 *  label becomes one they have, or the same as another in the batch. it keeps its colour, so the odds
 *  stay the same, and a special one is never taken. the lowest colour goes first */
function ensureSpare(labels: Copy[]) {
  const ids = labels.map(c => c.id);
  if (spareCount() || ids.some((id, k) => held(id) || ids.indexOf(id) !== k)) return;
  const order = [...labels].sort((a, b) => def(a).r - def(b).r);
  for (const c of order) {
    if (isSpecial(c.v)) continue;
    const same = [...LABELS.filter(l => held(l.id)).map(l => l.id), ...ids].filter(id => id !== c.id && labelOf(id)!.r === def(c).r);
    if (same.length) { c.id = same[Math.floor(Math.random() * same.length)]; return; }
  }
}
/** the free batch: the normal odds without the best colours. it leaves the bad luck count alone */
const freeBatch = () => toBatch(rollRarities(ODDS.map((o, r) => r > FREE_BEST ? 0 : o)));
/** the show pack: one legendary, always last and never special. it leaves the bad luck count alone */
function showBatch() {
  const rs = rollRarities().map(r => Math.min(r, LEGENDARY - 1)); rs[BATCH_SIZE - 1] = LEGENDARY;
  const b = toBatch(rs); b.labels[BATCH_SIZE - 1].v = 0;
  return b;
}
/** the special pack: a normal mix where one label is special. every kind is as likely as the others */
function specialBatch() {
  const b = toBatch(rollRarities()), c = b.labels[Math.floor(Math.random() * BATCH_SIZE)];
  c.v = anyKind(def(c).r);
  return b;
}
export type Pack = "regular" | "show" | "special";
/** dev option: put a batch on the printer that is not one of the daily ones. the waiting
 *  batches and the day of the next free one stay as they are. false = finish the open batch first */
export function extraBatch(pack: Pack = "regular", luck = daily): boolean {
  if (printing()) return false;
  S.batch = pack === "show" ? showBatch() : pack === "special" ? specialBatch() : rollBatch(luck);
  return true;
}

/** print the next label: starts a waiting batch if none is running. the whole batch is rolled
 *  at the start and each label is yours as soon as it is out, so closing the app loses nothing */
export function print(): Copy | null {
  if (!printing()) {
    if (S.waiting < 1) return null;
    S.waiting--;
    if (S.free) { S.free--; S.batch = freeBatch(); } else S.batch = nextBatch();
    takeFree();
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
