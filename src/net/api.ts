// ---------------------------------------------------------------------------
// Talking to the server (Supabase): signing in, and the functions in supabase/migrations. Nothing
// here draws. Every call that changes something answers with the whole new state.
// ---------------------------------------------------------------------------
import { createClient } from "@supabase/supabase-js";
import type { Copy, GameState } from "../core/types";
import { storageKey } from "../platform/channel";

// the key is made to be public: it only allows what the migrations grant
const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY, {
  auth: { storageKey: storageKey("auth"), detectSessionInUrl: false },
});

/** something to tell the player. offline = the server wasn't reached */
export class ApiError extends Error { constructor(msg: string, readonly offline = false) { super(msg); } }
const OFFLINE = "No connection. Check your internet and try again.";
const ODD = "Something went wrong. Try again in a moment.";

export interface Answer {
  state: GameState;
  /** the label that just came out, or that you got */
  got?: Copy & { isNew?: boolean };
  offer?: { swap: number; name: string; get: Copy };
  ok?: boolean;
  /** the server's clock, in ms since 1970. only from my_game */
  now?: number;
}
/** the packs of the dev options */
export type Pack = "regular" | "show" | "special";
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return "UTC"; } };

/** one call at a time, in order, so an old answer never lands on top of a newer one */
let line: Promise<unknown> = Promise.resolve();
function inLine<T>(f: () => Promise<T>): Promise<T> { const p = line.then(f, f); line = p.catch(() => {}); return p; }

const TIMEOUT = 12000;
// iPhones before iOS 16 and 15.4 don't have AbortSignal.timeout and crypto.randomUUID
function after(ms: number): AbortSignal { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; }
function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
}
async function rpc<T>(fn: string, args: object): Promise<T> {
  const { data, error, status } = await db.rpc(fn, args).abortSignal(after(TIMEOUT));
  if (!error) return data as T;
  if (error.code === "PT401" || status === 401) { await signOut(); throw new ApiError("Please sign in again."); }
  // P0001 = one of the server's own messages, written for the player
  throw error.code === "P0001" ? new ApiError(error.message) : new ApiError(status ? ODD : OFFLINE, !status);
}
const call = (fn: string, args: object = {}) => inLine(() => rpc<Answer>(fn, args));

/** for the calls that hand out a label. if the answer got lost, the same tap again sends the same
 *  number, and the server gives the same label instead of a second one */
const open = new Map<string, string>();
async function once(fn: string, args: object = {}): Promise<Answer> {
  const key = fn + JSON.stringify(args), p_req = open.get(key) ?? newId();
  open.set(key, p_req);
  const send = () => call(fn, { ...args, p_req });
  try {
    const res = await send().catch(e => { if (e instanceof ApiError && e.offline && navigator.onLine) return send(); throw e; });
    open.delete(key); return res;
  } catch (e) { if (!(e as ApiError).offline) open.delete(key); throw e; }
}

export const api = {
  game: () => call("my_game", { p_tz: zone() }),
  rename: (name: string) => call("rename_me", { p_name: name }),
  print: () => once("print_label"),
  reprint: (tray: Copy[], pick?: number) => once("reprint", { p_tray: tray.map(c => ({ id: c.id, v: c.v })), p_pick: pick ?? null }),
  offer: (c: Copy) => call("offer_label", { p_label: c.id, p_misprint: c.v }),
  unoffer: () => call("take_offer_back"),
  readOffer: (code: string) => call("read_offer", { p_code: code }),
  sayYes: (swap: number, c: Copy) => call("say_yes", { p_swap: swap, p_label: c.id, p_misprint: c.v }),
  confirm: (swap: number, get: Copy) => call("confirm_swap", { p_swap: swap, p_label: get.id, p_misprint: get.v }),
  cancel: (swap: number) => call("cancel_swap", { p_swap: swap }),
  seen: (swap: number) => call("swap_seen", { p_swap: swap }),
  /** Specials was opened, so nothing in it is new any more */
  findsSeen: () => call("finds_seen"),
  finished: (set: number) => call("set_finished", { p_set: set }),
  startOver: () => call("start_over"),
  devOn: (code: string) => call("dev_on", { p_code: code }),
  devOff: () => call("dev_off"),
  devPack: (pack: Pack) => pack === "special" ? call("dev_special_pack") : call("dev_pack", { p_show: pack === "show" }),
};

// ---- the account: a name and a password. the server knows it by a made-up email ----

/** is someone signed in on this phone? works without internet */
export const signedIn = async () => {
  try { return !!localStorage.getItem(storageKey("auth")); } catch (e) { return !!(await db.auth.getSession()).data.session; }
};
/** runs when the account is signed out, here or because its sign-in ran out */
export function onSignedOut(f: () => void) { db.auth.onAuthStateChange(e => { if (e === "SIGNED_OUT") setTimeout(f, 0); }); }

export async function signIn(name: string, password: string) {
  const id = await rpc<string | null>("sign_in_id", { p_name: name });
  const wrong = new ApiError("That name and password don't match.");
  if (!id) throw wrong;
  const { error } = await db.auth.signInWithPassword({ email: `${id}@players.invalid`, password });
  if (error) throw error.status === 400 ? wrong : error.status === 429 ? new ApiError("Too many tries. Wait a minute.") : new ApiError(error.status ? ODD : OFFLINE, !error.status);
}
export async function join(name: string, password: string) {
  const { error, response } = await db.functions.invoke("join", { body: { name, password, tz: zone() } });
  if (error) {
    const msg = await response?.json().then((b: { error?: string }) => b.error).catch(() => undefined);
    throw new ApiError(msg ?? (response ? ODD : OFFLINE), !response);
  }
  await signIn(name, password);
}
/** the first label of a new player: an account with a made-up name and password. ~ and 12 letters tells the server
 *  that it is one (create_player). claim() gives it the real ones */
export async function joinAsGuest() {
  if (await signedIn()) return;                // the account is there, only the label didn't come
  await join(`~${newId().replace(/-/g, "").slice(-12)}`, newId());
}
export async function claim(name: string, password: string): Promise<Answer> {
  // the same password: it was saved already, and then the name was taken
  await newPassword(password, true);
  return api.rename(name);
}
export const signOut = async () => { await db.auth.signOut({ scope: "local" }); };
export async function newPassword(password: string, again = false) {
  const { error } = await db.auth.updateUser({ password });
  if (error && !(again && error.code === "same_password")) throw new ApiError(error.code === "same_password" ? "That's your password already." : error.code === "weak_password" ? "That password is too easy. Try another one."
    : error.status ? ODD : OFFLINE, !error.status);
}
