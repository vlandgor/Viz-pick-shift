import { describe, expect, it } from "vitest";
import { ART, CATALOG, DEPTS, DONE_EXTRA_X, EXTRA_X, PACKS, PALETTE, PROD, RAR, SETS, SET_BONUS, START_CASH, START_SHELF, TIERS, UPG } from "../src/config/data";
import {
  HIST_N, S, SLOTS, TRUCK, buy, canCollect, canExpand, claim, claimable, colX, collect, current, expand, goalsMet, isExtra, keep, loadState, make,
  newGame, packCost, replacedValue, rollTasks, sell, setDone, taskText, upCap, upgrade,
} from "../src/game/game";

/** play the current shift to its end, always selling */
function sellAll() { while (S.phase === "review" || S.phase === "truck") sell(); }

describe("data", () => {
  it("rarity weights add up to 100", () => {
    expect(RAR.reduce((a, r) => a + r.w, 0)).toBe(100);
  });
  it("every department has a set and product names are unique", () => {
    expect(CATALOG.length).toBe(DEPTS.length);
    expect(new Set(PROD.map(p => p[0])).size).toBe(PROD.length);
  });
});

describe("a run", () => {
  it("a corner store gets a small truck on 2 shelves", () => {
    newGame();
    expect(S.tier).toBe(0);
    expect(S.truck.length).toBe(TIERS[0].truck);
    expect(SLOTS()).toBe(2 * TIERS[0].shelves);
  });

  it("starts with cash, a stocked shelf and a truck", () => {
    newGame();
    expect(S.cash).toBe(START_CASH);
    expect(S.shelf.length).toBe(START_SHELF);
    expect(S.phase).toBe("review");
    // the shelf check goes soonest-to-expire first
    const lefts = S.queue.map(l => l.left);
    expect([...lefts].sort((a, b) => a - b)).toEqual(lefts);
  });

  it("selling earns cash and pushes the department price down", () => {
    newGame();
    const l = current()!, before = S.idx[l.dept.id], cash = S.cash;
    sell();
    expect(S.cash).toBeGreaterThan(cash);
    expect(S.idx[l.dept.id]).toBeLessThan(before);
    expect(S.shelf).not.toContain(l);
  });

  it("ends the shift at the order screen, and ordering starts the next shift", () => {
    newGame();
    sellAll();
    expect(S.phase).toBe("order");
    buy(-1);
    expect(S.shift).toBe(2);
    expect(S.phase === "review" || S.phase === "truck").toBe(true);
  });

  it("keeps new cases only while there is room", () => {
    newGame();
    while (S.phase === "review") keep();
    // keep until the shelf is full: then Keep does nothing and the case has to be sold
    while (S.phase === "truck") { const n = S.i; keep(); if (S.i === n && S.phase === "truck") { expect(S.shelf.length).toBe(SLOTS()); sell(); } }
    expect(S.shelf.length).toBeLessThanOrEqual(SLOTS());
  });

  it("has no last shift", () => {
    newGame();
    for (let s = 1; s < 40; s++) { sellAll(); buy(-1); }
    expect(S.shift).toBe(40);
  });

  it("saves and loads: labels are re-linked to their departments", () => {
    newGame();
    sell();
    const saved = JSON.parse(JSON.stringify(S)), cash = S.cash;
    newGame();
    expect(loadState(saved)).toBe(true);
    expect(S.cash).toBe(cash);
    expect(S.truck.every(l => DEPTS.includes(l.dept))).toBe(true);
    // a shelf label in the check queue is the same object as on the shelf
    expect(S.queue.every(q => !S.shelf.some(x => x.id === q.id) || S.shelf.includes(q))).toBe(true);
    expect(loadState({ ...saved, v: 0 })).toBe(false);
  });

  it("expires cases left on the shelf", () => {
    newGame();
    while (S.phase === "review") keep();
    sellAll();
    const dying = S.shelf.filter(l => l.left <= 1).length;
    buy(-1);
    expect(S.lost).toBe(dying);
  });
});

