import { beforeEach, describe, expect, it } from "vitest";
import { LABELS, TWIN } from "../src/config/data";
import type { Copy } from "../src/core/types";
import { S, addCopy, bookCopy, count, def, loadState, newGame, setOf } from "../src/game/game";
import { canAdd, canReprint, fill, free, reprint, result, usable, usableCount } from "../src/game/reprint";
import { setOffer } from "../src/game/swap";

const add = (id: number, n: number, v = 0) => { for (let k = 0; k < n; k++) addCopy({ id, v }); };
const of = (id: number, n = 1, v = 0): Copy[] => Array.from({ length: n }, () => ({ id, v }));
const total = () => LABELS.reduce((a, l) => a + count(l.id), 0);
beforeEach(() => newGame("Vlad"));

describe("reprint", () => {
  it("never takes a special label", () => {
    add(1, 9, 3); add(1, 1); expect(usable(0)).toEqual([{ id: 1, v: 0, n: 1 }]); expect(usableCount(0)).toBe(1);
    expect(canAdd([], { id: 1, v: 3 })).toBe(false); expect(reprint(of(1, 5, 3), 13)).toBeNull(); expect(count(1)).toBe(10);
  });
  it("turns 5 mixed spares into one random label a colour higher", () => {
    add(1, 4); add(2, 3);
    const tray = [...of(1, 3), ...of(2, 2)];
    expect(result(tray)).toEqual({ r: 1, choose: false });
    const res = reprint(tray)!;
    expect(def(res.c).r).toBe(1); expect(res.isNew).toBe(true);
    expect([count(1), count(2), total()]).toEqual([1, 1, 3]);
  });
  it("5 of the same label let you choose, and only from the next colour", () => {
    add(1, 6);
    const tray = of(1, 5);
    expect(result(tray)).toEqual({ r: 1, choose: true });
    expect(reprint(tray)).toBeNull(); expect(reprint(tray, 21)).toBeNull(); expect(count(1)).toBe(6);
    expect(reprint(tray, 17)!.c.id).toBe(17); expect(count(1)).toBe(1);
  });
  it("legendaries are always random, and can't go in", () => {
    add(26, 11); add(29, 11);
    expect(result(of(26, 5))).toEqual({ r: 4, choose: false });
    expect(canAdd([], { id: 29, v: 0 })).toBe(false); expect(reprint(of(29, 5))).toBeNull();
    expect(def(reprint(of(26, 5))!.c).r).toBe(4);
  });
  it("costs 5 spares of any colour", () => {
    [[1, 5], [13, 5], [21, 5], [26, 5]].forEach(([id, n], r) => {
      newGame(); add(id, n); expect(canReprint()).toBe(false); expect(fill(r).length).toBe(n - 1); expect(reprint(of(id, n - 1))).toBeNull();
      add(id, 3); expect(canReprint()).toBe(true); const tray = fill(r);
      expect(tray).toEqual(of(id, n)); expect(canAdd(tray, { id, v: 0 })).toBe(false); expect(result(tray)).toEqual({ r: r + 1, choose: r < 3 });
      const pick = r < 3 ? [13, 21, 26][r] : undefined; expect(def(reprint(tray, pick)!.c).r).toBe(r + 1); expect(count(id)).toBe(3);
    });
  });
  it("never takes the last copy, mixes colours or uses fewer than 5", () => {
    add(1, 5); add(13, 5);
    expect(reprint(of(1, 5), 13)).toBeNull();
    expect(reprint([...of(1, 4), ...of(13)])).toBeNull();
    expect(reprint(of(1, 4))).toBeNull(); expect(total()).toBe(10);
  });
  it("an ordinary copy is a spare when a special one keeps the place in the book", () => {
    add(1, 1); add(1, 1, 2);
    expect(usableCount(0)).toBe(1); expect(usable(0).length).toBe(1); expect(usable(0, of(1)).length).toBe(0);
  });
  it("filling prefers one big pile, then big piles, and leaves special labels alone", () => {
    add(1, 3); add(2, 8); expect(fill(0)).toEqual(of(2, 5));
    newGame(); add(1, 5); add(2, 4); add(3, 1); add(3, 3, 1);
    const f = fill(0); expect(f.length).toBe(5); expect(f.every(c => c.v === 0)).toBe(true); expect(result(f)).not.toBeNull();
    newGame(); add(1, 3); add(2, 6, 1); expect(canReprint()).toBe(false); expect(fill(0)).toEqual(of(1, 2));
  });
  it("takes twins only when the player puts them in, and never the last copy", () => {
    add(8, 3); add(8, 1, TWIN); add(1, 3);
    expect(usableCount(0)).toBe(5); expect(canReprint()).toBe(true);
    expect(usable(0)).toEqual([{ id: 1, v: 0, n: 2 }, { id: 8, v: 0, n: 3 }, { id: 8, v: TWIN, n: 0 }]);
    const f = fill(0); expect(f.length).toBe(5); expect(f.some(c => c.v === TWIN)).toBe(false); expect(usable(0, f)).toEqual([]);
    const tray = [...of(8, 1, TWIN), ...of(8, 2), ...of(1, 2)]; expect(result(tray)).toEqual({ r: 1, choose: false });
    expect(reprint(tray)).not.toBeNull(); expect(bookCopy(8)).toEqual({ id: 8, v: 0 }); expect(count(8)).toBe(1);
    // only twins are left: filling stops before them
    newGame(); add(8, 3, TWIN); add(1, 4); expect(usableCount(0)).toBe(5);
    const g = fill(0); expect(g).toEqual(of(1, 3)); expect(usable(0, g)).toEqual([{ id: 8, v: TWIN, n: 2 }]);
    expect(result([...g, ...of(8, 2, TWIN)])).not.toBeNull(); expect(canAdd([...g, ...of(8, 2, TWIN)].slice(1), { id: 8, v: TWIN })).toBe(false);
  });
  it("keeps a label promised in an open swap, and takes down an offer it used up", () => {
    add(1, 6);
    S.pending = { nonce: 1, pid: 2, name: "Ana", give: { id: 1, v: 0 }, get: { id: 2, v: 0 } };
    expect(free({ id: 1, v: 0 })).toBe(4); expect(canReprint()).toBe(false); expect(reprint(of(1, 5), 13)).toBeNull();
    S.pending = null; setOffer({ id: 1, v: 0 }); expect(S.offer).not.toBeNull();
    reprint(of(1, 5), 13); expect(S.offer).toBeNull();
  });
  it("mixes spares of all sets, and gives a label of any set", () => {
    add(1, 3); add(51, 4); expect(usableCount(0)).toBe(5); expect(canReprint()).toBe(true);
    expect(fill(0).map(c => setOf(c.id)).sort()).toEqual([0, 0, 1, 1, 1]);
    const sets = new Set<number>();
    for (let k = 0; k < 200; k++) { newGame(); add(1, 4); add(51, 3); const c = reprint([...of(1, 3), ...of(51, 2)])!.c; expect(def(c).r).toBe(1); sets.add(setOf(c.id)); }
    expect([...sets].sort()).toEqual([0, 1, 2, 3]);
  });
  it("5 of the same label let you choose from its own set only", () => {
    add(51, 6); expect(reprint(of(51, 5), 13)).toBeNull(); expect(reprint(of(51, 5), 63)!.c.id).toBe(63);
  });
  it("works with a book saved before reprinting existed", () => {
    const old = { v: 1, name: "Ana", pid: 5, start: 20000, lastDay: 20003, waiting: 0, batch: null, have: { 1: [8, 0, 0, 0, 0], 4: [1] }, offer: null, pending: null, closing: null, last: null, used: [], swaps: 2, finished: false };
    expect(loadState(JSON.parse(JSON.stringify(old)))).toBe(true);
    expect(reprint(of(1, 5), 20)!.isNew).toBe(true); expect(count(4)).toBe(1); expect(S.swaps).toBe(2);
  });
});
