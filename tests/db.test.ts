// The rules on the server, on a real Postgres in memory (tools/backend/db.mjs).
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
// @ts-expect-error plain JavaScript
import { openDb } from "../tools/backend/db.mjs";
import { BATCH_SIZE, FREE_BEST, LABELS, LEGENDARY_AFTER, MAX_WAITING, ODDS, PRINTS, REPRINT_CHOOSE_MAX, REPRINT_COST, START_BATCHES, STREAK_DAYS, TWIN, isSpecial } from "../src/config/data";
import type { Copy, GameState } from "../src/core/types";
import { def, setOf } from "../src/game/game";

interface Answer { state: GameState & { batch: { no: number } }; got?: Copy & { isNew: boolean }; ok?: boolean; offer?: { swap: number; name: string; get: Copy } }
let db: { query: (q: string, p?: unknown[]) => Promise<{ rows: any[] }>; exec: (q: string) => Promise<unknown> };
let rpc: (fn: string, args?: object, uid?: string | null, role?: string) => Promise<Answer>;
let join: (name: string, tz?: string) => Promise<string>;
let ana = "", ben = "";

beforeAll(async () => { ({ db, rpc, join } = await openDb()); }, 60000);
beforeEach(async () => {
  await db.exec("delete from auth.users; delete from game.secrets;");
  ana = await join("Ana"); ben = await join("Ben");
});
const give = (p: string, id: number, n: number, v = 0) =>
  db.query("insert into game.copies (player, label, misprint, n) values ($1, $2, $3, $4) on conflict (player, label, misprint) do update set n = game.copies.n + excluded.n", [p, id, v, n]);
const state = async (p: string) => (await rpc("my_game", {}, p)).state;
const print = (p: string, req = randomUUID()) => rpc("print_label", { p_req: req }, p);
const reprint = (p: string, tray: Copy[], pick: number | null = null, req = randomUUID()) => rpc("reprint", { p_req: req, p_tray: JSON.stringify(tray), p_pick: pick }, p);
const of = (id: number, n = 1, v = 0): Copy[] => Array.from({ length: n }, () => ({ id, v }));
const sum = (s: GameState) => Object.values(s.have).flat().reduce((a, b) => a + b, 0);
const waiting = (p: string, n: number) => db.query("update game.players set waiting = $2 where id = $1", [p, n]);

describe("the server and data.ts", () => {
  it("have the same rules", async () => {
    const [r] = (await db.query("select * from game.rules")).rows;
    expect({ ...r, odds: r.odds.map(Number), misprint_odds: r.misprint_odds.map((x: string) => (+x).toFixed(8)) }).toEqual({
      one: true, batch_size: BATCH_SIZE, odds: ODDS, legendary_after: LEGENDARY_AFTER, start_batches: START_BATCHES, max_waiting: MAX_WAITING, misprints: PRINTS.length - 1,
      misprint_odds: PRINTS.slice(1).map(p => p.odds.toFixed(8)), misprint_code_only: PRINTS.flatMap((p, v) => p.codeOnly ? [v] : []), misprint_ordinary: [TWIN], reprint_cost: REPRINT_COST, reprint_choose_max: REPRINT_CHOOSE_MAX, streak_days: STREAK_DAYS, free_best: FREE_BEST });
  });
  it("have the same labels", async () => {
    expect((await db.query("select * from game.labels order by id")).rows)
      .toEqual(LABELS.map(l => ({ id: l.id, set_no: setOf(l.id), rarity: l.r })).sort((a, b) => a.id - b.id));
  });
});

