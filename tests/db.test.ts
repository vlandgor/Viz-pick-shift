// The rules on the server, on a real Postgres in memory (tools/backend/db.mjs).
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
// @ts-expect-error plain JavaScript
import { openDb } from "../tools/backend/db.mjs";
import { BATCH_SIZE, LABELS, LEGENDARY_AFTER, MAX_WAITING, MISPRINTS, MISPRINT_ODDS, ODDS, REPRINT_CHOOSE_MAX, REPRINT_COST } from "../src/config/data";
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
  db.query("insert into game.copies values ($1, $2, $3, $4) on conflict (player, label, misprint) do update set n = game.copies.n + excluded.n", [p, id, v, n]);
const state = async (p: string) => (await rpc("my_game", {}, p)).state;
const print = (p: string, req = randomUUID()) => rpc("print_label", { p_req: req }, p);
const reprint = (p: string, tray: Copy[], pick: number | null = null, req = randomUUID()) => rpc("reprint", { p_req: req, p_tray: JSON.stringify(tray), p_pick: pick }, p);
const of = (id: number, n = 1, v = 0): Copy[] => Array.from({ length: n }, () => ({ id, v }));
const sum = (s: GameState) => Object.values(s.have).flat().reduce((a, b) => a + b, 0);
const waiting = (p: string, n: number) => db.query("update game.players set waiting = $2 where id = $1", [p, n]);

describe("the server and data.ts", () => {
  it("have the same rules", async () => {
    const [r] = (await db.query("select * from game.rules")).rows;
    expect({ ...r, odds: r.odds.map(Number), misprint_odds: +r.misprint_odds }).toEqual({
      one: true, batch_size: BATCH_SIZE, odds: ODDS, legendary_after: LEGENDARY_AFTER, max_waiting: MAX_WAITING, misprints: MISPRINTS.length - 1,
      misprint_odds: MISPRINT_ODDS, reprint_cost: REPRINT_COST, reprint_choose_max: REPRINT_CHOOSE_MAX });
  });
  it("have the same labels", async () => {
    expect((await db.query("select * from game.labels order by id")).rows)
      .toEqual(LABELS.map(l => ({ id: l.id, set_no: setOf(l.id), rarity: l.r })).sort((a, b) => a.id - b.id));
  });
});

describe("who can do what", () => {
  it("nobody reads or changes a table from the web, signed in or not", async () => {
    for (const role of ["anon", "authenticated"]) for (const t of ["players", "copies", "batches", "swaps", "secrets", "labels", "rules", "reprints"]) {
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
    let s = await state(ana); expect(s.waiting).toBe(1); expect(s.batch).toBeNull(); expect(s.start).toBe(s.lastDay);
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

describe("days", () => {
  it("missed days wait, up to the limit, and each day counts once", async () => {
    await waiting(ana, 0); await db.query("update game.players set last_day = last_day - 1 where id = $1", [ana]);
    expect((await state(ana)).waiting).toBe(1); expect((await state(ana)).waiting).toBe(1);
    await db.query("update game.players set last_day = last_day - 40 where id = $1", [ana]); expect((await state(ana)).waiting).toBe(MAX_WAITING);
  });
  it("changing the time zone back and forth gives one batch a day early at most", async () => {
    await waiting(ana, 0); let n = 0;
    for (let k = 0; k < 6; k++) for (const p_tz of ["Pacific/Kiritimati", "Etc/GMT+12"]) n = (await rpc("my_game", { p_tz }, ana)).state.waiting;
    expect(n).toBeLessThanOrEqual(1);
    expect((await rpc("my_game", { p_tz: "Nowhere/Land" }, ana)).state.waiting).toBe(n);
  });
});

describe("reprint", () => {
  it("7 mixed spares become one random label a colour higher", async () => {
    await give(ana, 1, 5); await give(ana, 51, 4);
    const req = randomUUID(), tray = [...of(1, 4), ...of(51, 3)], r = await reprint(ana, tray, null, req);
    expect(def(r.got!).r).toBe(1); expect(sum(r.state)).toBe(3);
    expect(await reprint(ana, tray, null, req)).toEqual(r);
  });
  it("7 of the same label let you choose from its set, except for a legendary", async () => {
    await give(ana, 1, 8);
    for (const pick of [null, 21, 65]) await expect(reprint(ana, of(1, 7), pick)).rejects.toThrow("same collection");
    expect((await reprint(ana, of(1, 7), 17)).got!.id).toBe(17);
    await give(ana, 26, 8); expect(def((await reprint(ana, of(26, 7), 26)).got!).r).toBe(4);
  });
  it("never takes the last copy, mixed colours, legendaries, too few or made-up labels, and then changes nothing", async () => {
    await give(ana, 1, 7); await give(ana, 13, 7); await give(ana, 29, 9); const before = (await state(ana)).have;
    for (const t of [of(1, 7), [...of(1, 6), ...of(13)], of(29, 7), of(1, 6), of(1, 8), [...of(1, 6), ...of(99)], [], of(1, 7, 3)]) await expect(reprint(ana, t, 13)).rejects.toThrow();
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
    expect(done.state.have).toEqual({ 23: [0, 0, 1, 0, 0], 28: [1, 0, 0, 0, 0] }); expect(done.state.swaps).toBe(1); expect(done.state.asked).toBeNull();
    const b = await state(ben); expect(b.have).toEqual({ 23: [1, 0, 0, 0, 0], 28: [1, 0, 0, 0, 0] }); expect(b.news).toMatchObject({ name: "Ana", get: TURTLE, isNew: true }); expect(b.pending).toBeNull();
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
    await agree(); await give(ben, 24, 6); await give(ben, 24, 1, 1);
    await expect(reprint(ben, [...of(24, 6), ...of(23)])).rejects.toThrow("spare");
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
    expect((await reprint(ana, [...of(1, 6), ...of(2)])).state.offer).toBeNull();
  });
});

describe("the rest", () => {
  it("a finished set is kept only when it is really finished", async () => {
    expect((await rpc("set_finished", { p_set: 2 }, ana)).state.done).toEqual({});
    for (const l of LABELS.filter(l => setOf(l.id) === 2)) await give(ana, l.id, 1);
    expect((await rpc("set_finished", { p_set: 2 }, ana)).state.done).toEqual({ 2: 20 });
  });
  it("starting over empties the book and gives no new batch", async () => {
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
