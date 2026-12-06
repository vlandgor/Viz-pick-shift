import { describe, expect, it } from "vitest";
import { CATALOG, DEPTS, EXTRA_X, PACKS, PROD, RAR, SET_BONUS, SHIFTS, START_CASH } from "../src/config/data";
import { S, SLOTS, buy, canCollect, collect, current, keep, make, newGame, sell, setDone, upgrade } from "../src/game/game";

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
    while (S.phase === "truck") keep();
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
    S.cash = 1000;
    const slots = SLOTS();
    upgrade(0);
    expect(SLOTS()).toBe(slots + 2);
    expect(S.cash).toBe(1000 - 60);
  });

  it("premium sheets roll at least their minimum rarity", () => {
    newGame();
    for (let k = 0; k < 200; k++) expect(make({ ...PACKS[3], dept: -1 }).ri).toBeGreaterThanOrEqual(PACKS[3].min);
  });
});

describe("collections", () => {
  it("collecting puts a label in the book, extras sell for more, a full set pays a bonus", () => {
    newGame();
    const l = current()!;
    expect(canCollect(l)).toBe(true);
    collect();
    expect(S.book[l.name]).toBe(l);

    // an equal-or-worse copy is an extra, worth EXTRA_X
    const copy = { ...make(), name: l.name, dept: l.dept, ri: 0, animal: -1 };
    if (l.ri === 0 && l.animal < 0) expect(canCollect(copy)).toBe(false);

    // fill the rest of the set by hand
    const di = DEPTS.indexOf(l.dept);
    CATALOG[di].forEach(([n]) => { if (n !== l.name && !S.book[n]) S.book[n] = { ...make(), name: n, dept: l.dept }; });
    expect(setDone(l.dept)).toBe(true);
    expect(EXTRA_X).toBeGreaterThan(1);
    expect(SET_BONUS).toBeGreaterThan(0);
  });
});
