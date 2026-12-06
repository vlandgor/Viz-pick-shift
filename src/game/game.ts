// ---------------------------------------------------------------------------
// The rules: a run of shifts. Each shift you check the backroom shelf (soonest to expire
// first), then unload the truck; every case is sold, kept on the shelf or collected into
// the book. At the end of a shift you order tomorrow's delivery and buy upgrades.
// No DOM here: the UI sets `hooks` and redraws when told.
// ---------------------------------------------------------------------------
import {
  ART, ART_X, BASE_SLOTS, BASE_TRUCK, TRUCK_STEP, DEPTS, DEPT_SHEET_X, DONE_EXTRA_X, EXTRA_X,
  PACKS, PROD, RAR, SETS, SET_BONUS, SHIFTS, START_CASH, UPG,
} from "../config/data";
import type { GameState, Label, Pack, PackDef, SetDef } from "../core/types";
import { money, pick } from "../core/util";
import { loadBest, saveBest } from "../storage/save";

export let S: GameState;

/** what the UI does when the game needs it */
export const hooks = {
  render: () => {},
  setComplete: (_s: SetDef) => {},
  finished: (_newBest: boolean) => {},
  showPlay: () => {},
  toast: (_msg: string) => {},
};

export const SLOTS = () => BASE_SLOTS + 2 * S.up.slots;
export const TRUCK = () => BASE_TRUCK + TRUCK_STEP * S.up.truck;
export const packCost = (pk: PackDef) => pk.c * (S.packDept >= 0 ? DEPT_SHEET_X : 1);

export function newGame() {
  S = {
    shift: 1, cash: START_CASH, book: {}, packDept: -1, up: { slots: 0, truck: 0, fresh: 0, luck: 0 },
    earned: 0, packs: 0, shelf: [], queue: [], phase: "review", i: 0, truck: [], next: null, idx: {}, last: {},
    log: [], news: "Shift 1. The truck is in. Check the backroom first, then work the truck.",
    soldN: 0, lost: 0, best: loadBest(),
  };
  DEPTS.forEach(d => { S.idx[d.id] = 0.9 + Math.random() * 0.2; S.last[d.id] = S.idx[d.id]; });
  for (let k = 0; k < 3; k++) { const l = make(); l.left = 1 + Math.floor(Math.random() * 3); S.shelf.push(l); }
  startShift(true);
}

let uid = 20100;
/** roll a new case, from the standard truck or from a sheet */
export function make(pk?: Pack | null): Label {
  let r = Math.random() * 100, ri = 0;
  while (r > RAR[ri].w) { r -= RAR[ri].w; ri++; }
  const L = S ? S.up.luck : 0;
  if (pk) ri = Math.max(ri, pk.min);
  if (ri < 4 && Math.random() < L * 0.25 + (pk ? pk.bump : 0)) ri++;
  const pool = pk && pk.dept >= 0 ? PROD.filter(x => x[1] === pk.dept) : PROD, p = pick(pool), dept = DEPTS[p[1]];
  // a collectable: a picture from the book instead of the two-block code. rarer labels, better odds
  const art = Math.random() < 0.03 + ri * 0.015 + L * 0.01 + (pk ? pk.ab : 0) ? Math.floor(Math.random() * ART.length) : -1;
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
  S.queue = [...S.shelf].sort((a, b) => a.left - b.left || a.id - b.id);
  const nx = S.next;
  S.truck = nx ? Array.from({ length: nx.k + TRUCK_STEP * S.up.truck }, () => make(nx)) : Array.from({ length: TRUCK() }, () => make());
  S.next = null;
  S.i = 0; S.phase = S.queue.length ? "review" : "truck";
  hooks.render();
}

/** sell a label at its current price: cash, lifetime sales, and its department's price dips */
function sellLabel(l: Label) {
  const p = priceOf(l); S.cash += p; S.earned += p; S.soldN++;
  S.shelf = S.shelf.filter(x => x !== l);
  S.idx[l.dept.id] = Math.max(0.4, S.idx[l.dept.id] - 0.012 * (1 + l.ri * 0.25) * (l.art >= 0 ? 2 : 1));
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
  if (!old && setDone(st)) {
    S.cash += SET_BONUS; addLog(`${st.n} set complete! +${money(SET_BONUS)}.`);
    hooks.setComplete(st);
  }
  next();
}

export function canKeep(l: Label) { return S.shelf.includes(l) || S.shelf.length < SLOTS(); }

export function keep() {
  const l = current(); if (!l) return;
  if (!S.shelf.includes(l)) { if (S.shelf.length >= SLOTS()) return; S.shelf.push(l); addLog(`Shelved ${l.name}.`); }
  else if (l.left <= 1) addLog(`Kept ${l.name}, but it expires tonight.`);
  next();
}

function next() {
  S.i++;
  if (S.phase === "review" && S.i >= S.queue.length) { S.phase = "truck"; S.i = 0; }
  else if (S.phase === "truck" && S.i >= S.truck.length) {
    if (S.shift >= SHIFTS) { endShift(); return; }
    S.phase = "order"; hooks.showPlay();
  }
  hooks.render();
}

function endShift() {
  const gone = S.shelf.filter(l => l.left <= 1);
  gone.forEach(l => { S.lost++; addLog(`${l.name} expired and was tossed.`); });
  S.shelf = S.shelf.filter(l => l.left > 1); S.shelf.forEach(l => l.left--);
  if (S.shift >= SHIFTS) { finish(); return; }
  S.shift++; startShift(false);
}

function finish() {
  S.phase = "done";
  const sc = Math.round(S.cash), nb = sc > S.best;
  if (nb) saveBest(sc);
  hooks.finished(nb);
  hooks.render();
}

export function addLog(t: string) { S.log.unshift(t); S.log = S.log.slice(0, 30); }

/** order tomorrow's delivery: k = sheet index, or -1 for the free standard truck. ends the shift */
export function buy(k: number) {
  if (S.phase !== "order") return;
  let pk: Pack | null = null;
  if (k >= 0) {
    const pk0 = PACKS[k]; pk = { ...pk0, dept: S.packDept, c: packCost(pk0) };
    if (S.cash < pk.c || S.earned < pk.un) return;
    S.cash -= pk.c; S.packs++;
    addLog(`Ordered a ${pk.n}${pk.dept >= 0 ? " (" + DEPTS[pk.dept].n + ")" : ""} for tomorrow, ${money(pk.c)}.`);
  } else addLog("Ordered the standard truck for tomorrow.");
  S.next = pk; endShift();
}

export function upgrade(k: number) {
  const u = UPG[k], c = u.c[S.up[u.k]];
  if (c === undefined || S.cash < c) return;
  S.cash -= c; S.up[u.k]++; addLog(`Bought ${u.n} (level ${S.up[u.k]}) for ${money(c)}.`);
  hooks.render();
}

export function setPackDept(d: number) { S.packDept = d; hooks.render(); }

/** nothing done yet this run, so reloading loses nothing (the dev build's update check uses it) */
export function untouched() {
  return S.phase === "done" || (S.shift === 1 && S.i === 0 && S.log.length === 0 && S.phase !== "order");
}
