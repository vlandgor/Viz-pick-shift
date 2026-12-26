// The database of Viz Pick Web in memory, for the tests and for playing locally: a real Postgres
// (PGlite) with the migrations from supabase/migrations, and the few parts of Supabase they need.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";

const DIR = new URL("../../supabase/migrations/", import.meta.url);

export async function openDb() {
  const db = await PGlite.create();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated, service_role;
    create schema auth; grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const f of readdirSync(DIR).filter(f => f.endsWith(".sql")).sort()) await db.exec(readFileSync(new URL(f, DIR), "utf8"));

  /** call a function the way the web API does: with the rights of a role, as one player */
  const rpc = (fn, args = {}, uid = null, role = uid ? "authenticated" : "anon") => db.transaction(async tx => {
    if (!/^[a-z_]+$/.test(fn) || !["anon", "authenticated", "service_role"].includes(role)) throw new Error("bad call");
    const keys = Object.keys(args); if (!keys.every(k => /^[a-z_]+$/.test(k))) throw new Error("bad call");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
    await tx.exec(`set local role ${role}`);
    const res = await tx.query(`select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as x`,
      keys.map(k => args[k]));
    return res.rows[0].x;
  });
  /** what the "join" function does: the account, then the player */
  const join = async (name, tz = "UTC") => {
    const id = randomUUID();
    await db.query("insert into auth.users values ($1)", [id]);
    try { await rpc("create_player", { p_id: id, p_name: name, p_tz: tz }, null, "service_role"); }
    catch (e) { await db.query("delete from auth.users where id = $1", [id]); throw e; }
    return id;
  };
  return { db, rpc, join };
}