describe("the first open", () => {
  it("a guest prints, and then takes a name", async () => {
    const g = await join("~0123456789ab"); expect(await state(g)).toMatchObject({ guest: true, waiting: START_BATCHES, starter: START_BATCHES, batch: null });
    const { state: s } = await print(g); expect(s).toMatchObject({ guest: true, waiting: START_BATCHES - 1, starter: START_BATCHES - 1 });
    await expect(rpc("rename_me", { p_name: "ana" }, g)).rejects.toThrow("taken"); expect((await state(g)).guest).toBe(true);
    expect((await rpc("rename_me", { p_name: "Gus" }, g)).state).toMatchObject({ guest: false, name: "Gus", waiting: START_BATCHES - 1 });
    expect(await rpc("sign_in_id", { p_name: "gus" })).toBe(g); expect((await state(ana)).guest).toBe(false);
  });
  it("the starting batches always give a spare, and nothing else is changed", async () => {
    let common = 0, helped = 0; const N = 60;
    for (let k = 0; k < N; k++) {
      const p = await join(`P${k}`); let s!: GameState;
      for (let n = 0; n < START_BATCHES * BATCH_SIZE; n++) { const a = await print(p); s = a.state; if (def(a.got!).r === 0) common++; }
      expect(s).toMatchObject({ waiting: 0, starter: 0 }); expect(sum(s)).toBe(START_BATCHES * BATCH_SIZE);
      const spare = Object.values(s.have).filter(h => h.reduce((a, b) => a + b, 0) > 1 && h.some((n, v) => n && !isSpecial(v))); expect(spare.length).toBeGreaterThan(0);
      if (spare.length === 1) helped++;
      await db.query("update game.players set created_at = now() - interval '2 hours' where id = $1", [p]);
    }
    expect(helped).toBeGreaterThan(0); expect(common / N / START_BATCHES / BATCH_SIZE).toBeGreaterThan(.45); expect(common / N / START_BATCHES / BATCH_SIZE).toBeLessThan(.68);
  }, 60000);
  it("with a batch without duplicates, one label of the same colour becomes one you have", async () => {
    const p = await join("Dee"); await give(p, 5, 1); const [b] = (await db.query("insert into game.batches (player, kind, labels, misprints) values ($1, 'daily', '{1,13,21,26,29}', '{4,0,0,0,0}') returning id", [p])).rows;
    await db.query("update game.players set batch = $2 where id = $1", [p, b.id]); const labels = async () => (await db.query("select labels from game.batches where id = $1", [b.id])).rows[0].labels;
    // the only common is a special one, and nothing else matches: it stays
    await db.query("select game.ensure_spare($1)", [p]); expect(await labels()).toEqual([1, 13, 21, 26, 29]);
    await db.query("update game.batches set misprints[1] = 0 where id = $1", [b.id]); await db.query("select game.ensure_spare($1)", [p]); expect(await labels()).toEqual([5, 13, 21, 26, 29]);
  });
});

describe("who can do what", () => {
  it("nobody reads or changes a table from the web, signed in or not", async () => {
    for (const role of ["anon", "authenticated"]) for (const t of ["players", "copies", "batches", "swaps", "secrets", "labels", "rules", "reprints", "finds"]) {
      await db.exec(`set role ${role}`);
      await expect(db.query(`select * from game.${t}`)).rejects.toThrow(/permission denied/);
      await db.exec("reset role");
    }
  });
  it("without signing in only the sign-in lookup works", async () => {
    const fns = (await db.query("select proname, proargnames, has_function_privilege('anon', oid, 'execute') as anon, has_function_privilege('authenticated', oid, 'execute') as auth from pg_proc where pronamespace = 'public'::regnamespace")).rows;
    expect(fns.filter(f => f.anon).map(f => f.proname)).toEqual(["sign_in_id"]);
    expect(fns.filter(f => !f.auth).map(f => f.proname)).toEqual(["create_player"]);
    await expect(rpc("my_game", {}, randomUUID())).rejects.toThrow("sign in again");
  });
  it("names are unique, whatever the capitals, and have 1 to 14 letters", async () => {
    await expect(join(" ANA ")).rejects.toThrow("taken"); await expect(join("   ")).rejects.toThrow("1 to 14"); await expect(join("x".repeat(15))).rejects.toThrow("1 to 14");
    expect(await rpc("sign_in_id", { p_name: " aNa" })).toBe(ana); expect(await rpc("sign_in_id", { p_name: "Zoe" })).toBeNull();
    await expect(rpc("rename_me", { p_name: "ben" }, ana)).rejects.toThrow("taken");
    expect((await rpc("rename_me", { p_name: "Anna" }, ana)).state.name).toBe("Anna"); expect(await rpc("sign_in_id", { p_name: "anna" })).toBe(ana);
  });
});

