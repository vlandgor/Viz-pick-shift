import { beforeEach, describe, expect, it } from "vitest";
import { BATCH_SIZE, LABELS, LEGENDARY_AFTER, MAX_WAITING, FREE_BEST, ODDS, PALETTE, PRINTS, RAR, SETS, START_BATCHES, TWIN, isSpecial } from "../src/config/data";
import { S, addCopy, batchChance, bookCopy, canGive, collected, count, countOf, dayNo, def, countStreak, extraBatch, justFinished, labelsOf, loadState, newDay, newGame, nextBatchIn, owned, print, printing, removeCopy, rollPrint, setOf, spareCount, spares, specials, today } from "../src/game/game";

beforeEach(() => newGame("Vlad"));

describe("the sets", () => {
  it("have unique ids that fit in a swap code", () => {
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
  it("special prints fit in a swap code", () => expect(PRINTS.length).toBeLessThanOrEqual(8));
});

/** every copy you have, also the special ones */
const total = () => Object.values(S.have).flat().reduce((a, n) => a + n, 0);
/** print a whole batch: its rarities */
const batch = () => Array.from({ length: BATCH_SIZE }, () => def(print()!).r);

describe("printing", () => {
  it("one batch gives 5 labels, never all common", () => {
    for (let k = 0; k < 2000; k++) { S.waiting = 1; expect(batch().some(r => r > 0)).toBe(true); expect(printing()).toBe(false); }
    expect(print()).toBeNull(); expect(total()).toBe(2000 * BATCH_SIZE);
  });
  it("the best label can come out in any place", () => {
    const at = [0, 0, 0, 0, 0], runs = 20000; let n = 0;
    for (let k = 0; k < runs; k++) {
      S.waiting = 1; const rs = batch(), top = Math.max(...rs);
      if (rs.filter(r => r === top).length === 1) { at[rs.indexOf(top)]++; n++; }
    }
    at.forEach(x => expect(Math.abs(x / n - .2)).toBeLessThan(.02));
  });
  it("closing the app in the middle of a batch keeps what is out and the rest", () => {
    print(); print();
    const next = S.batch!.labels[2];
    expect(loadState(JSON.parse(JSON.stringify(S)))).toBe(true);
    expect(total()).toBe(2);
    expect(print()).toEqual(next);
  });
  it("odds come out about right", () => {
    const runs = 60000, has = [0, 0, 0, 0, 0];
    for (let k = 0; k < runs; k++) {
      S.dry = 0; S.batch = null; extraBatch(); const b = S.batch!;
      new Set(b.labels.map(c => def(c).r)).forEach(r => has[r]++);
    }
    [1, 2, 3, 4].forEach(r => expect(Math.abs(has[r] / runs / batchChance(r) - 1)).toBeLessThan(r === 4 ? .15 : .05));
    expect([3, 4].map(r => Math.round(1 / batchChance(r)))).toEqual([8, 37]);
  });
});

describe("the bad luck limit", () => {
  it("batch 70 has a legendary after 69 without one, in any place", () => {
    const places = new Set<number>();
    for (let k = 0; k < 200; k++) {
      S.dry = LEGENDARY_AFTER; S.waiting = 1; const rs = batch();
      expect(rs).toContain(4); expect(S.dry).toBe(0); places.add(rs.indexOf(4));
    }
    expect(LEGENDARY_AFTER).toBe(69); expect(places.size).toBe(BATCH_SIZE);
  });
  it("never more than 69 batches in a row without one, also with the app closed in between", () => {
    let dry = 0, worst = 0;
    for (let k = 0; k < 20000; k++) {
      S.waiting = 1; dry = batch().includes(4) ? 0 : dry + 1; worst = Math.max(worst, dry); expect(S.dry).toBe(dry);
      if (k % 50 === 0) loadState(JSON.parse(JSON.stringify(S)));
    }
    expect(worst).toBe(69);
  });
  it("starts at zero in an older book, and a show pack or a swapped legendary leaves it alone", () => {
    delete S.dry; S.waiting = 1; const got = batch().includes(4); expect(S.dry).toBe(got ? 0 : 1);
    S.dry = 40; extraBatch("show"); expect(S.dry).toBe(40); S.batch = null; extraBatch("special"); expect(S.dry).toBe(40); addCopy({ id: 29, v: 0 }); expect(S.dry).toBe(40);
  });
});

describe("mixed batches", () => {
  it("draw every label of every set, each as likely as the others of its colour", () => {
    const n = new Map<number, number>(), runs = 40000;
    for (let k = 0; k < runs; k++) { S.batch = null; extraBatch("show"); S.batch!.labels.forEach(c => n.set(c.id, (n.get(c.id) ?? 0) + 1)); }
    [0, 1, 2, 4].forEach(r => {
      const all = LABELS.filter(l => l.r === r), want = all.reduce((a, l) => a + n.get(l.id)!, 0) / all.length;
      all.forEach(l => expect(Math.abs(n.get(l.id)! / want - 1)).toBeLessThan(.15));
    });
  });
  it("a book from before there were sets keeps everything", () => {
    const old = { v: 1, name: "Ana", pid: 5, start: 20000, lastDay: 20003, waiting: 0, batch: null, have: { 1: [6], 30: [0, 1] }, offer: null, pending: null, closing: null, last: null, used: [], swaps: 2 };
    expect(loadState({ ...old, have: { ...old.have }, finished: true })).toBe(true);
    expect([S.done, owned(0), spareCount(0), S.name]).toEqual([[30], 2, 5, "Ana"]);
    loadState({ ...old, finished: false }); expect(S.done).toEqual([]);
  });
});

describe("an extra batch (dev options)", () => {
  it("leaves the waiting batches and the next free one alone", () => {
    const t = today(); S.waiting = 3;
    for (let k = 0; k < 3; k++) { expect(extraBatch()).toBe(true); batch(); }
    expect(total()).toBe(15);
    expect(S.waiting).toBe(3); expect(S.lastDay).toBe(t);
    S.waiting = 0; extraBatch(); batch();
    expect(print()).toBeNull(); expect(newDay(t + 1)).toBe(true); expect(S.waiting).toBe(1);
  });
  it("never replaces a batch that is still printing", () => {
    print(); const b = S.batch;
    expect(extraBatch()).toBe(false); expect(S.batch).toBe(b);
  });
});

describe("a show pack (dev options)", () => {
  it("has one clean legendary, always last", () => {
    for (let k = 0; k < 2000; k++) {
      expect(extraBatch("show")).toBe(true); const last = S.batch!.labels[BATCH_SIZE - 1];
      const rs = batch(); expect(rs.indexOf(4)).toBe(BATCH_SIZE - 1); expect(last.v).toBe(0);
    }
    expect(S.waiting).toBe(START_BATCHES);
  });
});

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
  it("a label printed meanwhile still counts as new and stays", () => {
    S.unlocked = true; expect(addCopy({ id: 5, v: 0 })).toBe(true); expect(canGive({ id: 5, v: 0 })).toBe(false);
    S.unlocked = false; expect(count(5)).toBe(1);
  });
});

