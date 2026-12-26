// Makes a new player: an account with a made-up email (players only have a name), then its book.
// It is open to everyone, since there is no account yet; create_player limits how many an hour.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return answer({ error: "POST only" }, 405);
  let name = "", password = "", tz = "";
  try {
    const b = await req.json();
    name = String(b.name ?? "").trim(); password = String(b.password ?? ""); tz = String(b.tz ?? "");
  } catch { return answer({ error: "Bad request" }, 400); }
  if (!name || name.length > 14) return answer({ error: "A name is 1 to 14 letters." }, 400);
  if (password.length < 6 || password.length > 72) return answer({ error: "The password needs 6 letters or more." }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const taken = await admin.rpc("sign_in_id", { p_name: name });
  if (taken.error) { console.error(taken.error); return answer({ error: "That didn't work. Try again." }, 500); }
  if (taken.data) return answer({ error: "That name is taken. Try another one." }, 409);

  const id = crypto.randomUUID();
  const made = await admin.auth.admin.createUser({ id, email: `${id}@players.invalid`, password, email_confirm: true });
  if (made.error) { console.error(made.error); return answer({ error: made.error.code === "weak_password" ? "That password is too easy. Try another one." : "That didn't work. Try again." }, 400); }
  const player = await admin.rpc("create_player", { p_id: id, p_name: name, p_tz: tz });
  if (player.error) {
    await admin.auth.admin.deleteUser(id);
    // P0001 = one of our own messages, meant for the player
    return player.error.code === "P0001" ? answer({ error: player.error.message }, 409) : (console.error(player.error), answer({ error: "That didn't work. Try again." }, 500));
  }
  return answer({ ok: true });
});