describe("printing", () => {
  it("one batch gives 5 labels, and the ones to come stay secret", async () => {
    await waiting(ana, 1); let s = await state(ana); expect(s.batch).toBeNull(); expect(s.start).toBe(s.lastDay);
    for (let k = 1; k <= 5; k++) {
      const r = await print(ana); s = r.state;
      expect(s.batch!.out).toBe(k); expect(s.batch!.labels.length).toBe(5); expect(s.batch!.labels.slice(k)).toEqual(Array(5 - k).fill(null));
      expect(s.batch!.labels[k - 1]).toEqual({ id: r.got!.id, v: r.got!.v }); expect(s.batch!.isNew[k - 1]).toBe(r.got!.isNew); expect(sum(s)).toBe(k);
    }
    expect(s.batch!.labels.some(c => def(c!).r > 0)).toBe(true); expect(s.waiting).toBe(0);
    await expect(print(ana)).rejects.toThrow("midnight");
  });
  it("a repeat after a lost answer prints nothing more", async () => {
    const req = randomUUID(), a = await print(ana, req), b = await print(ana, req);
    expect(b).toEqual(a); expect((await print(ana)).state.batch!.out).toBe(2);
  });
  it("batch 70 has a legendary after 69 without one", async () => {
    for (let k = 0; k < 20; k++) {
      await db.query("update game.players set dry = 69, waiting = 1 where id = $1", [ana]);
      for (let j = 0; j < 5; j++) await print(ana);
      const s = await state(ana); expect(s.batch!.labels.some(c => def(c!).r === 4)).toBe(true); expect(s.dry).toBe(0);
    }
  });
});

/** put these labels on the printer */
const load = (p: string, cs: Copy[]) => db.query("with b as (insert into game.batches (player, kind, labels, misprints) values ($1, 'daily', $2, $3) returning id) update game.players set batch = b.id from b where players.id = $1", [p, cs.map(c => c.id), cs.map(c => c.v)]);

describe("special prints", () => {
  it("are about 1 in 100, by pure luck, and twins are only on labels with a code", async () => {
    const runs = 60000;
    for (const r of [0, 1, 2, 4]) {
      const n = PRINTS.map(() => 0);
      for (const x of (await db.query("select v, count(*)::int as n from (select game.roll_special($1) as v from generate_series(1, $2)) t group by v", [r, runs])).rows) n[x.v] = x.n;
      PRINTS.forEach((p, v) => { if (!v) return; const odds = p.codeOnly && r > 1 ? 0 : p.odds; if (!odds) expect(n[v]).toBe(0); else expect(Math.abs(n[v] / runs / odds - 1)).toBeLessThan(.5); });
    }
  }, 60000);
  it("go on the Specials page, newest last, until they were seen", async () => {
    await load(ana, [{ id: 2, v: 3 }, { id: 1, v: 0 }, { id: 26, v: 5 }]);
    let s = (await print(ana)).state; expect(s.finds).toEqual([{ id: 2, v: 3, day: s.lastDay }]); expect(s.freshFind).toBe(true);
    s = (await rpc("finds_seen", {}, ana)).state; expect(s.freshFind).toBe(false); expect(s.finds!.length).toBe(1);
    expect((await print(ana)).state.freshFind).toBe(false);
    s = (await print(ana)).state; expect(s.finds!.map(f => f.id)).toEqual([2, 26]); expect(s.freshFind).toBe(true);
    s = (await rpc("start_over", {}, ana)).state; expect([s.finds, s.freshFind]).toEqual([[], false]);
  });
  it("change pages in a swap, with the name of who gave them", async () => {
    await load(ana, [{ id: 2, v: 3 }]); await print(ana); await give(ana, 2, 1); await load(ben, [{ id: 2, v: 3 }, { id: 26, v: 5 }]); await print(ben); await print(ben); await give(ben, 26, 1);
    const swap = async (g: Copy) => {
      const code = (await rpc("offer_label", { p_label: 2, p_misprint: 3 }, ana)).state.offer!.code, o = (await rpc("read_offer", { p_code: code }, ben)).offer!;
      await rpc("say_yes", { p_swap: o.swap, p_label: g.id, p_misprint: g.v }, ben); return (await rpc("confirm_swap", { p_swap: o.swap, p_label: g.id, p_misprint: g.v }, ana)).state;
    };
    await rpc("finds_seen", {}, ana); await rpc("finds_seen", {}, ben);
    const a = await swap({ id: 26, v: 5 }), b = await state(ben);
    expect(a.finds).toEqual([{ id: 26, v: 5, day: a.lastDay, from: "Ben" }]); expect(a.freshFind).toBe(true); expect(a.have[2]).toEqual([1, 0, 0, 0, 0, 0, 0]);
    expect(b.finds).toEqual([{ id: 2, v: 3, day: b.lastDay }, { id: 2, v: 3, day: b.lastDay, from: "Ana" }]); expect(b.freshFind).toBe(true);
    // the same kind both ways: each still has one
    await give(ana, 2, 1, 3); await db.query("insert into game.finds (player, label, misprint, day) values ($1, 2, 3, now())", [ana]);
    const c = await swap({ id: 2, v: 3 }); expect(c.finds!.filter(f => f.id === 2)).toEqual([{ id: 2, v: 3, day: c.lastDay, from: "Ben" }]); expect((await state(ben)).finds!.length).toBe(2);
  });
  it("a special pack (dev options) has one for sure, and leaves the bad luck count alone", async () => {
    await expect(rpc("dev_special_pack", {}, ana)).rejects.toThrow("off"); await db.query("update game.players set dev = true, dry = 40 where id = $1", [ana]);
    const seen = new Set<number>();
    for (let k = 0; k < 60; k++) {
      await rpc("dev_special_pack", {}, ana);
      const [b] = (await db.query("select b.id, b.labels, b.misprints from game.batches b join game.players p on p.batch = b.id where p.id = $1", [ana])).rows;
      expect(b.misprints.some(isSpecial)).toBe(true); b.misprints.forEach((v: number, i: number) => { seen.add(v); if (v === 6) expect(def({ id: b.labels[i], v }).r).toBeLessThan(2); });
      await db.query("update game.batches set printed = 5 where id = $1", [b.id]);
    }
    expect([...seen].filter(v => v !== TWIN).sort()).toEqual([0, 3, 4, 5]); expect(await state(ana)).toMatchObject({ dry: 40, waiting: START_BATCHES });
  });
});