describe("special labels", () => {
  it("are about 1 in 100, pure luck, and twins are only on labels with a code", () => {
    const runs = 400000;
    [0, 1, 2, 3, 4].forEach(r => {
      const n = PRINTS.map(() => 0); for (let k = 0; k < runs; k++) n[rollPrint(r)]++;
      PRINTS.forEach((p, v) => {
        if (!v) return;
        const odds = p.codeOnly && r > 1 ? 0 : p.odds;
        if (!odds) expect(n[v]).toBe(0); else expect(Math.abs(n[v] / runs / odds - 1)).toBeLessThan(.2);
      });
    });
    expect(PRINTS.reduce((a, p) => a + p.odds, 0)).toBeCloseTo(.0107, 3);
  });
  it("fill the place in the book as an ordinary label, and are listed on their own, newest first", () => {
    expect(addCopy({ id: 2, v: 3 })).toBe(true); expect(bookCopy(2)).toEqual({ id: 2, v: 0 }); expect(owned()).toBe(1);
    addCopy({ id: 26, v: 5 }, "Ana");
    expect(specials()).toEqual([{ id: 26, v: 5, day: today(), from: "Ana" }, { id: 2, v: 3, day: today() }]); expect(S.freshFind).toBe(true);
  });
  it("are never spares, and can be given away when another copy stays", () => {
    addCopy({ id: 2, v: 3 }); expect(canGive({ id: 2, v: 3 })).toBe(false);
    addCopy({ id: 2, v: 0 }); expect(canGive({ id: 2, v: 3 })).toBe(true);
    // the special one keeps the place in the book, so the ordinary one is free
    expect(spares()).toEqual([{ id: 2, v: 0, n: 1 }]); expect(spareCount()).toBe(1);
    removeCopy({ id: 2, v: 3 }); expect(specials()).toEqual([]); expect(spareCount()).toBe(0);
    addCopy({ id: 3, v: 4 }); addCopy({ id: 3, v: 4 }); expect(spareCount()).toBe(0); expect(canGive({ id: 3, v: 4 })).toBe(true);
    removeCopy({ id: 3, v: 4 }); expect(specials().length).toBe(1);
  });
  it("in a book from before Specials are put on the list once", () => {
    const old = JSON.parse(JSON.stringify(S)); delete old.finds; old.have = { 1: [2, 1], 9: [0, 0, 2], 26: [1] };
    loadState(old); expect(specials().map(f => [f.id, f.v, f.day])).toEqual([[9, 2, 0], [9, 2, 0], [1, 1, 0]]); expect(S.freshFind).toBe(true);
    S.freshFind = false; loadState(JSON.parse(JSON.stringify(S))); expect(specials().length).toBe(3); expect(S.freshFind).toBe(false);
  });
  it("a special pack (dev options) has one for sure", () => {
    const seen = new Set<number>();
    for (let k = 0; k < 500; k++) {
      extraBatch("special"); const vs = S.batch!.labels.map(c => { if (def(c).r > 1) expect(c.v).not.toBe(TWIN); return c.v; });
      expect(vs.some(isSpecial)).toBe(true); vs.forEach(v => seen.add(v)); batch();
    }
    expect([...seen].filter(v => v !== TWIN).sort()).toEqual([0, 3, 4, 5]); expect(S.waiting).toBe(START_BATCHES);
    expect(specials().every(c => countOf(c) > 0)).toBe(true);
  });
});

