// ---------------------------------------------------------------------------
// The rules. Shift after shift you check the backroom shelf (soonest to expire first), then
// unload the truck; every case is sold, kept on the shelf or collected into the book. At the
// end of a shift you order tomorrow's delivery and buy upgrades. There is no last shift: you
// grow from a corner store toward an enterprise by meeting each tier's goals.
// No DOM here: the UI sets `hooks` and redraws when told.
// ---------------------------------------------------------------------------
import {
  ART, ART_X, DEPTS, DEPT_SHEET_X, DONE_EXTRA_X, EXTRA_X,
  PACKS, PROD, RAR, SETS, SET_BONUS, START_CASH, START_SHELF, TIERS, UPG,
} from "../config/data";
import type { GameState, Goal, Label, Pack, PackDef, SetDef, Task, TaskKey, TierDef } from "../core/types";
import { dollars, money, pick } from "../core/util";

/** save format version: a save with another version is thrown away */
export const SAVE_V = 2;

export let S: GameState;

/** what the UI does when the game needs it */
export const hooks = {
  render: () => {},
  setComplete: (_s: SetDef) => {},
  tierUp: (_t: TierDef) => {},
  showPlay: () => {},
  toast: (_msg: string) => {},
  // moments the UI plays an effect for (coins, pop, red flash, the manager's lines)
  sold: (_l: Label, _p: number) => {},
  kept: (_l: Label) => {},
  collected: (_l: Label) => {},
  expired: (_ls: Label[]) => {},
  taskDone: (_t: Task) => {},
  shiftStart: () => {},
};

export const tier = () => TIERS[S.tier];
export const SLOTS = () => 2 * (tier().shelves + S.up.slots);
export const TRUCK = () => tier().truck + tier().truckStep * S.up.truck;
/** a sheet brings as many cases as the truck, so its price grows with the store */
export const packCost = (pk: PackDef) => Math.round(pk.c * TRUCK() * (S.packDept >= 0 && tier().deptSheets ? DEPT_SHEET_X : 1));
/** sheets you can order at this tier */
export const packOpen = (k: number) => k < tier().packs;
/** the highest level of an upgrade you can buy at this tier */
export const upCap = (k: number) => Math.min(UPG[k].c.length, UPG[k].cap[S.tier]);

export function newGame() {
  S = {
    v: SAVE_V, tier: 0,
    shift: 1, cash: START_CASH, book: {}, packDept: -1, up: { slots: 0, truck: 0, fresh: 0, luck: 0 },
    earned: 0, packs: 0, shelf: [], queue: [], phase: "review", i: 0, truck: [], next: null, idx: {}, last: {},
    log: [], news: "Shift 1. Your corner store is open. Check the backroom first, then work the truck.",
    soldN: 0, lost: 0, bestSale: 0, met: [], tasks: [], hist: {},
  };
  DEPTS.forEach(d => { S.idx[d.id] = 0.9 + Math.random() * 0.2; S.last[d.id] = S.idx[d.id]; S.hist[d.id] = []; });
  for (let k = 0; k < START_SHELF; k++) { const l = make(); l.left = 1 + Math.floor(Math.random() * 3); S.shelf.push(l); }
  startShift(true);
}

/** pick up a saved game. labels point at their department by id, so they are re-linked */
export function loadState(saved: unknown): boolean {
  const g = saved as GameState | null;
  if (!g || g.v !== SAVE_V || !TIERS[g.tier]) return false;
  const fix = (l: Label) => { l.dept = DEPTS.find(d => d.id === l.dept.id) ?? DEPTS[0]; };
  [...g.shelf, ...g.queue, ...g.truck, ...Object.values(g.book)].forEach(fix);
  // the shelf check queue holds the same labels as the shelf: keep them the same objects
  g.queue = g.queue.map(q => g.shelf.find(x => x.id === q.id) ?? q);
  // saves from before the manager's tasks and the Ledger charts
  g.hist ??= {}; DEPTS.forEach(d => { g.hist[d.id] ??= [g.idx[d.id]]; });
  S = g;
  S.tasks ??= rollTasks(); uid = Math.max(uid, ...[...g.shelf, ...g.truck].map(l => l.id));
  hooks.render();
  return true;
}

