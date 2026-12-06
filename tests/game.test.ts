import { describe, expect, it } from "vitest";
import { ART, CATALOG, DEPTS, DONE_EXTRA_X, EXTRA_X, PACKS, PALETTE, PROD, RAR, SETS, SET_BONUS, SHIFTS, START_CASH, UPG } from "../src/config/data";
import { S, SLOTS, buy, canCollect, colX, collect, current, isExtra, keep, make, newGame, replacedValue, sell, setDone, upgrade } from "../src/game/game";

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
  it("a shift brings 20 to 30 cases", () => {
    newGame();
    expect(S.truck.length).toBeGreaterThanOrEqual(20);
    expect(S.truck.length).toBeLessThanOrEqual(30);
    for (const pk of PACKS) { expect(pk.k).toBeGreaterThanOrEqual(20); expect(pk.k).toBeLessThanOrEqual(30); }
  });

  it("starts with cash, a stocked shelf and a truck", () => {
    newGame();
    expect(S.cash).toBe(START_CASH);
    expect(S.shelf.length).toBe(3);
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

  it("finishes after the last shift", () => {
    newGame();
    for (let s = 1; s < SHIFTS; s++) { sellAll(); buy(-1); }
    sellAll();
    expect(S.phase).toBe("done");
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
  it("a sheet needs enough lifetime sales and cash", () => {
    newGame();
    sellAll();
    S.cash = 10000; S.earned = 0;
    buy(1);                                   // Stock sheet is locked at $0 earned
    expect(S.phase).toBe("order");
    S.earned = PACKS[1].un;
    buy(1);
    expect(S.packs).toBe(1);
    expect(S.truck.length).toBe(PACKS[1].k);
    expect(S.truck.every(l => l.src === PACKS[1].n)).toBe(true);
  });

  it("a department sheet only holds that department", () => {
    newGame();
    sellAll();
    S.cash = 10000; S.packDept = 2;
    buy(0);
    expect(S.truck.every(l => l.dept === DEPTS[2])).toBe(true);
  });

  it("upgrades cost cash and add shelf slots", () => {
    newGame();
    S.cash = 10000;
    const slots = SLOTS();
    upgrade(0);
    expect(SLOTS()).toBe(slots + 2);
    expect(S.cash).toBe(10000 - UPG[0].c[0]);
  });

  it("premium sheets roll at least their minimum rarity", () => {
    newGame();
    for (let k = 0; k < 200; k++) expect(make({ ...PACKS[3], dept: -1 }).ri).toBeGreaterThanOrEqual(PACKS[3].min);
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