describe("twins", () => {
  it("are ordinary labels: in the book before a clean copy, and never in Specials", () => {
    expect(isSpecial(TWIN)).toBe(false); expect(addCopy({ id: 8, v: TWIN })).toBe(true);
    expect(bookCopy(8)).toEqual({ id: 8, v: TWIN }); expect([spareCount(), specials().length, S.freshFind]).toEqual([0, 0, undefined]);
    expect(canGive({ id: 8, v: TWIN })).toBe(false); expect(addCopy({ id: 8, v: 0 })).toBe(false); expect(bookCopy(8)).toEqual({ id: 8, v: TWIN });
    // one spare: the clean one, but the twin can be given in its place
    expect(spareCount()).toBe(1); expect(spares()).toEqual([{ id: 8, v: 0, n: 1 }, { id: 8, v: TWIN, n: 0 }]);
    removeCopy({ id: 8, v: TWIN }); expect(bookCopy(8)).toEqual({ id: 8, v: 0 }); expect(spares()).toEqual([]);
  });
  it("are spares when there are more of them, also next to a special one", () => {
    addCopy({ id: 8, v: TWIN }); addCopy({ id: 8, v: TWIN }); expect(spares()).toEqual([{ id: 8, v: TWIN, n: 1 }]);
    addCopy({ id: 8, v: 5 }); addCopy({ id: 8, v: 0 }); expect(spares()).toEqual([{ id: 8, v: 0, n: 1 }, { id: 8, v: TWIN, n: 2 }]); expect(spareCount()).toBe(3);
  });
  it("in Specials from before move to the book, and an empty page has no news", () => {
    const f = (id: number, v: number) => ({ id, v, day: 20000 });
    const old = (finds: object[], have: object) => { loadState(JSON.parse(JSON.stringify({ ...S, finds, have, freshFind: true }))); };
    old([f(8, 6)], { 8: [1, 0, 0, 0, 0, 0, 1] });
    expect([specials(), S.freshFind, bookCopy(8), spareCount(), total()]).toEqual([[], false, { id: 8, v: TWIN }, 1, 2]);
    old([f(8, 6), f(2, 3)], { 8: [0, 0, 0, 0, 0, 0, 1], 2: [0, 0, 0, 1] });
    expect([specials(), S.freshFind, total()]).toEqual([[f(2, 3)], true, 2]);
  });
});