let uid = 20100;
/** chance that a collectable is one you don't have yet (otherwise any card) */
const MISSING_ODDS = 0.6;
/** roll a new case, from the standard truck or from a sheet */
export function make(pk?: Pack | null): Label {
  let r = Math.random() * 100, ri = 0;
  while (r > RAR[ri].w) { r -= RAR[ri].w; ri++; }
  const L = S ? S.up.luck : 0;
  if (pk) ri = Math.max(ri, pk.min);
  if (ri < 4 && Math.random() < L * 0.25 + (pk ? pk.bump : 0)) ri++;
  const pool = pk && pk.dept >= 0 ? PROD.filter(x => x[1] === pk.dept) : PROD, p = pick(pool), dept = DEPTS[p[1]];
  // a collectable: a picture from the book instead of the two-block code. rarer labels, better odds.
  // half the time it's a card you're still missing, so the first pages fill at a steady pace
  let art = -1;
  if (Math.random() < 0.03 + ri * 0.015 + L * 0.01 + (pk ? pk.ab : 0)) {
    const missing = S ? ART.map((_, k) => k).filter(k => !S.book[k]) : [];
    art = missing.length && Math.random() < MISSING_ODDS ? pick(missing) : Math.floor(Math.random() * ART.length);
  }
  const base = p[2] * (0.85 + Math.random() * 0.3);
  return {
    id: ++uid, name: p[0], dept, ri, art, seed: Math.floor(Math.random() * 1e9),
    base, sheetX: pk ? pk.m : 1, src: pk ? pk.n : "",
    left: 3 + Math.floor(Math.random() * 4) + (S ? S.up.fresh : 0),
    pack: pick([1, 2, 4, 6, 8, 12]), upc: String(1000 + Math.floor(Math.random() * 9000)),
    loc: "B" + (10 + Math.floor(Math.random() * 40)) + "_" + (1 + Math.floor(Math.random() * 4)) + "_" + (1 + Math.floor(Math.random() * 6)),
  };
}

// ---- the collection book ----
// one book, one page per set (Flowers, Animals, ...). only collectable labels (a picture
// instead of the two-block code) go in it; a better-rarity copy replaces the one in its slot.
export const setOf = (art: number) => SETS[ART[art].set!];
export const setDone = (st: SetDef) => { const si = SETS.indexOf(st); return ART.every((a, k) => a.set !== si || !!S.book[k]); };
export const canCollect = (l: Label) => { if (l.art < 0) return false; const b = S.book[l.art]; return !b || l.ri > b.ri; };
/** a collectable you already own at this rarity or better: collectors pay more for it */
export const isExtra = (l: Label) => l.art >= 0 && !!S.book[l.art] && !canCollect(l);
export const colX = (l: Label) => isExtra(l) ? (setDone(setOf(l.art)) ? DONE_EXTRA_X : EXTRA_X) : 1;
// ---- the price: regular x market x rarity, then any bonuses ----
// e.g. regular $100, market -20% -> $80, Epic x5 -> $400.
/** the market change for the label's department, 1 = regular */
export const marketX = (l: Label) => S.idx[l.dept.id];
export const rarityX = (l: Label) => RAR[l.ri].m;
/** extra multipliers on top of rarity, each with a short name for the UI */
export function bonuses(l: Label): [string, number][] {
  const b: [string, number][] = [];
  if (l.art >= 0) b.push(["Collectable", ART_X]);
  if (l.sheetX > 1) b.push([l.src, l.sheetX]);
  const c = colX(l);
  if (c > 1) b.push(["Collector", c]);
  return b;
}
export const priceOf = (l: Label) => l.base * marketX(l) * rarityX(l) * bonuses(l).reduce((a, [, x]) => a * x, 1);

