// In a file of its own, because it prints thousands of batches: Vitest runs it next to the others.
import { expect, it } from "vitest";
// @ts-expect-error plain JavaScript
import { openDb } from "../tools/backend/db.mjs";
import { LABELS, PRINTS } from "../src/config/data";
import { def } from "../src/game/game";

it("odds and special prints come out about right, from every set, in any place", async () => {
  const { db, join } = await openDb(), ana = await join("Ana");
  const N = 4000;
  await db.query("update game.players set dry = -100000 where id = $1", [ana]);
  await db.exec(`do $$ begin for k in 1..${N} loop perform game.new_batch('${ana}', 'daily'); end loop; end $$`);
  const rows: { labels: number[]; misprints: number[] }[] = (await db.query("select labels, misprints from game.batches")).rows, ids = rows.flatMap(b => b.labels as number[]);
  const share = (r: number) => ids.filter(id => def({ id, v: 0 }).r === r).length / ids.length;
  const all = 1 - .6 ** 5;                          // batches of only commons are rolled again
  expect(share(0)).toBeCloseTo((.6 - .6 ** 5) / all, 1); [.25, .12, .025].forEach((p, k) => expect(Math.abs(share(k + 1) - p / all)).toBeLessThan(.015));
  expect(share(4)).toBeGreaterThan(.002); expect(share(4)).toBeLessThan(.009);
  expect(rows.every(b => b.labels.some((id: number) => def({ id, v: 0 }).r > 0))).toBe(true);
  expect(new Set(ids).size).toBe(LABELS.length);
  const bad = rows.flatMap(b => b.misprints as number[]).filter(v => v > 0);
  // a little under the sum of all kinds: twins are only on commons and uncommons
  expect(Math.abs(bad.length / ids.length - PRINTS.reduce((a, p) => a + p.odds, 0))).toBeLessThan(.003);
}, 60000);