describe("days", () => {
  it("gives one batch a day and keeps the ones that were not printed, up to 5", () => {
    const t = today(); S.waiting = 0;
    expect(newDay(t)).toBe(false);
    expect(newDay(t + 1)).toBe(true); expect(S.waiting).toBe(1); expect(dayNo()).toBe(2);
    newDay(t + 2); expect(S.waiting).toBe(3); newDay(t + 30); expect(S.waiting).toBe(5); expect(MAX_WAITING).toBe(5);
    expect(newDay(t + 31)).toBe(false); expect(S.waiting).toBe(5); print(); expect(newDay(t + 32)).toBe(true); expect(S.waiting).toBe(5);
  });
  it("a book that saved more before there was a limit keeps them", () => {
    S.waiting = 9; expect(newDay(today() + 1)).toBe(false); expect(S.waiting).toBe(9);
  });
  it("a new book starts with 3 batches, and the next day adds one", () => {
    expect(S.waiting).toBe(3); newDay(today() + 1); expect(S.waiting).toBe(4);
    for (let k = 0; k < 4; k++) batch();
    expect(total()).toBe(20); expect(print()).toBeNull();
  });
  it("a clock moved back and forth gives nothing extra", () => {
    const t = today(); S.waiting = 0; newDay(t + 1); newDay(t - 5); newDay(t + 1);
    expect(S.waiting).toBe(1);
  });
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
    S.done = [30]; labelsOf(0).slice(1).forEach(l => addCopy({ id: l.id, v: 0 })); expect(justFinished()).toBeNull();
    addCopy({ id: 1, v: 0 }); expect(justFinished()).toBe(0); expect(justFinished()).toBeNull();
  });
  it("throws away a save from another version", () => expect(loadState({ v: 99 })).toBe(false));
});

describe("three days in a row", () => {
  it("gives a free batch on every third day", () => {
    const t = today(), got: number[] = []; S.waiting = 0;
    for (let d = 1; d <= 8; d++) { newDay(t + d); got.push(S.waiting); S.waiting = 0; S.free = 0; }
    expect(got).toEqual([1, 2, 1, 1, 2, 1, 1, 2]); expect(S.streak).toBe(3);
  });
  it("starts again after a missed day, and the same day counts once", () => {
    const t = today(); S.waiting = 0; newDay(t + 1); newDay(t + 1); expect(S.streak).toBe(2);
    newDay(t + 3); expect(S.streak).toBe(1); expect(S.free ?? 0).toBe(0);
    S.waiting = 0; newDay(t + 4); newDay(t + 5); expect([S.streak, S.free]).toEqual([3, 1]);
  });
  it("waits for room when 5 batches are saved", () => {
    const t = today(); S.waiting = 5; newDay(t + 1); newDay(t + 2);
    expect([S.waiting, S.owed]).toEqual([5, true]);
    newDay(t + 3); expect([S.waiting, S.owed, S.streak]).toEqual([5, true, 1]);
    print(); expect([S.waiting, S.free, S.owed]).toEqual([5, 1, false]);
  });
  it("is never better than Rare, comes first and leaves the bad luck count alone", () => {
    for (let k = 0; k < 400; k++) {
      S.batch = null; S.waiting = 2; S.free = 1; S.dry = LEGENDARY_AFTER;
      print(); expect([S.waiting, S.free, S.dry]).toEqual([1, 0, LEGENDARY_AFTER]);
      const rs = S.batch!.labels.map(c => def(c).r); expect(Math.max(...rs)).toBeLessThanOrEqual(FREE_BEST); expect(Math.max(...rs)).toBeGreaterThan(0);
    }
    S.batch = null; print(); expect(S.batch!.labels.some(c => def(c).r === 4)).toBe(true);
  });
  it("an old book starts at day 1 and counts on", () => {
    const old = JSON.parse(JSON.stringify(S)); delete old.streak; old.lastDay--; old.start--;
    loadState(old); expect(S.streak).toBe(2); countStreak(true); expect(S.free).toBe(1);
  });
});

describe("the first open", () => {
  it("has the first batch on the printer, and the other two waiting", () => {
    newGame(); expect(S.intro).toBe(true); expect(S.waiting).toBe(START_BATCHES - 1); expect(S.batch!.out).toBe(0);
    print(); const again = JSON.parse(JSON.stringify(S)); loadState(again);
    expect(S.intro).toBe(true); expect(S.waiting).toBe(START_BATCHES - 1); expect(S.batch!.out).toBe(1);
  });
  it("is only for a book without a name, or a new start", () => {
    expect(S.intro).toBeUndefined(); expect(S.waiting).toBe(START_BATCHES);
    newGame("Vlad", true); expect(S.intro).toBe(true);
    newGame("Vlad"); const old = JSON.parse(JSON.stringify(S)); delete old.starter; loadState(old); expect(S.intro).toBeUndefined();
  });
  it("the starting batches always give a spare, and keep their colours", () => {
    let common = 0, all = 0;
    for (let k = 0; k < 3000; k++) {
      newGame(k % 2 ? "" : "Vlad");
      for (let n = 0; n < START_BATCHES * BATCH_SIZE; n++) { if (def(print()!).r === 0) common++; all++; }
      expect(S.waiting).toBe(0); expect(S.starter).toBe(0); expect(spareCount()).toBeGreaterThan(0);
    }
    expect(common / all).toBeGreaterThan(.52); expect(common / all).toBeLessThan(.61);
  });
});
