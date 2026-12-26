// `npm run backend`: Viz Pick Web's server on this computer, for `npm run dev`. The database is a
// real one with the real rules (db.mjs); sign-in and the web API are only as much as the game
// needs. Everything is gone when it stops. The dev options code is "dev".
import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { openDb } from "./db.mjs";

const { db, rpc, join } = await openDb();
await db.query("insert into game.secrets values ('dev_code', $1)", [createHash("sha256").update("dev").digest("hex")]);

const passwords = new Map(), tokens = new Map();   // id -> password, refresh token -> id
const b64 = x => Buffer.from(JSON.stringify(x)).toString("base64url");
const user = id => ({ id, aud: "authenticated", role: "authenticated", email: `${id}@players.invalid`, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
function session(id) {
  const now = Math.floor(Date.now() / 1000), refresh_token = randomUUID(); tokens.set(refresh_token, id);
  return { access_token: `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: id, exp: now + 3600, role: "authenticated" })}.${b64("local")}`, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token, user: user(id) };
}
const caller = req => { try { return JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url")).sub ?? null; } catch { return null; } };

async function answer(req, url, body) {
  const uid = caller(req), path = url.pathname;
  if (path === "/functions/v1/join") {
    if (String(body.password ?? "").length < 6) return [400, { error: "The password needs 6 letters or more." }];
    try { passwords.set(await join(body.name, body.tz), body.password); return [200, { ok: true }]; }
    catch (e) { return [409, { error: e.message }]; }
  }
  if (path === "/auth/v1/token") {
    const id = url.searchParams.get("grant_type") === "refresh_token" ? tokens.get(body.refresh_token)
      : passwords.get(body.email.split("@")[0]) === body.password ? body.email.split("@")[0] : null;
    return id ? [200, session(id)] : [400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }];
  }
  if (path === "/auth/v1/logout") return [204, null];
  if (path === "/auth/v1/user" && uid) { if (body.password) passwords.set(uid, body.password); return [200, user(uid)]; }
  const fn = path.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
  if (!fn) return [404, { message: "not here" }];
  try {
    return [200, await rpc(fn, Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v && typeof v === "object" ? JSON.stringify(v) : v])), uid)];
  } catch (e) { return [e.code === "PT401" ? 401 : 400, { code: e.code, message: e.message }]; }
}
const port = +(process.env.PORT ?? 54321);
createServer(async (req, res) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] ?? "*", "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS" };
  if (req.method === "OPTIONS") { res.writeHead(200, cors).end(); return; }
  let text = ""; for await (const part of req) text += part;
  const [status, out] = await answer(req, new URL(req.url, "http://localhost"), text ? JSON.parse(text) : {}).catch(e => [500, { message: String(e) }]);
  res.writeHead(status, { ...cors, "Content-Type": "application/json" }).end(out === null ? undefined : JSON.stringify(out));
}).listen(port, () => console.log(`Viz Pick backend on http://localhost:${port}`));
