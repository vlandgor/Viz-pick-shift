// ---------------------------------------------------------------------------
// Swapping two spares between two phones, with no server: the phones only read each other's
// codes. Ana offers, Ben answers:
//   1. Ana's phone shows OFFER. Ben scans it, sees the deal and says yes.
//   2. Ben's phone shows YES. Ana scans it and confirms. Her labels change now.
//   3. Ana's phone shows DONE. Ben scans it, and his labels change.
// Nobody loses a label if the other walks away before confirming. There is nothing to stop
// someone editing their own save; that is fine for a game between coworkers.
// ---------------------------------------------------------------------------
import { PRINTS } from "../config/data";
import type { Copy, Deal } from "../core/types";
import { S, addCopy, canGive, hooks, labelOf, rand20, removeCopy } from "./game";

export const OFFER = 0, YES = 1, DONE = 2;
export interface Code extends Copy { t: number; nonce: number; pid: number }

// a code is 60 bits: type 2, offer number 20, label 8, print 3, player 20, checksum 7.
// that is 12 letters, short enough to type in when a camera won't work
const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", PREFIX = "VIZPICK1";
const check = (x: bigint) => { let h = 17n; for (; x > 0n; x >>= 5n) h = (h * 31n + (x & 31n)) % 127n; return h; };

export function encode(c: Code): string {
  let x = BigInt(c.t);
  x = x << 20n | BigInt(c.nonce); x = x << 8n | BigInt(c.id); x = x << 3n | BigInt(c.v); x = x << 20n | BigInt(c.pid);
  x = x << 7n | check(x);
  let s = "";
  for (let k = 0; k < 12; k++) { s = ABC[Number(x & 31n)] + s; x >>= 5n; }
  return s;
}
export function decode(text: string): Code | null {
  const s = text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 12) return null;
  let x = 0n;
  for (const ch of s) { const k = ABC.indexOf(ch); if (k < 0) return null; x = x << 5n | BigInt(k); }
  const sum = x & 127n; x >>= 7n;
  if (check(x) !== sum) return null;
  const take = (bits: bigint) => { const v = Number(x & ((1n << bits) - 1n)); x >>= bits; return v; };
  const pid = take(20n), v = take(3n), id = take(8n), nonce = take(20n), t = take(2n);
  return t > DONE || !labelOf(id) || v >= PRINTS.length ? null : { t, nonce, id, v, pid };
}
/** what the QR holds: the code plus the player's name */
export const qrText = (code: string) => `${PREFIX}:${code}:${encodeURIComponent(S.name)}`;
/** the code in groups of four, to read out or type */
export const spell = (code: string) => code.match(/.{4}/g)!.join("-");

export const offerCode = () => encode({ t: OFFER, nonce: S.offer!.nonce, id: S.offer!.id, v: S.offer!.v, pid: S.pid });
export const yesCode = (d: Deal) => encode({ t: YES, nonce: d.nonce, ...d.give, pid: S.pid });
export const doneCode = (d: Deal) => encode({ t: DONE, nonce: d.nonce, ...d.give, pid: S.pid });

export function setOffer(c: Copy | null) {
  if (c && (!canGive(c) || S.pending)) return;
  S.offer = c && { id: c.id, v: c.v, nonce: rand20() };
  hooks.changed();
}

/** a typed code has no name in it */
const NO_NAME = "Your coworker";

export type Read =
  | { k: "error"; msg: string }
  /** someone's offer. the deal still needs your label if you haven't picked one */
  | { k: "offer"; from: Omit<Deal, "give"> }
  /** they said yes to your offer: confirm to swap */
  | { k: "yes"; deal: Deal }
  /** they still wait for the last code of a swap you already confirmed: it is shown again */
  | { k: "again" }
  /** they confirmed: the swap is done on this phone too */
  | { k: "done"; deal: Deal };

/** read a scanned QR or a typed code, and work out which step of a swap it is */
export function read(text: string): Read {
  const err = (msg: string): Read => ({ k: "error", msg });
  const p = text.trim().split(":"), qr = p[0] === PREFIX;
  const c = decode(qr ? p[1] ?? "" : text);
  if (!c) return err("That isn't a swap code from this game.");
  if (c.pid === S.pid) return err("That's your own code. Scan the one on their phone.");
  let name = "";
  if (qr) try { name = decodeURIComponent(p[2] ?? "").trim().slice(0, 14); } catch (e) { /* keep it empty */ }
  name ||= NO_NAME;
  const get = { id: c.id, v: c.v }, base = { nonce: c.nonce, pid: c.pid, name };

  if (c.t === DONE) {
    const d = S.pending;
    if (d && d.nonce === c.nonce && d.pid === c.pid && d.get.id === c.id && d.get.v === c.v) {
      S.pending = null; apply(d);
      return { k: "done", deal: d };
    }
    return err(S.used.includes(c.nonce) ? "This swap is already done." : "This code is from another swap.");
  }
  if (c.t === YES && S.last && S.last.nonce === c.nonce && S.last.pid === c.pid) {
    S.closing = S.last; hooks.changed();
    return { k: "again" };
  }
  if (S.used.includes(c.nonce)) return err("This swap is already done.");
  if (c.t === YES) {
    const o = S.offer;
    if (!o || o.nonce !== c.nonce) return err("They said yes to an older offer. Let them scan your code again.");
    return { k: "yes", deal: { ...base, give: { id: o.id, v: o.v }, get } };
  }
  if (S.pending) return err(S.pending.nonce === c.nonce ? "They need to scan your code first." : "Finish or cancel your open swap first.");
  return { k: "offer", from: { ...base, get } };
}

function apply(d: Deal) {
  removeCopy(d.give); addCopy(d.get, d.name === NO_NAME ? "" : d.name);
  S.used = [...S.used, d.nonce].slice(-200); S.swaps++;
  if (S.offer && !canGive(S.offer)) S.offer = null;
  hooks.changed();
}

/** step 1, second person: say yes. nothing changes hands until their last code */
export function sayYes(d: Deal): boolean {
  if (S.pending || !canGive(d.give)) return false;
  S.pending = d; S.offer = null; S.closing = null; hooks.changed();
  return true;
}
/** step 2, first person: confirm. your labels change, and the other phone needs your last code */
export function confirm(d: Deal): boolean {
  if (!S.offer || S.offer.nonce !== d.nonce || !canGive(d.give)) return false;
  S.offer = null; S.closing = S.last = d; apply(d);
  return true;
}
/** the other person walked away before the end */
export function cancelPending() { S.pending = null; hooks.changed(); }
export function closeClosing() { S.closing = null; hooks.changed(); }