describe("twins", () => {
  it("the server knows the same special kinds", async () => {
    for (let v = 0; v < PRINTS.length; v++) expect((await db.query("select game.is_special($1) as x", [v])).rows[0].x).toBe(isSpecial(v));
  });
  it("go in the book as an ordinary label, not on the Specials page", async () => {
    await load(ana, [{ id: 8, v: TWIN }]); const { state: s, got } = await print(ana);
    expect(got).toEqual({ id: 8, v: TWIN, isNew: true }); expect([s.finds, s.freshFind, s.have[8]]).toEqual([[], false, [0, 0, 0, 0, 0, 0, 1]]);
  });
  it("from before leave the Specials page, and nothing else does", async () => {
    await give(ana, 8, 1, TWIN); await give(ana, 2, 1, 3);
    const find = (id: number, v: number) => db.query("insert into game.finds (player, label, misprint, day) values ($1, $2, $3, now())", [ana, id, v]);
    await find(8, TWIN); await db.query("update game.players set fresh_find = true where id = $1", [ana]);
    expect(await state(ana)).toMatchObject({ finds: [], freshFind: false, have: { 8: [0, 0, 0, 0, 0, 0, 1] } });
    await find(2, 3); expect((await state(ana)).finds!.map(f => f.id)).toEqual([2]);
  });
  it("can be reprinted, but not the last copy", async () => {
    await give(ana, 8, 2, TWIN); await give(ana, 1, 5);
    await expect(reprint(ana, [...of(8, 2, TWIN), ...of(1, 3)])).rejects.toThrow("spare");
    const { state: s } = await reprint(ana, [...of(8, 1, TWIN), ...of(1, 4)]); expect([s.have[8], s.have[1]]).toEqual([[0, 0, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 0, 0]]);
  });
  it("in a swap stay off the Specials page on both sides, also one with an old row there", async () => {
    await give(ana, 8, 1); await give(ana, 8, 1, TWIN); await give(ben, 2, 1); await give(ben, 2, 1, 3);
    await db.query("insert into game.finds (player, label, misprint, day) values ($1, 8, 6, now())", [ana]);
    const code = (await rpc("offer_label", { p_label: 8, p_misprint: TWIN }, ana)).state.offer!.code, o = (await rpc("read_offer", { p_code: code }, ben)).offer!;
    await rpc("say_yes", { p_swap: o.swap, p_label: 2, p_misprint: 0 }, ben); const a = (await rpc("confirm_swap", { p_swap: o.swap, p_label: 2, p_misprint: 0 }, ana)).state, b = await state(ben);
    expect([a.finds, a.freshFind, b.finds, b.freshFind]).toEqual([[], false, [], false]); expect([a.have[8][0], a.have[8][6], b.have[8][6]]).toEqual([1, 0, 1]);
  });
});

