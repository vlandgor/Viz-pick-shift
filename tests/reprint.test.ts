import { beforeEach, describe, expect, it } from "vitest";
import { TWIN } from "../src/config/data";
import type { Copy } from "../src/core/types";
import { S, blank, setOf, setState } from "../src/game/game";
import { addCopy } from "./book";
import { canAdd, canReprint, fill, free, result, usable, usableCount } from "../src/game/reprint";

const add = (id: number, n: number, v = 0) => { for (let k = 0; k < n; k++) addCopy({ id, v }); };
const of = (id: number, n = 1, v = 0): Copy[] => Array.from({ length: n }, () => ({ id, v }));
const newGame = () => setState(blank());
beforeEach(newGame);

describe("reprint", () => {
  it("never takes a special label", () => {
    add(1, 9, 3); add(1, 1); expect(usable(0)).toEqual([{ id: 1, v: 0, n: 1 }]); expect(usableCount(0)).toBe(1);
    expect(canAdd([], { id: 1, v: 3 })).toBe(false); expect(result(of(1, 5, 3))).toBeNull();
  });
  it("5 mixed spares make a random label, 5 of the same let you choose, except for a legendary", () => {
    add(1, 8); add(2, 4); add(26, 11); add(29, 11);
    expect(result([...of(1, 3), ...of(2, 2)])).toEqual({ r: 1, choose: false }); expect(result(of(1, 5))).toEqual({ r: 1, choose: true });
    expect(result(of(26, 5))).toEqual({ r: 4, choose: false }); expect(canAdd([], { id: 29, v: 0 })).toBe(false); expect(result(of(29, 5))).toBeNull();
  });
  it("costs 5 spares of any colour", () => {
    [[1, 5], [13, 5], [21, 5], [26, 5]].forEach(([id, n], r) => {
      newGame(); add(id, n); expect(canReprint()).toBe(false); expect(fill(r).length).toBe(n - 1); expect(result(of(id, n - 1))).toBeNull();
      add(id, 3); expect(canReprint()).toBe(true); const tray = fill(r);
      expect(tray).toEqual(of(id, n)); expect(canAdd(tray, { id, v: 0 })).toBe(false); expect(result(tray)).toEqual({ r: r + 1, choose: r < 3 });
    });
  });
  it("never takes the last copy, mixes colours or uses fewer than 5", () => {
    add(1, 5); add(13, 5);
    for (const tray of [of(1, 5), [...of(1, 4), ...of(13)], of(1, 4)]) expect(result(tray)).toBeNull();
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
    add(8, 3); add(8, 1, TWIN); add(1, 3); expect(usableCount(0)).toBe(5); expect(canReprint()).toBe(true);
    expect(usable(0)).toEqual([{ id: 1, v: 0, n: 2 }, { id: 8, v: 0, n: 3 }, { id: 8, v: TWIN, n: 0 }]);
    const f = fill(0); expect(f.length).toBe(5); expect(f.some(c => c.v === TWIN)).toBe(false); expect(usable(0, f)).toEqual([]);
    expect(result([...of(8, 1, TWIN), ...of(8, 2), ...of(1, 2)])).toEqual({ r: 1, choose: false });
    // only twins are left: filling stops before them
    newGame(); add(8, 3, TWIN); add(1, 4); expect(usableCount(0)).toBe(5);
    const g = fill(0); expect(g).toEqual(of(1, 3)); expect(usable(0, g)).toEqual([{ id: 8, v: TWIN, n: 2 }]); expect(result([...g, ...of(8, 2, TWIN)])).not.toBeNull();
  });
  it("keeps a label promised in an open swap, on both phones", () => {
    add(1, 6); const d = { swap: 1, name: "Ana", give: { id: 1, v: 0 }, get: { id: 2, v: 0 } };
    for (const side of ["pending", "asked"] as const) { S.pending = S.asked = null; S[side] = d; expect(free({ id: 1, v: 0 })).toBe(4); expect(canReprint()).toBe(false); expect(result(of(1, 5))).toBeNull(); }
  });
  it("mixes spares of all sets", () => {
    add(1, 3); add(51, 4); expect(usableCount(0)).toBe(5); expect(canReprint()).toBe(true);
    expect(fill(0).map(c => setOf(c.id)).sort()).toEqual([0, 0, 1, 1, 1]);
  });
});