export function current(): Label | null {
  return (S.phase === "review" ? S.queue[S.i] : S.phase === "truck" ? S.truck[S.i] : null) ?? null;
}

function startShift(first: boolean) {
  if (!first) {
    // market drifts back toward normal, plus noise and a random event
    DEPTS.forEach(d => {
      S.last[d.id] = S.idx[d.id]; let v = S.idx[d.id];
      v += (1 - v) * 0.3 + (Math.random() - 0.5) * 0.16; S.idx[d.id] = Math.min(2.2, Math.max(0.4, v));
    });
    if (Math.random() < 0.35) {
      const d = pick(DEPTS), up = Math.random() < 0.55;
      S.idx[d.id] = Math.min(2.2, Math.max(0.4, S.idx[d.id] * (up ? 1.4 : 0.7)));
      S.news = `Shift ${S.shift}. ${up ? "Demand spike" : "Price slump"} in ${d.n}: ${up ? "buyers want it now." : "everyone is dumping stock."}`;
    } else S.news = `Shift ${S.shift}. Quiet market. Prices drift back toward regular.`;
  }
  DEPTS.forEach(d => { S.hist[d.id] = [...(S.hist[d.id] ?? []), S.idx[d.id]].slice(-HIST_N); });
  S.tasks = rollTasks();
  S.queue = [...S.shelf].sort((a, b) => a.left - b.left || a.id - b.id);
  const nx = S.next;
  S.truck = Array.from({ length: nx ? nx.k : TRUCK() }, () => make(nx));
  S.next = null;
  S.i = 0; S.phase = S.queue.length ? "review" : "truck";
  hooks.render();
  hooks.shiftStart();
}

// ---- the store manager's daily tasks: three small goals each shift, each worth a little cash ----
/** shifts of price history kept for the Ledger charts */
export const HIST_N = 10;
/** the lowest rarity that counts for a "sell a Rare" task: Uncommon at the corner store */
const rareMin = () => S.tier === 0 ? 1 : 2;
export function rollTasks(): Task[] {
  const n = TRUCK(), r = Math.max(10, Math.round(n * 2));
  const mk = (k: TaskKey, need: number, d = -1, mult = 1): Task => ({ k, n: need, d, got: 0, r: Math.round(r * mult), done: false, paid: false });
  const pool: Task[] = [
    mk("sellN", Math.max(3, Math.ceil(n * 0.6))),
    mk("sellDept", Math.max(1, Math.floor(n / 6)), Math.floor(Math.random() * DEPTS.length)),
    mk("bigSale", Math.max(10, Math.round(Math.max(S.bestSale, 12) * 0.6 / 5) * 5), -1, 1.5),
    mk("rare", 1, rareMin()),
    mk("earn", Math.max(20, Math.round(n * 7 * (1 + S.tier) / 5) * 5)),
    mk("fresh", 1, -1, 0.5),
  ];
  // shuffle and keep three
  for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
  return pool.slice(0, 3);
}
export function taskText(t: Task) {
  switch (t.k) {
    case "sellN": return `Sell ${t.n} cases`;
    case "sellDept": return `Sell ${t.n === 1 ? "a" : t.n} ${DEPTS[t.d].n} case${t.n === 1 ? "" : "s"}`;
    case "bigSale": return `Make one sale over ${dollars(t.n)}`;
    case "rare": return `Sell ${RAR[t.d].n === "Uncommon" ? "an Uncommon" : "a " + RAR[t.d].n} or better`;
    case "earn": return `Earn ${dollars(t.n)} this shift`;
    case "fresh": return "Let nothing expire tonight";
  }
}
function progress(t: Task, add: number, set = false) {
  if (t.done) return;
  t.got = set ? Math.max(t.got, add) : t.got + add;
  if (t.got >= t.n) { t.got = t.n; t.done = true; hooks.taskDone(t); }
}
function taskSale(l: Label, p: number) {
  S.tasks.forEach(t => {
    if (t.k === "sellN") progress(t, 1);
    else if (t.k === "sellDept" && DEPTS[t.d] === l.dept) progress(t, 1);
    else if (t.k === "bigSale" && p >= t.n) progress(t, t.n, true);
    else if (t.k === "rare" && l.ri >= t.d) progress(t, 1);
    else if (t.k === "earn") progress(t, Math.round(p * 100) / 100);
  });
}
/** pay a finished task's reward */
export function claim(k: number) {
  const t = S.tasks[k]; if (!t || !t.done || t.paid) return 0;
  t.paid = true; S.cash += t.r; addLog(`Task done: ${taskText(t)}. +${dollars(t.r)}.`);
  hooks.render();
  return t.r;
}
export const claimable = () => S.tasks.filter(t => t.done && !t.paid).length;