describe("days", () => {
  it("a new book starts with 3 batches, and the next day adds one", async () => {
    expect((await state(ana)).waiting).toBe(3); await db.query("update game.players set last_day = last_day - 1 where id = $1", [ana]); expect((await state(ana)).waiting).toBe(4);
  });
  it("a book with more than the limit keeps them, and gets no more", async () => {
    await waiting(ana, 7); await db.query("update game.players set last_day = last_day - 2 where id = $1", [ana]); expect((await state(ana)).waiting).toBe(7);
  });
  it("missed days wait, up to the limit, and each day counts once", async () => {
    await waiting(ana, 0); await db.query("update game.players set last_day = last_day - 1 where id = $1", [ana]);
    expect((await state(ana)).waiting).toBe(1); expect((await state(ana)).waiting).toBe(1);
    await db.query("update game.players set last_day = last_day - 40 where id = $1", [ana]); expect((await state(ana)).waiting).toBe(MAX_WAITING);
  });
  const see = async (p_tz: string) => (await rpc("my_game", { p_tz }, ana)).state;
  const zone = async () => (await db.query("select tz from game.players where id = $1", [ana])).rows[0].tz;
  /** as if this much time went by since the phone changed its zone */
  const later = (t: string) => db.query("update game.players set new_tz_at = new_tz_at - $2::interval where id = $1", [ana, t]);
  it("changing the time zone gives no batch early, however often", async () => {
    const s = await state(ana);
    for (let k = 0; k < 6; k++) for (const z of ["Pacific/Kiritimati", "Asia/Tokyo", "Etc/GMT+12", "Nowhere/Land"])
      expect(await see(z)).toMatchObject({ waiting: s.waiting, lastDay: s.lastDay, nextAt: s.nextAt });
    expect(await zone()).toBe("UTC");
  });
  it("the book moves along after 2 days in a new zone, and a look from the old one starts over", async () => {
    await see("Asia/Tokyo"); await later("47 hours"); await see("Asia/Tokyo"); expect(await zone()).toBe("UTC");
    await see("UTC"); await see("Asia/Tokyo"); await later("47 hours"); await see("Asia/Tokyo"); expect(await zone()).toBe("UTC");
    await later("1 hour"); await see("Asia/Tokyo"); expect(await zone()).toBe("Asia/Tokyo");
  });
  it("on a trip the daily batch still comes, and moving zones for good never gives two for a day", async () => {
    await waiting(ana, 0); await see("Asia/Tokyo"); await db.query("update game.players set last_day = last_day - 1 where id = $1", [ana]);
    expect((await see("Asia/Tokyo")).waiting).toBe(1);
    await later("2 days"); await see("Pacific/Kiritimati"); await later("2 days"); await see("Pacific/Kiritimati"); await see("Etc/GMT+12"); await later("2 days");
    // without the free batch for days in a row
    await see("Etc/GMT+12"); expect((await db.query("select waiting - free_waiting as n from game.players where id = $1", [ana])).rows[0].n).toBeLessThanOrEqual(2);
  });
  it("another name for the same time counts at once", async () => { await see("Etc/UTC"); expect(await zone()).toBe("Etc/UTC"); });
  it("the next batch comes at midnight in the book's zone, by the server's clock", async () => {
    const id = await join("Cleo", "America/Toronto"), r = await rpc("my_game", { p_tz: "America/Toronto" }, id) as Answer & { now: number }, left = r.state.nextAt! - r.now;
    expect(Math.abs(r.now - Date.now())).toBeLessThan(60000); expect(left).toBeGreaterThan(0); expect(left).toBeLessThanOrEqual(25 * 36e5);
    expect(new Date(r.state.nextAt!).toLocaleTimeString("en-US", { timeZone: "America/Toronto" })).toBe("12:00:00 AM");
  });
});

