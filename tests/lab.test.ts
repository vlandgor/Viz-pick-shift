import { beforeEach, describe, expect, it } from "vitest";
import { LABELS, LEGENDARY_AFTER, MAX_WAITING, RAR, SETS } from "../src/config/data";
import { REAL, S, addCopy, collected, dayNo, def, extraBatch, held, justFinished, newGame, owned, print, printing, setDailyLuck, spareCount, today } from "../src/game/game";
import { almostFinish, anySlot, canPrint, fillBook, giveSpares, putPack, skipDay, tryPacks } from "../src/game/lab";
import { usableCount } from "../src/game/reprint";

beforeEach(() => { setDailyLuck(REAL); newGame("Vlad"); });

describe("a pack you choose", () => {
  it("prints exactly those labels, in order, and random ones of the right colour", () => {
    for (let k = 0; k < 300; k++) {
      S.dry = 12; putPack([{ r: -1, id: 8, v: 6 }, { r: 3, id: 26, v: 5 }, { r: 3, id: 0, v: 0 }, anySlot(), { r: 4, id: 29, v: 0 }]);
      const got = []; while (printing()) got.push(print()!);
      expect([got[0], got[1], got[4]]).toEqual([{ id: 8, v: 6 }, { id: 26, v: 5 }, { id: 29, v: 0 }]); expect(def(got[2]).r).toBe(3);
      expect([got.length, S.dry, S.waiting]).toEqual([5, 12, 1]);
    }
  });
  it("only offers prints a label can have", () => {
    expect([0, 1, 2, 3, 4, 5, 6].filter(v => canPrint(8, v))).toEqual([0, 3, 4, 5, 6]);
    expect([0, 1, 2, 3, 4, 5, 6].filter(v => canPrint(26, v))).toEqual([0, 3, 4, 5]);
  });
});

describe("other odds", () => {
  it("come out as set", () => {
    const t = tryPacks({ odds: [35, 25, 20, 12, 8], special: 15 }, 20000);
    // five commons in a row are rolled again, which moves everything a little
    const all = .35 ** 5, want = [35, 25, 20, 12, 8].map((o, r) => (o - (r ? 0 : 100 * all)) / (1 - all));
    want.forEach((w, r) => expect(Math.abs(t.got[r] - w)).toBeLessThan(.7)); expect(Math.abs(t.special - 15)).toBeLessThan(.7);
  });
  it("only one colour works, also only commons, up to the bad luck limit", () => {
    RAR.forEach((_, r) => {
      const t = tryPacks({ odds: RAR.map((_, k) => k === r ? 100 : 0), special: 0 }, 700);
      if (r === 4) expect(t.got[4]).toBe(100); else { expect(t.longest).toBe(LEGENDARY_AFTER); expect(t.withLegendary).toBe(10); }
      expect(t.special).toBe(0);
    });
  });
  it("special at 100 makes every label special", () => {
    extraBatch("regular", { odds: [20, 20, 20, 20, 20], special: 100 });
    S.batch!.labels.forEach(c => { expect(c.v).toBeGreaterThan(2); expect(canPrint(c.id, c.v)).toBe(true); });
  });
  it("can be kept for the daily batches, and taken back", () => {
    setDailyLuck({ odds: [0, 0, 0, 100, 0], special: 0 }); expect(def(print()!).r).toBe(3);
    setDailyLuck(REAL); let epics = 0;
    for (let k = 0; k < 200; k++) { S.batch = null; S.dry = 0; extraBatch(); epics += S.batch!.labels.filter(c => def(c).r === 3).length; }
    expect(epics).toBeLessThan(100);
  });
  it("trying packs changes nothing in the book", () => {
    const was = JSON.stringify(S); tryPacks(REAL); expect(JSON.stringify(S)).toBe(was);
  });
});

describe("situations", () => {
  it("one label is missing, it finishes the set, and that works again and again", () => {
    SETS.forEach((_, s) => {
      for (let k = 0; k < 2; k++) {
        const id = almostFinish(s); expect(held(id)).toBe(0); expect(justFinished()).toBeNull();
        putPack([{ r: -1, id, v: 0 }, anySlot(), anySlot(), anySlot(), anySlot()]); print(); expect(justFinished()).toBe(s); S.batch = null;
      }
    });
  });
  it("a missing label takes its special prints along", () => {
    addCopy({ id: 21, v: 4 }); addCopy({ id: 1, v: 4 }); expect(almostFinish(0)).toBe(21); expect(S.finds!.map(f => f.id)).toEqual([1]);
  });
  it("spares are enough for a reprint of every colour, and a second time adds none", () => {
    giveSpares(); [0, 1, 2, 3].forEach(r => expect(usableCount(r)).toBe(7)); giveSpares(); expect(spareCount()).toBe(28);
  });
  it("a full book has every label and no celebrations waiting", () => {
    fillBook(); expect([collected(), owned(), spareCount(), justFinished()]).toEqual([LABELS.length, LABELS.length, 0, null]);
  });
  it("the next day brings a batch, up to the limit, and leaves the real day alone", () => {
    skipDay(); expect([dayNo(), S.waiting, S.lastDay]).toEqual([2, 2, today()]);
    for (let k = 0; k < 4; k++) skipDay(); expect([dayNo(), S.waiting]).toEqual([6, MAX_WAITING]);
  });
});
