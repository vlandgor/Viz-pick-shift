import { beforeEach, describe, expect, it } from "vitest";
import { BATCH, LABELS, MAX_WAITING, MISPRINTS, PALETTE, RAR } from "../src/config/data";
import { S, addCopy, bookCopy, canGive, collected, count, dayNo, def, extraBatch, justFinished, loadState, newDay, newGame, owned, print, printing, spareCount, spares, today } from "../src/game/game";

beforeEach(() => newGame("Vlad"));

describe("the set", () => {
  it("has 30 labels with unique ids that fit in a swap code", () => {
    expect(LABELS.length).toBe(30);
    expect(new Set(LABELS.map(l => l.id)).size).toBe(30);
    LABELS.forEach(l => { expect(l.id).toBeGreaterThan(0); expect(l.id).toBeLessThan(256); });
    expect(RAR.map((_, r) => LABELS.filter(l => l.r === r).length)).toEqual([12, 8, 5, 3, 2]);
  });
  it("pictures fit the label and use known colours", () => {
    LABELS.forEach(l => {
      expect(!!l.art).toBe(l.r >= 2);
      if (l.art) { expect(l.art.length).toBeLessThanOrEqual(8); l.art.forEach(row => { expect(row.length).toBeLessThanOrEqual(19); [...row].forEach(ch => expect(ch === "." || ch in PALETTE).toBe(true)); }); }
    });
  });
  it("odds add up to 100", () => BATCH.forEach(o => expect(o.reduce((a, b) => a + b, 0)).toBe(100)));
  it("misprints fit in a swap code", () => expect(MISPRINTS.length).toBeLessThanOrEqual(8));
});

describe("printing", () => {
  it("one batch gives three commons, an uncommon and a rare or better, last", () => {
    const rs = BATCH.map(() => def(print()!).r);
    expect(rs.slice(0, 4)).toEqual([0, 0, 0, 1]);
    expect(rs[4]).toBeGreaterThanOrEqual(2);
    expect(printing()).toBe(false);
    expect(print()).toBeNull();
    expect(owned() + spareCount()).toBe(5);
  });
  it("closing the app in the middle of a batch keeps what is out and the rest", () => {
    print(); print();
    const next = S.batch!.labels[2];
    expect(loadState(JSON.parse(JSON.stringify(S)))).toBe(true);
    expect(owned() + spareCount()).toBe(2);
    expect(print()).toEqual(next);
  });
  it("odds and misprints come out about right", () => {
    const n = [0, 0, 0, 0, 0]; let mis = 0;
    for (let k = 0; k < 20000; k++) {
      S.waiting = 1; BATCH.forEach(() => { const c = print()!; n[def(c).r]++; if (c.v) mis++; });
    }
    expect(n[4] / 20000).toBeCloseTo(0.1, 1); expect(n[3] / 20000).toBeCloseTo(0.25, 1);
    expect(mis / 100000).toBeCloseTo(0.05, 2);
  });
});

describe("an extra batch (dev options)", () => {
  it("leaves the waiting batches and the next free one alone", () => {
    const t = today(); S.waiting = MAX_WAITING;
    for (let k = 0; k < 3; k++) { expect(extraBatch()).toBe(true); BATCH.forEach(() => print()); }
    expect(owned() + spareCount()).toBe(15);
    expect(S.waiting).toBe(MAX_WAITING); expect(S.lastDay).toBe(t);
    S.waiting = 0; extraBatch(); BATCH.forEach(() => print());
    expect(print()).toBeNull(); expect(newDay(t + 1)).toBe(true); expect(S.waiting).toBe(1);
  });
  it("never replaces a batch that is still printing", () => {
    print(); const b = S.batch;
    expect(extraBatch()).toBe(false); expect(S.batch).toBe(b);
  });
});

describe("a show pack (dev options)", () => {
  it("is a normal batch with a clean legendary last, and only there", () => {
    for (let k = 0; k < 300; k++) {
      expect(extraBatch(true)).toBe(true);
      const cs = BATCH.map(() => print()!);
      expect(cs.map(c => def(c).r)).toEqual([0, 0, 0, 1, 4]); expect(cs[4].v).toBe(0);
    }
    expect(S.waiting).toBe(1);
  });
});

describe("unlock everything (dev options)", () => {
  it("shows a full book, makes no spares, and gives the real book back", () => {
    addCopy({ id: 1, v: 2 }); addCopy({ id: 1, v: 0 });
    const real = JSON.stringify(S.have);
    S.unlocked = true;
    expect(owned()).toBe(LABELS.length); expect(collected()).toBe(1);
    LABELS.forEach(l => expect(bookCopy(l.id)).toEqual({ id: l.id, v: l.id === 1 ? 2 : 0 }));
    expect(spareCount()).toBe(1); expect(canGive({ id: 30, v: 0 })).toBe(false);
    expect(spares().every(c => c.id === 1)).toBe(true); expect(justFinished()).toBe(false);
    S.unlocked = false;
    expect(owned()).toBe(1); expect(JSON.stringify(S.have)).toBe(real);
  });
  it("a label printed meanwhile still counts as new and stays", () => {
    S.unlocked = true; expect(addCopy({ id: 5, v: 0 })).toBe(true); expect(canGive({ id: 5, v: 0 })).toBe(false);
    S.unlocked = false; expect(count(5)).toBe(1);
  });
});

describe("days", () => {
  it("gives one batch a day and lets missed days wait, up to the limit", () => {
    const t = today(); S.waiting = 0;
    expect(newDay(t)).toBe(false);
    expect(newDay(t + 1)).toBe(true); expect(S.waiting).toBe(1); expect(dayNo()).toBe(2);
    newDay(t + 9); expect(S.waiting).toBe(MAX_WAITING);
  });
  it("a clock moved back and forth gives nothing extra", () => {
    const t = today(); S.waiting = 0; newDay(t + 1); newDay(t - 5); newDay(t + 1);
    expect(S.waiting).toBe(1);
  });
  it("a new day starts at local midnight", () => {
    expect(today(new Date(2026, 11, 23, 0, 1)) - today(new Date(2026, 11, 22, 23, 59))).toBe(1);
  });
});

describe("book and spares", () => {
  it("the first copy goes in the book and the rest are spares", () => {
    expect(addCopy({ id: 1, v: 0 })).toBe(true); expect(canGive({ id: 1, v: 0 })).toBe(false);
    expect(addCopy({ id: 1, v: 0 })).toBe(false); expect(canGive({ id: 1, v: 0 })).toBe(true);
    expect(spares()).toEqual([{ id: 1, v: 0, n: 1 }]);
  });
  it("shows a misprint in the book, and either copy can be offered", () => {
    addCopy({ id: 2, v: 0 }); addCopy({ id: 2, v: 3 });
    expect(bookCopy(2)).toEqual({ id: 2, v: 3 });
    expect(count(2)).toBe(2); expect(spares().length).toBe(2); expect(spareCount()).toBe(1);
  });
  it("finishing the set is celebrated once", () => {
    LABELS.slice(1).forEach(l => addCopy({ id: l.id, v: 0 })); expect(justFinished()).toBe(false);
    addCopy({ id: LABELS[0].id, v: 0 }); expect(justFinished()).toBe(true); expect(justFinished()).toBe(false);
  });
  it("throws away a save from another version", () => expect(loadState({ v: 99 })).toBe(false));
});
