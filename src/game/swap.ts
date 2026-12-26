// ---------------------------------------------------------------------------
// The code of a swap. Ana offers a spare and her phone shows the code. Ben scans or types it, picks
// what he gives and says yes. Ana's phone then shows the deal, and when she confirms, the server
// changes both books at once.
// ---------------------------------------------------------------------------
const PREFIX = "VIZPICK2", LEN = 6;

/** what the QR holds */
export const qrText = (code: string) => `${PREFIX}:${code}`;
/** the code in two groups, to read out or type */
export const spell = (code: string) => code.replace(/(...)(?=.)/g, "$1-");

/** a scanned QR or a typed code. msg = why it can't be one */
export function parse(text: string): { code: string } | { msg: string } {
  const t = text.trim();
  if (t.startsWith("VIZPICK1:")) return { msg: "That code is from the Android app. It can't swap with Viz Pick Web." };
  const s = (t.startsWith(PREFIX + ":") ? t.slice(PREFIX.length + 1) : t).toUpperCase().replace(/[\s-]/g, "");
  return s.length === LEN && /^[0-9A-Z]+$/.test(s) ? { code: s } : { msg: "That isn't a swap code from this game." };
}