/** sell a label at its current price: cash, lifetime sales, and its department's price dips */
function sellLabel(l: Label) {
  const p = priceOf(l); S.cash += p; S.earned += p; S.soldN++;
  S.shelf = S.shelf.filter(x => x !== l);
  S.idx[l.dept.id] = Math.max(0.4, S.idx[l.dept.id] - 0.012 * (1 + l.ri * 0.25) * (l.art >= 0 ? 2 : 1));
  taskSale(l, p);
  hooks.sold(l, p);
  // small wins count while the store is small: a new best sale gets a toast
  if (p > S.bestSale) {
    if (S.tier <= 1 && S.soldN > 3 && p >= 10) hooks.toast(`Best sale yet: ${money(p)}`);
    S.bestSale = p;
  }
  checkGoals();
  return p;
}

export function sell() {
  const l = current(); if (!l) return;
  const p = sellLabel(l);
  addLog(`Sold ${RAR[l.ri].n.toLowerCase()} ${l.name} for ${money(p)}. ${l.dept.n} price dips.`);
  next();
}

/** what the copy in the book would sell for if l replaced it (it becomes an extra), or 0 */
export function replacedValue(l: Label) {
  const old = S.book[l.art]; if (l.art < 0 || !old || !canCollect(l)) return 0;
  S.book[l.art] = l; const p = priceOf(old); S.book[l.art] = old;
  return p;
}

export function collect() {
  const l = current(); if (!l || !canCollect(l)) return;
  const old = S.book[l.art], st = setOf(l.art), card = ART[l.art].n;
  S.book[l.art] = l; S.shelf = S.shelf.filter(x => x !== l);
  if (old) {
    // a better copy replaces the one in the book, and the old one is sold to collectors
    const p = sellLabel(old);
    addLog(`Upgraded ${card} in ${st.n} to ${RAR[l.ri].n}; sold the ${RAR[old.ri].n.toLowerCase()} copy for ${money(p)}.`);
    hooks.toast(`Sold your ${RAR[old.ri].n} ${card} for ${money(p)}`);
  } else addLog(`Collected ${card} for the ${st.n} page.`);
  hooks.collected(l);
  if (!old && setDone(st)) {
    S.cash += SET_BONUS; addLog(`${st.n} set complete! +${money(SET_BONUS)}.`);
    hooks.setComplete(st);
    checkGoals();
  }
  next();
}

export function canKeep(l: Label) { return S.shelf.includes(l) || S.shelf.length < SLOTS(); }

export function keep() {
  const l = current(); if (!l) return;
  if (!S.shelf.includes(l)) { if (S.shelf.length >= SLOTS()) return; S.shelf.push(l); addLog(`Shelved ${l.name}.`); hooks.kept(l); }
  else if (l.left <= 1) addLog(`Kept ${l.name}, but it expires tonight.`);
  next();
}

function next() {
  S.i++;
  if (S.phase === "review" && S.i >= S.queue.length) { S.phase = "truck"; S.i = 0; }
  else if (S.phase === "truck" && S.i >= S.truck.length) { S.phase = "order"; hooks.showPlay(); }
  hooks.render();
}

