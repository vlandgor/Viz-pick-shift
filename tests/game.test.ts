import { beforeEach, describe, expect, it } from "vitest";
import { BATCH, LABELS, MAX_WAITING, MISPRINTS, PALETTE, RAR, SETS } from "../src/config/data";
import { S, addCopy, bookCopy, canGive, chooseSet, collected, count, dayNo, def, extraBatch, justFinished, labelsOf, loadState, newDay, newGame, owned, print, printing, setOf, spareCount, spares, today } from "../src/game/game";

beforeEach(() => newGame("Vlad"));

describe("the sets", () => {
  it("have unique ids that fit in a swap code", () => {
    expect(SETS.length).toBe(4); expect(SETS.map((_, s) => labelsOf(s).length)).toEqual([40, 30, 20, 25]);
    expect(new Set(LABELS.map(l => l.id)).size).toBe(LABELS.length); expect(new Set(LABELS.map(l => l.n)).size).toBe(LABELS.length);
    LABELS.forEach(l => { expect(l.id).toBeGreaterThan(0); expect(l.id).toBeLessThan(256); });
    expect(SETS.map((_, s) => RAR.map((_, r) => labelsOf(s).filter(l => l.r === r).length))).toEqual([[18, 11, 6, 3, 2], [12, 8, 5, 3, 2], [8, 5, 4, 2, 1], [10, 6, 4, 3, 2]]);
    expect([1, 40, 51, 80, 101, 120, 151, 175].map(setOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it("names fit the label", () => LABELS.forEach(l => expect(l.n.length).toBeLessThanOrEqual(13)));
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

describe("choosing a set", () => {
  it("prints the whole batch from the chosen set", () => {
    SETS.forEach((_, s) => { chooseSet(s); S.waiting = 1; BATCH.forEach(() => expect(setOf(print()!.id)).toBe(s)); expect(owned(s) + spareCount(s)).toBe(5); });
    expect(owned() + spareCount()).toBe(20);
  });
  it("a batch that is already printing keeps its set", () => {
    print(); chooseSet(2); BATCH.slice(1).forEach(() => expect(setOf(print()!.id)).toBe(0));
    S.waiting = 1; expect(setOf(print()!.id)).toBe(2);
  });
  it("a book from before there were sets keeps everything", () => {
    const old = { v: 1, name: "Ana", pid: 5, start: 20000, lastDay: 20003, waiting: 0, batch: null, have: { 1: [6], 30: [0, 1] }, offer: null, pending: null, closing: null, last: null, used: [], swaps: 2 };
    expect(loadState({ ...old, have: { ...old.have }, finished: true })).toBe(true);
    expect([S.set, S.done, owned(0), spareCount(0), S.name]).toEqual([0, [30], 2, 5, "Ana"]);
    loadState({ ...old, finished: false }); expect(S.done).toEqual([]);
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
  it("both packs come from the chosen set", () => SETS.forEach((_, s) => [false, true].forEach(show => {
    chooseSet(s); extraBatch(show); BATCH.forEach(() => expect(setOf(print()!.id)).toBe(s));
  })));
});

describe("unlock everything (dev options)", () => {
  it("shows a full book, makes no spares, and gives the real book back", () => {
    addCopy({ id: 1, v: 2 }); addCopy({ id: 1, v: 0 });
    const real = JSON.stringify(S.have);
    S.unlocked = true;
    expect(owned()).toBe(LABELS.length); expect(collected()).toBe(1);
    LABELS.forEach(l => expect(bookCopy(l.id)).toEqual({ id: l.id, v: l.id === 1 ? 2 : 0 }));
    expect(spareCount()).toBe(1); expect(canGive({ id: 30, v: 0 })).toBe(false);
    expect(spares().every(c => c.id === 1)).toBe(true); expect(justFinished()).toBeNull();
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
  it("finishing each set is celebrated once", () => {
    [1, 0].forEach(set => {
      const [first, ...rest] = labelsOf(set);
      rest.forEach(l => addCopy({ id: l.id, v: 0 })); expect(justFinished()).toBeNull();
      addCopy({ id: first.id, v: 0 }); expect(justFinished()).toBe(set); expect(justFinished()).toBeNull();
    });
  });
  it("a set that has grown can be finished again", () => {
    S.done = [30]; labelsOf(0).slice(1).forEach(l => addCopy({ id: l.id, v: 0 })); expect(justFinished()).toBeNull();
    addCopy({ id: 1, v: 0 }); expect(justFinished()).toBe(0); expect(justFinished()).toBeNull();
  });
  it("throws away a save from another version", () => expect(loadState({ v: 99 })).toBe(false));
});