describe("three days in a row", () => {
  /** as if the player last opened the game this many days ago, and opens it now */
  const after = async (n: number) => { await db.query("update game.players set last_day = last_day - $2::int where id = $1", [ana, n]); return state(ana); };
  const set = (sql: string) => db.query(`update game.players set ${sql} where id = $1`, [ana]);
  const kind = async () => (await db.query("select b.kind, b.labels from game.batches b join game.players p on p.batch = b.id where p.id = $1", [ana])).rows[0];
  it("gives a free batch on every third day, and the same day counts once", async () => {
    expect(await state(ana)).toMatchObject({ streak: 1, owed: false }); const got: number[] = [];
    for (let d = 0; d < 8; d++) { await set("waiting = 0, free_waiting = 0"); await after(1); got.push((await state(ana)).waiting); }
    expect(got).toEqual([1, 2, 1, 1, 2, 1, 1, 2]); expect((await state(ana)).streak).toBe(3);
  });
  it("starts again after a missed day", async () => {
    await set("waiting = 0"); expect((await after(1)).streak).toBe(2); expect(await after(2)).toMatchObject({ streak: 1, waiting: 3 });
    await after(1); expect(await after(1)).toMatchObject({ streak: 3, waiting: MAX_WAITING });
  });
  it("waits for room when 5 batches are saved", async () => {
    await set("waiting = 5"); await after(1); expect(await after(1)).toMatchObject({ waiting: 5, owed: true, streak: 3 });
    expect(await after(1)).toMatchObject({ waiting: 5, owed: true, streak: 1 });
    expect((await print(ana)).state).toMatchObject({ waiting: 5, owed: false }); expect((await kind()).kind).toBe("daily");
    for (let k = 0; k < 4; k++) await print(ana);
    expect((await print(ana)).state.waiting).toBe(4); expect((await kind()).kind).toBe("free");
  });
  it("is never better than Rare, comes first and leaves the bad luck count alone", async () => {
    const n = [0, 0, 0, 0, 0], runs = 300;
    for (let k = 0; k < runs; k++) {
      await set("batch = null, waiting = 2, free_waiting = 1, dry = 69"); expect((await print(ana)).state).toMatchObject({ waiting: 1, dry: 69 });
      const b = await kind(); expect(b.kind).toBe("free"); const rs = b.labels.map((id: number) => def({ id, v: 0 }).r); expect(Math.max(...rs)).toBeGreaterThan(0); rs.forEach((r: number) => n[r]++);
    }
    expect(n.slice(FREE_BEST + 1)).toEqual([0, 0]); expect(Math.abs(n[1] / n[2] / (ODDS[1] / ODDS[2]) - 1)).toBeLessThan(.35);
    await set("batch = null"); expect((await print(ana)).state.dry).toBe(0); expect((await kind()).kind).toBe("daily");
  });
  it("starting over gives no free batch", async () => {
    await set("waiting = 1"); await after(1); const s = (await rpc("start_over", {}, ana)).state; expect(s).toMatchObject({ streak: 2, waiting: 2, days: {} });
  });
});

describe("the date on a label", () => {
  it("is the day of the first copy, for prints, reprints and swaps", async () => {
    await load(ana, [{ id: 8, v: 0 }, { id: 8, v: 0 }, { id: 8, v: TWIN }]); let s = (await print(ana)).state; const t = s.lastDay; expect(s.days).toEqual({ 8: t });
    await db.query("update game.copies set got_on = got_on - 3"); await print(ana); s = (await print(ana)).state; expect(s.days).toEqual({ 8: t - 3 });
    await give(ben, 23, 2); const code = (await rpc("offer_label", { p_label: 8, p_misprint: 0 }, ana)).state.offer!.code, o = (await rpc("read_offer", { p_code: code }, ben)).offer!;
    await rpc("say_yes", { p_swap: o.swap, p_label: 23, p_misprint: 0 }, ben); s = (await rpc("confirm_swap", { p_swap: o.swap, p_label: 23, p_misprint: 0 }, ana)).state;
    expect(s.days).toEqual({ 8: t - 3, 23: t }); expect((await state(ben)).days![8]).toBe(t);
    await give(ana, 1, 6); const got = (await reprint(ana, of(1, 5), 17)).got!; expect((await state(ana)).days![got.id]).toBe(t);
  });
});

