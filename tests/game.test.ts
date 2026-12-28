import { beforeEach, describe, expect, it } from "vitest";
import { LABELS, ODDS, PALETTE, RAR, SETS, TWIN, isSpecial } from "../src/config/data";
import { S, batchChance, blank, batchDue, bookCopy, canGive, clock, collected, count, dayNo, justFinished, labelsOf, nextBatchAt, nextBatchIn, owned, setClock, setOf, setState, spareCount, spares, specials, today } from "../src/game/game";
import { addCopy } from "./book";

beforeEach(() => setState(blank()));

describe("the sets", () => {
  it("have unique ids from 1 to 255", () => {
    expect(SETS.length).toBe(4); expect(SETS.map((_, s) => labelsOf(s).length)).toEqual([40, 30, 20, 25]);
    expect(new Set(LABELS.map(l => l.id)).size).toBe(LABELS.length); expect(new Set(LABELS.map(l => l.n)).size).toBe(LABELS.length);
    LABELS.forEach(l => { expect(l.id).toBeGreaterThan(0); expect(l.id).toBeLessThan(256); });
    expect(SETS.map((_, s) => RAR.map((_, r) => labelsOf(s).filter(l => l.r === r).length))).toEqual([[18, 11, 6, 3, 2], [12, 8, 5, 3, 2], [8, 5, 4, 2, 1], [10, 6, 4, 3, 2]]);
    expect([1, 40, 51, 80, 101, 120, 151, 175].map(setOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it("have a picture label of their own on the cover", () => SETS.forEach((s, k) => {
    expect(setOf(s.cover)).toBe(k); expect(LABELS.find(l => l.id === s.cover)?.art).toBeTruthy();
  }));
  it("names fit the label", () => LABELS.forEach(l => expect(l.n.length).toBeLessThanOrEqual(13)));
  it("pictures fit the label and use known colours", () => {
    LABELS.forEach(l => {
      expect(!!l.art).toBe(l.r >= 2);
      if (l.art) { expect(l.art.length).toBeLessThanOrEqual(8); l.art.forEach(row => { expect(row.length).toBeLessThanOrEqual(19); [...row].forEach(ch => expect(ch === "." || ch in PALETTE).toBe(true)); }); }
    });
  });
  it("odds add up to 100", () => expect(ODDS.reduce((a, b) => a + b, 0)).toBe(100));
});

it("the chance of a batch with an epic or a legendary, as the big reveal tells it", () =>
  expect([3, 4].map(r => Math.round(1 / batchChance(r)))).toEqual([8, 37]));

describe("unlock everything (dev options)", () => {
  it("shows a full book, makes no spares, and gives the real book back", () => {
    addCopy({ id: 1, v: 2 }); addCopy({ id: 1, v: 0 });
    const real = JSON.stringify(S.have);
    S.unlocked = true;
    expect(owned()).toBe(LABELS.length); expect(collected()).toBe(1);
    LABELS.forEach(l => expect(bookCopy(l.id)).toEqual({ id: l.id, v: 0 }));
    expect(spareCount()).toBe(1); expect(canGive({ id: 30, v: 0 })).toBe(false);
    expect(spares().every(c => c.id === 1)).toBe(true); expect(justFinished()).toBeNull();
    S.unlocked = false;
    expect(owned()).toBe(1); expect(JSON.stringify(S.have)).toBe(real);
  });
  it("stays on when the server answers, and only with the dev options", () => {
    S.unlocked = true; setState({ ...blank(), dev: true }); expect(S.unlocked).toBe(true); setState(blank()); expect(S.unlocked).toBe(false);
  });
  it("a label printed meanwhile still counts as new and stays", () => {
    S.unlocked = true; expect(addCopy({ id: 5, v: 0 })).toBe(true); expect(canGive({ id: 5, v: 0 })).toBe(false);
    S.unlocked = false; expect(count(5)).toBe(1);
  });
});

describe("special labels", () => {
  it("fill the place in the book as an ordinary label, and are listed on their own, newest first", () => {
    expect(addCopy({ id: 2, v: 3 })).toBe(true); expect(bookCopy(2)).toEqual({ id: 2, v: 0 }); expect(owned()).toBe(1);
    S.finds = [{ id: 2, v: 3, day: 5 }, { id: 26, v: 5, day: 6, from: "Ana" }]; expect(specials().map(f => f.id)).toEqual([26, 2]);
    delete S.finds; expect(specials()).toEqual([]);
  });
  it("are never spares, and can be given away when another copy stays", () => {
    addCopy({ id: 2, v: 3 }); expect(canGive({ id: 2, v: 3 })).toBe(false);
    addCopy({ id: 2, v: 0 }); expect(canGive({ id: 2, v: 3 })).toBe(true);
    // the special one keeps the place in the book, so the ordinary one is free
    expect(spares()).toEqual([{ id: 2, v: 0, n: 1 }]); expect(spareCount()).toBe(1);
    addCopy({ id: 3, v: 4 }); addCopy({ id: 3, v: 4 }); expect(spareCount()).toBe(1); expect(canGive({ id: 3, v: 4 })).toBe(true);
  });
});

describe("twins", () => {
  it("are ordinary labels: in the book before a clean copy, and never in Specials", () => {
    expect(isSpecial(TWIN)).toBe(false); expect(addCopy({ id: 8, v: TWIN })).toBe(true);
    expect(bookCopy(8)).toEqual({ id: 8, v: TWIN }); expect([spareCount(), specials().length, S.freshFind]).toEqual([0, 0, undefined]);
    expect(canGive({ id: 8, v: TWIN })).toBe(false); expect(addCopy({ id: 8, v: 0 })).toBe(false); expect(bookCopy(8)).toEqual({ id: 8, v: TWIN });
    // one spare: the clean one, but the twin can be given in its place
    expect(spareCount()).toBe(1); expect(spares()).toEqual([{ id: 8, v: 0, n: 1 }, { id: 8, v: TWIN, n: 0 }]);
    S.have[8][TWIN] = 0; expect(bookCopy(8)).toEqual({ id: 8, v: 0 }); expect(spares()).toEqual([]);
  });
  it("are spares when there are more of them, also next to a special one", () => {
    addCopy({ id: 8, v: TWIN }); addCopy({ id: 8, v: TWIN }); expect(spares()).toEqual([{ id: 8, v: TWIN, n: 1 }]);
    addCopy({ id: 8, v: 5 }); addCopy({ id: 8, v: 0 }); expect(spares()).toEqual([{ id: 8, v: 0, n: 1 }, { id: 8, v: TWIN, n: 2 }]); expect(spareCount()).toBe(3);
  });
});

describe("days", () => {
  it("counts from the first one", () => { S.start = 20000; S.lastDay = 20003; expect(dayNo()).toBe(4); });
  it("a new day starts at local midnight", () => {
    expect(today(new Date(2026, 11, 23, 0, 1)) - today(new Date(2026, 11, 22, 23, 59))).toBe(1);
  });
  it("counts the minutes to the next batch", () => {
    S.lastDay = today(new Date(2026, 11, 26, 12));
    expect(nextBatchIn(new Date(2026, 11, 26, 11, 39))).toBe(12 * 60 + 21);
    expect(nextBatchIn(new Date(2026, 11, 26, 23, 59, 40))).toBe(1);
    // the clock was set back a day: the next batch is a day further
    expect(nextBatchIn(new Date(2026, 11, 25, 23, 0))).toBe(25 * 60);
  });
  it("follows the server's clock, whatever the phone's says", () => {
    const real = Date.UTC(2026, 11, 26, 12), day = 864e5; S.nextAt = real + day / 2;
    for (const wrong of [day, -day, 400 * day]) {
      setClock(real, real + wrong); const now = clock(real + wrong);
      expect(now.getTime()).toBe(real); expect(nextBatchIn(now)).toBe(720); expect(batchDue(now)).toBe(false); expect(batchDue(clock(real + wrong + day / 2))).toBe(true);
    }
    setClock(0, 0); expect(nextBatchAt().getTime()).toBe(S.nextAt);
  });
});

describe("book and spares", () => {
  it("the first copy goes in the book and the rest are spares", () => {
    expect(addCopy({ id: 1, v: 0 })).toBe(true); expect(canGive({ id: 1, v: 0 })).toBe(false);
    expect(addCopy({ id: 1, v: 0 })).toBe(false); expect(canGive({ id: 1, v: 0 })).toBe(true);
    expect(spares()).toEqual([{ id: 1, v: 0, n: 1 }]);
  });
  it("finishing each set is celebrated once", () => {
    [1, 0].forEach(set => {
      const [first, ...rest] = labelsOf(set);
      rest.forEach(l => addCopy({ id: l.id, v: 0 })); expect(justFinished()).toBeNull();
      addCopy({ id: first.id, v: 0 }); expect(justFinished()).toBe(set); expect(justFinished()).toBeNull();
    });
  });
  it("a set that has grown can be finished again", () => {
    S.done = { 0: 30 }; labelsOf(0).slice(1).forEach(l => addCopy({ id: l.id, v: 0 })); expect(justFinished()).toBeNull();
    addCopy({ id: 1, v: 0 }); expect(justFinished()).toBe(0); expect(justFinished()).toBeNull();
  });
});