describe("sheets and upgrades", () => {
  it("a sheet needs the right store and cash, and brings as many cases as the truck", () => {
    newGame();
    sellAll();
    S.cash = 10000;
    buy(1);                                   // Stock sheet is locked at the corner store
    expect(S.phase).toBe("order");
    S.tier = 1;
    S.tasks = [];                             // no task rewards paid at closing in this test
    const size = TRUCK(), cost = packCost(PACKS[1]);
    buy(1);
    expect(S.packs).toBe(1);
    expect(S.cash).toBe(10000 - cost);
    expect(S.truck.length).toBe(size);
    expect(S.truck.every(l => l.src === PACKS[1].n)).toBe(true);
  });

  it("a department sheet only holds that department (from Grocery on)", () => {
    newGame();
    sellAll();
    S.tier = 1; S.cash = 10000; S.packDept = 2;
    buy(0);
    expect(S.truck.every(l => l.dept === DEPTS[2])).toBe(true);
  });

  it("upgrades cost cash and add shelf slots, up to the store's cap", () => {
    newGame();
    S.cash = 10000;
    const slots = SLOTS();
    upgrade(0);
    expect(SLOTS()).toBe(slots + 2);
    expect(S.cash).toBe(10000 - UPG[0].c[0]);
    for (let k = 0; k < 5; k++) upgrade(0);
    expect(S.up.slots).toBe(upCap(0));
    expect(upCap(3)).toBe(0);                 // no Lucky scanner at the corner store
  });

  it("premium sheets roll at least their minimum rarity", () => {
    newGame();
    for (let k = 0; k < 200; k++) expect(make({ ...PACKS[3], dept: -1, k: 20 }).ri).toBeGreaterThanOrEqual(PACKS[3].min);
  });
});

describe("collections", () => {
  it("every set has cards, and every picture fits the 19x8 code area in palette colours", () => {
    expect(SETS.length).toBeGreaterThan(1);
    expect(ART.length).toBe(SETS.reduce((n, st) => n + st.items.length, 0));
    for (const a of ART) {
      expect(a.p.length).toBeLessThanOrEqual(8);
      for (const row of a.p) {
        expect(row.length).toBeLessThanOrEqual(19);
        for (const ch of row) expect(ch === "." || ch in PALETTE).toBe(true);
      }
    }
  });

  it("only collectable labels go in the book; a full page pays a bonus; extras sell for more", () => {
    newGame();
    const plain = { ...make(), art: -1 };
    expect(canCollect(plain)).toBe(false);

    // put the first card of the first page in the book through the shift screen
    const l = current()!; l.art = 0; l.ri = 0;
    expect(canCollect(l)).toBe(true);
    collect();
    expect(S.book[0]).toBe(l);

    // a same-rarity copy is an extra (collector price), a better one can replace it
    const copy = { ...make(), art: 0, ri: 0 };
    expect(canCollect(copy)).toBe(false);
    expect(isExtra(copy)).toBe(true);
    expect(colX(copy)).toBe(EXTRA_X);
    expect(canCollect({ ...copy, ri: 2 })).toBe(true);

    // finish the page by hand: the set is done and extras are worth more
    const cash = S.cash;
    ART.forEach((a, k) => { if (a.set === 0 && !S.book[k]) S.book[k] = { ...make(), art: k }; });
    expect(setDone(SETS[0])).toBe(true);
    expect(colX(copy)).toBe(DONE_EXTRA_X);
    expect(S.cash).toBe(cash);   // the bonus is paid by collect(), not by filling slots by hand
    expect(SET_BONUS).toBeGreaterThan(0);
  });

  it("a better copy replaces the one in the book and the old one is sold", () => {
    newGame();
    const old = { ...make(), art: 3, ri: 0 }; S.book[3] = old;
    const l = current()!; l.art = 3; l.ri = 2;
    const expect$ = replacedValue(l), cash = S.cash;
    expect(expect$).toBeGreaterThan(0);
    collect();
    expect(S.book[3]).toBe(l);
    expect(S.cash).toBeCloseTo(cash + expect$, 6);
  });

  it("collecting the last card of a page pays the bonus", () => {
    newGame();
    ART.forEach((a, k) => { if (a.set === 1 && k !== ART.findIndex(x => x.set === 1)) S.book[k] = { ...make(), art: k }; });
    const l = current()!; l.art = ART.findIndex(x => x.set === 1);
    const cash = S.cash;
    collect();
    expect(S.cash).toBe(cash + SET_BONUS);
  });
});