describe("reprint", () => {
  it("5 mixed spares become one random label a colour higher", async () => {
    await give(ana, 1, 4); await give(ana, 51, 3);
    const req = randomUUID(), tray = [...of(1, 3), ...of(51, 2)], r = await reprint(ana, tray, null, req);
    expect(def(r.got!).r).toBe(1); expect(sum(r.state)).toBe(3);
    expect(await reprint(ana, tray, null, req)).toEqual(r);
  });
  it("5 of the same label let you choose from its set, except for a legendary", async () => {
    await give(ana, 1, 6);
    for (const pick of [null, 21, 65]) await expect(reprint(ana, of(1, 5), pick)).rejects.toThrow("same collection");
    expect((await reprint(ana, of(1, 5), 17)).got!.id).toBe(17);
    await give(ana, 26, 6); expect(def((await reprint(ana, of(26, 5), 26)).got!).r).toBe(4);
  });
  it("never takes the last copy, a special one, mixed colours, legendaries, too few or made-up labels, and then changes nothing", async () => {
    await give(ana, 1, 5); await give(ana, 2, 9, 3); await give(ana, 13, 5); await give(ana, 29, 9); const before = (await state(ana)).have;
    for (const t of [of(1, 5), of(2, 5, 3), [...of(1, 4), ...of(13)], of(29, 5), of(1, 4), of(1, 6), [...of(1, 4), ...of(99)], [], of(1, 5, 3)]) await expect(reprint(ana, t, 13)).rejects.toThrow();
    expect((await state(ana)).have).toEqual(before);
  });
});

describe("a swap", () => {
  const TURTLE = { id: 28, v: 0 }, BANANA = { id: 23, v: 2 };
  beforeEach(async () => { await give(ana, 28, 2); await give(ben, 23, 1); await give(ben, 23, 1, 2); });
  const offer = async () => (await rpc("offer_label", { p_label: 28, p_misprint: 0 }, ana)).state.offer!.code;
  const agree = async (code?: string) => { const o = (await rpc("read_offer", { p_code: code ?? await offer() }, ben)).offer!; await rpc("say_yes", { p_swap: o.swap, p_label: 23, p_misprint: 2 }, ben); return o; };
  const confirm = (swap: number, c = BANANA) => rpc("confirm_swap", { p_swap: swap, p_label: c.id, p_misprint: c.v }, ana);

  it("changes both books at once, and the other phone hears about it", async () => {
    const o = await agree(); expect(o).toMatchObject({ name: "Ana", get: TURTLE });
    expect((await state(ben)).pending).toMatchObject({ name: "Ana", give: BANANA, get: TURTLE });
    const a = await state(ana); expect(a.asked).toMatchObject({ name: "Ben", give: TURTLE, get: BANANA }); expect(sum(a)).toBe(2);
    const done = await confirm(o.swap); expect(done.got).toEqual({ ...BANANA, isNew: true });
    expect(done.state.have).toEqual({ 23: [0, 0, 1, 0, 0, 0, 0], 28: [1, 0, 0, 0, 0, 0, 0] }); expect(done.state.swaps).toBe(1); expect(done.state.asked).toBeNull();
    const b = await state(ben); expect(b.have).toEqual({ 23: [1, 0, 0, 0, 0, 0, 0], 28: [1, 0, 0, 0, 0, 0, 0] }); expect(b.news).toMatchObject({ name: "Ana", get: TURTLE, isNew: true }); expect(b.pending).toBeNull();
    expect((await rpc("swap_seen", { p_swap: o.swap }, ben)).state.news).toBeNull();
    // a repeat after a lost answer swaps nothing more
    expect(sum((await confirm(o.swap)).state)).toBe(2); expect(sum(await state(ben))).toBe(2);
  });
  it("needs a real spare on both sides", async () => {
    await expect(rpc("offer_label", { p_label: 21, p_misprint: 0 }, ana)).rejects.toThrow("spare");
    const o = (await rpc("read_offer", { p_code: await offer() }, ben)).offer!;
    await expect(rpc("say_yes", { p_swap: o.swap, p_label: 21, p_misprint: 0 }, ben)).rejects.toThrow("spare");
  });
  it("only the one who offered can confirm, and only the deal they saw", async () => {
    const o = await agree();
    await expect(rpc("confirm_swap", { p_swap: o.swap, p_label: 23, p_misprint: 2 }, ben)).rejects.toThrow("changed");
    await expect(confirm(o.swap, { id: 23, v: 0 })).rejects.toThrow("changed");
    const cat = await join("Cat"); await expect(rpc("confirm_swap", { p_swap: o.swap, p_label: 23, p_misprint: 2 }, cat)).rejects.toThrow("changed");
  });
  it("a promised label can't be used for anything else", async () => {
    await agree(); await give(ben, 24, 6);
    await expect(reprint(ben, [...of(24, 4), ...of(23)])).rejects.toThrow("spare");
    await expect(rpc("offer_label", { p_label: 24, p_misprint: 0 }, ben)).rejects.toThrow("open swap");
    await expect(rpc("start_over", {}, ana)).rejects.toThrow("open swap");
  });
  it("either one can walk away, and nobody loses a label", async () => {
    const code = await offer(); let o = await agree(code);
    expect((await rpc("cancel_swap", { p_swap: o.swap }, ben)).state.pending).toBeNull();
    expect((await state(ana)).offer!.code).toBe(code); await expect(confirm(o.swap)).rejects.toThrow("changed");
    o = await agree(code); expect((await rpc("cancel_swap", { p_swap: o.swap }, ana)).state).toMatchObject({ asked: null, offer: null });
    const b = await state(ben); expect(b.pending).toBeNull(); expect(sum(b)).toBe(2);
  });
  it("a code works for one person, not for its owner, and not after it is taken back", async () => {
    const code = await offer(), cat = await join("Cat");
    await expect(rpc("read_offer", { p_code: code }, ana)).rejects.toThrow("your own");
    await agree(code.toLowerCase()); await expect(rpc("read_offer", { p_code: code }, cat)).rejects.toThrow("already said yes");
    const [{ id }] = (await db.query("select id from game.swaps")).rows; await rpc("cancel_swap", { p_swap: id }, ben);
    await rpc("take_offer_back", {}, ana); await expect(rpc("read_offer", { p_code: code }, cat)).rejects.toThrow("isn't open");
  });
  it("an offer goes away when its label is reprinted", async () => {
    await give(ana, 1, 7); await give(ana, 2, 2); await rpc("offer_label", { p_label: 2, p_misprint: 0 }, ana);
    expect((await reprint(ana, [...of(1, 4), ...of(2)])).state.offer).toBeNull();
  });
});