function endShift() {
  const gone = S.shelf.filter(l => l.left <= 1);
  gone.forEach(l => { S.lost++; addLog(`${l.name} expired and was tossed.`); });
  S.tasks.forEach(t => { if (t.k === "fresh" && !gone.length) progress(t, 1); });
  // the manager pays any finished task you didn't claim at closing
  S.tasks.forEach((_, k) => claim(k));
  if (gone.length) hooks.expired(gone);
  S.shelf = S.shelf.filter(l => l.left > 1); S.shelf.forEach(l => l.left--);
  S.shift++; startShift(false);
}

// ---- store tiers: goals toward the next one, then pay to expand ----
export const pagesDone = () => SETS.filter(setDone).length;
export function goalValue(g: Goal) { return g.k === "sold" ? S.soldN : g.k === "earned" ? S.earned : pagesDone(); }
export const goalMet = (g: Goal) => goalValue(g) >= g.n;
export function goalText(g: Goal) {
  return g.k === "sold" ? `Sell ${g.n} cases` : g.k === "earned" ? `Earn ${dollars(g.n)} in sales` : g.n === 1 ? "Finish a book page" : `Finish ${g.n} book pages`;
}
/** the tier you are working toward, or null at the top */
export const nextTier = (): TierDef | null => TIERS[S.tier + 1] ?? null;
export const goalsMet = () => { const t = nextTier(); return !!t && t.req.every(goalMet); };
/** every goal met, the cash to pay for it, and the tier is in the game already */
export const canExpand = () => { const t = nextTier(); return !!t && t.ready && goalsMet() && S.cash >= t.cost; };

/** a toast the first time each goal toward the next tier is met */
function checkGoals() {
  const t = nextTier(); if (!t) return;
  t.req.forEach((g, k) => {
    const key = S.tier + 1 + ":" + k;
    if (goalMet(g) && !S.met.includes(key)) {
      S.met.push(key);
      hooks.toast(goalsMet() ? `All goals done: ${t.n} is ready` : `Goal done: ${goalText(g)}`);
    }
  });
}

export function expand() {
  if (!canExpand()) return;
  const t = nextTier()!;
  S.cash -= t.cost; S.tier++;
  addLog(`Expanded to ${t.n} for ${dollars(t.cost)}.`);
  hooks.tierUp(t);
  checkGoals();
  hooks.render();
}

export function addLog(t: string) { S.log.unshift(t); S.log = S.log.slice(0, 30); }

/** order tomorrow's delivery: k = sheet index, or -1 for the free standard truck. ends the shift */
export function buy(k: number) {
  if (S.phase !== "order") return;
  let pk: Pack | null = null;
  if (k >= 0) {
    const pk0 = PACKS[k]; pk = { ...pk0, dept: tier().deptSheets ? S.packDept : -1, c: packCost(pk0), k: TRUCK() };
    if (S.cash < pk.c || !packOpen(k)) return;
    S.cash -= pk.c; S.packs++;
    addLog(`Ordered a ${pk.n}${pk.dept >= 0 ? " (" + DEPTS[pk.dept].n + ")" : ""} for tomorrow, ${money(pk.c)}.`);
  } else addLog("Ordered the standard truck for tomorrow.");
  S.next = pk; endShift();
}

export function upgrade(k: number) {
  const u = UPG[k], c = u.c[S.up[u.k]];
  if (c === undefined || S.cash < c || S.up[u.k] >= upCap(k)) return;
  S.cash -= c; S.up[u.k]++; addLog(`Bought ${u.n} (level ${S.up[u.k]}) for ${money(c)}.`);
  hooks.render();
}

export function setPackDept(d: number) { S.packDept = d; hooks.render(); }

/** the game is saved after every action, so the dev build's update check can reload any time */
export function untouched() { return true; }

/** start over from a new corner store */
export function restart() { newGame(); }
