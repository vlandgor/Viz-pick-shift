import { beforeEach, describe, expect, it } from "vitest";
import type { Copy } from "../src/core/types";
import { S, blank, setOf, setState } from "../src/game/game";
import { addCopy } from "./book";
import { canAdd, canReprint, fill, free, result, usable, usableCount } from "../src/game/reprint";

const add = (id: number, n: number, v = 0) => { for (let k = 0; k < n; k++) addCopy({ id, v }); };
const of = (id: number, n = 1, v = 0): Copy[] => Array.from({ length: n }, () => ({ id, v }));
const newGame = () => setState(blank());
beforeEach(newGame);

describe("reprint", () => {
  it("lists misprints after the plain spares, so none goes in by accident", () => {
    add(1, 1); add(1, 1, 2); add(5, 3); add(2, 1); add(2, 1, 1);
    expect(usable(0).map(c => c.v > 0)).toEqual([false, false, false, true, true]);
  });
  it("7 mixed spares make a random label, 7 of the same let you choose, except for a legendary", () => {
    add(1, 8); add(2, 4); add(26, 11); add(29, 11);
    expect(result([...of(1, 4), ...of(2, 3)])).toEqual({ r: 1, choose: false }); expect(result(of(1, 7))).toEqual({ r: 1, choose: true });
    expect(result(of(26, 7))).toEqual({ r: 4, choose: false }); expect(canAdd([], { id: 29, v: 0 })).toBe(false); expect(result(of(29, 7))).toBeNull();
  });
  it("costs 7 spares of any colour", () => {
    [[1, 7], [13, 7], [21, 7], [26, 7]].forEach(([id, n], r) => {
      newGame(); add(id, n); expect(canReprint()).toBe(false); expect(fill(r).length).toBe(n - 1); expect(result(of(id, n - 1))).toBeNull();
      add(id, 3); expect(canReprint()).toBe(true); const tray = fill(r);
      expect(tray).toEqual(of(id, n)); expect(canAdd(tray, { id, v: 0 })).toBe(false); expect(result(tray)).toEqual({ r: r + 1, choose: r < 3 });
    });
  });
  it("never takes the last copy, mixes colours or uses fewer than 7", () => {
    add(1, 7); add(13, 7);
    for (const tray of [of(1, 7), [...of(1, 6), ...of(13)], of(1, 6)]) expect(result(tray)).toBeNull();
  });
  it("a clean copy and a misprint of one label are only one spare", () => {
    add(1, 1); add(1, 1, 2);
    expect(usableCount(0)).toBe(1); expect(usable(0).length).toBe(2); expect(usable(0, of(1)).length).toBe(0);
  });
  it("filling prefers one big pile, then big piles, and leaves misprints alone", () => {
    add(1, 3); add(2, 8); expect(fill(0)).toEqual(of(2, 7));
    newGame(); add(1, 5); add(2, 4); add(3, 1); add(3, 3, 1);
    const f = fill(0); expect(f.length).toBe(7); expect(f.every(c => c.v === 0)).toBe(true); expect(result(f)).not.toBeNull();
    newGame(); add(1, 3); add(2, 6, 1); expect(canReprint()).toBe(true); expect(fill(0)).toEqual(of(1, 2));
  });
  it("keeps a label promised in an open swap, on both phones", () => {
    add(1, 8); const d = { swap: 1, name: "Ana", give: { id: 1, v: 0 }, get: { id: 2, v: 0 } };
    for (const side of ["pending", "asked"] as const) { S.pending = S.asked = null; S[side] = d; expect(free({ id: 1, v: 0 })).toBe(6); expect(canReprint()).toBe(false); expect(result(of(1, 7))).toBeNull(); }
  });
  it("mixes spares of all sets", () => {
    add(1, 4); add(51, 5); expect(usableCount(0)).toBe(7); expect(canReprint()).toBe(true);
    expect(fill(0).map(c => setOf(c.id)).sort()).toEqual([0, 0, 0, 1, 1, 1, 1]);
  });
});