describe("the rest", () => {
  it("a finished set is kept only when it is really finished", async () => {
    expect((await rpc("set_finished", { p_set: 2 }, ana)).state.done).toEqual({});
    for (const l of LABELS.filter(l => setOf(l.id) === 2)) await give(ana, l.id, 1);
    expect((await rpc("set_finished", { p_set: 2 }, ana)).state.done).toEqual({ 2: 20 });
  });
  it("starting over empties the book and gives no new batch", async () => {
    await waiting(ana, 1);
    for (let k = 0; k < 5; k++) await print(ana);
    const s = (await rpc("start_over", {}, ana)).state; expect(s).toMatchObject({ have: {}, waiting: 0, batch: null, name: "Ana" });
  });
  it("dev options need the right code, and close after 10 wrong ones", async () => {
    await expect(rpc("dev_pack", { p_show: true }, ana)).rejects.toThrow("off");
    expect((await rpc("dev_on", { p_code: "x" }, ana)).ok).toBe(false);
    await db.query("insert into game.secrets values ('dev_code', encode(sha256('whale'), 'hex'))");
    expect(await rpc("dev_on", { p_code: " Whale" }, ana)).toMatchObject({ ok: true, state: { dev: true } });
    const before = await state(ana); await rpc("dev_pack", { p_show: true }, ana);
    let s = before; for (let k = 0; k < 5; k++) { if (k) await expect(rpc("dev_pack", { p_show: false }, ana)).rejects.toThrow("Finish"); s = (await print(ana)).state; }
    expect(s.batch!.labels.map(c => def(c!).r === 4)).toEqual([false, false, false, false, true]); expect(s.batch!.labels[4]!.v).toBe(0);
    expect([s.waiting, s.dry]).toEqual([before.waiting, before.dry]);
    expect((await rpc("dev_off", {}, ana)).state.dev).toBe(false);
    for (let k = 0; k < 10; k++) await rpc("dev_on", { p_code: "no" }, ben);
    await expect(rpc("dev_on", { p_code: "whale" }, ben)).rejects.toThrow("Too many");
  });
});