describe("store tiers", () => {
  it("every tier past the first has goals and a cost, and grows the store", () => {
    TIERS.forEach((t, k) => {
      if (k === 0) return;
      expect(t.req.length).toBeGreaterThan(0);
      expect(t.cost).toBeGreaterThan(TIERS[k - 1].cost);
      expect(t.truck).toBeGreaterThanOrEqual(TIERS[k - 1].truck);
      expect(t.shelves).toBeGreaterThan(TIERS[k - 1].shelves);
    });
    for (const u of UPG) expect(u.cap.length).toBe(TIERS.length);
  });

  it("expanding needs every goal and the cash, then opens a bigger store", () => {
    newGame();
    S.cash = 100000;
    expand();
    expect(S.tier).toBe(0);                   // no goals met yet
    S.soldN = 30; S.earned = 500;
    expect(goalsMet()).toBe(true);
    S.cash = TIERS[1].cost - 1;
    expect(canExpand()).toBe(false);
    S.cash = TIERS[1].cost + 10;
    expand();
    expect(S.tier).toBe(1);
    expect(S.cash).toBe(10);
    expect(SLOTS()).toBe(2 * TIERS[1].shelves);
    sellAll(); buy(-1);
    expect(S.truck.length).toBe(TIERS[1].truck);
  });

  it("tiers that aren't built yet can't be entered", () => {
    newGame();
    S.tier = 1; S.cash = 1e9; S.earned = 1e9;
    ART.forEach((_, k) => { S.book[k] = { ...make(), art: k }; });
    expect(goalsMet()).toBe(true);
    expect(TIERS[2].ready).toBe(false);
    expand();
    expect(S.tier).toBe(1);
  });
});

describe("Rosa's tasks", () => {
  it("three new tasks every shift, each with a reward and a description", () => {
    newGame();
    expect(S.tasks.length).toBe(3);
    expect(S.tasks.every(t => t.r > 0 && !t.done && taskText(t).length > 0)).toBe(true);
    sellAll(); buy(-1);
    expect(S.tasks.length).toBe(3);
    expect(S.tasks.every(t => !t.done)).toBe(true);
  });

  it("selling counts toward a sell task, and a finished task pays once when claimed", () => {
    newGame();
    S.tasks = [{ k: "sellN", n: 2, d: -1, got: 0, r: 25, done: false, paid: false }];
    sell();
    expect(S.tasks[0].got).toBe(1);
    sell();
    expect(S.tasks[0].done).toBe(true);
    expect(claimable()).toBe(1);
    const cash = S.cash;
    expect(claim(0)).toBe(25);
    expect(S.cash).toBe(cash + 25);
    expect(claim(0)).toBe(0);
    expect(S.cash).toBe(cash + 25);
  });

  it("unclaimed finished tasks are paid at closing; 'nothing expires' is judged then too", () => {
    newGame();
    sellAll();
    S.shelf = [];
    S.tasks = [{ k: "sellN", n: 1, d: -1, got: 1, r: 10, done: true, paid: false },
      { k: "fresh", n: 1, d: -1, got: 0, r: 5, done: false, paid: false }];
    const cash = S.cash;
    buy(-1);
    expect(S.cash).toBe(cash + 15);
  });

  it("department and big-sale tasks only count matching sales", () => {
    newGame();
    const l = current()!, other = (DEPTS.indexOf(l.dept) + 1) % DEPTS.length;
    S.tasks = [{ k: "sellDept", n: 1, d: other, got: 0, r: 10, done: false, paid: false },
      { k: "bigSale", n: 1e9, d: -1, got: 0, r: 10, done: false, paid: false }];
    sell();
    expect(S.tasks.every(t => !t.done)).toBe(true);
  });

  it("rolled tasks scale with the store", () => {
    newGame();
    const small = rollTasks().find(t => t.k === "sellN") ?? { n: 3 };
    S.tier = 1;
    const ts = Array.from({ length: 20 }, rollTasks).flat().filter(t => t.k === "sellN");
    expect(ts.every(t => t.n >= small.n)).toBe(true);
  });
});

describe("Ledger history", () => {
  it("keeps the last few shifts of prices per department", () => {
    newGame();
    for (let s = 0; s < HIST_N + 5; s++) { sellAll(); buy(-1); }
    DEPTS.forEach(d => expect(S.hist[d.id].length).toBe(HIST_N));
  });

  it("old saves without tasks or history still load", () => {
    newGame();
    const saved = JSON.parse(JSON.stringify(S));
    delete saved.tasks; delete saved.hist;
    expect(loadState(saved)).toBe(true);
    expect(S.tasks.length).toBe(3);
    DEPTS.forEach(d => expect(S.hist[d.id].length).toBeGreaterThan(0));
  });
});
