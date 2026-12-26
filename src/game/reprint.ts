// ---------------------------------------------------------------------------
// Reprinting: spares of one colour go into the printer and one label a colour higher comes out.
// The better the colour, the more it takes (REPRINT_COST). Mixed spares give a random label; all of
// the same label let you choose it (not for a legendary). All of them come from one set, and so does the new label. Only spares can go in,
// never the last copy in the book. No DOM here.
// ---------------------------------------------------------------------------
import { RAR, REPRINT_CHOOSE_MAX, REPRINT_COST } from "../config/data";
import type { Copy } from "../core/types";
import { S, addCopy, canGive, count, countOf, def, hooks, labelOf, labelsOf, removeCopy, rollMisprint, rollOf, setOf, spares } from "./game";

const same = (a: Copy, b: Copy) => a.id === b.id && a.v === b.v;
/** a label promised in an open swap is not free to use */
const promised = () => S.pending?.give ?? null;

/** how many labels a tray needs. an empty one shows the lowest price */
export const cost = (tray: Copy[]) => REPRINT_COST[tray.length ? def(tray[0]).r : 0];

/** how many more of this copy can go in, next to what is in the tray already */
export function free(c: Copy, tray: Copy[] = []): number {
  const taken = [...tray, ...(promised() ? [promised()!] : [])];
  return Math.max(0, Math.min(
    countOf(c) - taken.filter(t => same(t, c)).length,
    count(c.id) - 1 - taken.filter(t => t.id === c.id).length));
}
/** can this copy join the tray? a tray holds one colour of one set, and legendaries have nothing above them */
export const canAdd = (tray: Copy[], c: Copy) => def(c).r < RAR.length - 1 && tray.length < REPRINT_COST[def(c).r]
  && (!tray.length || def(tray[0]).r === def(c).r && setOf(tray[0].id) === setOf(c.id)) && free(c, tray) > 0;
/** false when the tray holds something that is no longer a spare */
export const valid = (tray: Copy[]) => tray.every((c, k) => canAdd(tray.slice(0, k), c));

/** the spares of one colour of a set that can still go in, misprints last so none goes in by accident */
export const usable = (set: number, r: number, tray: Copy[] = []) =>
  spares().filter(c => def(c).r === r && setOf(c.id) === set).map(c => ({ ...c, n: free(c, tray) })).filter(c => c.n > 0)
    .sort((a, b) => Math.sign(a.v) - Math.sign(b.v));
/** how many labels of one colour you could put in, counting every label once */
export const usableCount = (set: number, r: number) => labelsOf(set).filter(l => l.r === r)
  .reduce((a, l) => a + Math.max(0, count(l.id) - 1 - (promised()?.id === l.id ? 1 : 0)), 0);
/** is there any reprint to make in this set right now? */
export const canReprint = (set: number) => RAR.some((_, r) => r < RAR.length - 1 && usableCount(set, r) >= REPRINT_COST[r]);

/** top up the tray with spares of one colour of a set, from the biggest piles first. misprints are left
 *  out: those only go in by hand */
export function fill(set: number, r: number, tray: Copy[] = []): Copy[] {
  const out = [...tray], need = REPRINT_COST[r];
  const piles = () => labelsOf(set).filter(l => l.r === r).map(l => ({ id: l.id, v: 0 })).filter(c => canAdd(out, c))
    .sort((a, b) => free(b, out) - free(a, out));
  // enough of a single label: use only that one, so the new label can be chosen
  const top = piles()[0];
  if (top && out.every(c => c.id === top.id) && free(top, out) >= need - out.length) {
    while (out.length < need) out.push(top);
    return out;
  }
  for (let c = piles()[0]; c; c = piles()[0]) out.push(c);
  return out;
}

/** what a full tray makes: the colour, and whether you choose the label. null = not full */
export function result(tray: Copy[]): { r: number; choose: boolean } | null {
  if (!tray.length || tray.length !== cost(tray) || !valid(tray)) return null;
  const r = def(tray[0]).r + 1;
  return { r, choose: r <= REPRINT_CHOOSE_MAX && tray.every(c => c.id === tray[0].id) };
}

/** do it: the spares are gone and the new label is yours at once, so closing the app loses
 *  nothing. pick = the chosen label, when there is a choice. null = not possible */
export function reprint(tray: Copy[], pick?: number): { c: Copy; isNew: boolean } | null {
  const res = result(tray); if (!res) return null;
  if (res.choose && (pick === undefined || labelOf(pick)?.r !== res.r || setOf(pick) !== setOf(tray[0].id))) return null;
  const set = setOf(tray[0].id);
  tray.forEach(removeCopy);
  const c = res.choose ? { id: pick!, v: rollMisprint() } : rollOf(res.r, set), isNew = addCopy(c);
  if (S.offer && !canGive(S.offer)) S.offer = null;
  hooks.changed();
  return { c, isNew };
}
