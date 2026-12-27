// ---------------------------------------------------------------------------
// Reprinting: spares of one colour go into the printer and one label a colour higher comes out.
// It takes the same number for every colour (REPRINT_COST). Mixed spares give a random label; all of
// the same label let you choose it (not for a legendary). All of them come from one set, and so does the new label. Only ordinary spares can
// go in, never the last copy in the book and never a special label. No DOM here.
// ---------------------------------------------------------------------------
import { LABELS, RAR, REPRINT_CHOOSE_MAX, REPRINT_COST, TWIN, isSpecial } from "../config/data";
import type { Copy } from "../core/types";
import { S, addCopy, canGive, count, countOf, def, hooks, labelOf, ordinary, removeCopy, rollOf, rollPrint, setOf, spares } from "./game";

const same = (a: Copy, b: Copy) => a.id === b.id && a.v === b.v;
/** a label promised in an open swap is not free to use */
const promised = () => S.pending?.give ?? null;

const takenWith = (tray: Copy[]) => [...tray, ...(promised() ? [promised()!] : [])];
/** how many more of this copy can go in, next to what is in the tray already */
export function free(c: Copy, tray: Copy[] = []): number {
  const taken = takenWith(tray);
  return Math.max(0, Math.min(
    countOf(c) - taken.filter(t => same(t, c)).length,
    count(c.id) - 1 - taken.filter(t => t.id === c.id).length));
}
/** the same for all ordinary copies of a label together, clean ones and twins */
function freeOf(id: number, tray: Copy[] = []): number {
  const taken = takenWith(tray).filter(t => t.id === id);
  return Math.max(0, Math.min(ordinary(id) - taken.filter(t => !isSpecial(t.v)).length, count(id) - 1 - taken.length));
}
/** can this copy join the tray? a tray holds one colour, and legendaries have nothing above them */
export const canAdd = (tray: Copy[], c: Copy) => !isSpecial(c.v) && def(c).r < RAR.length - 1 && tray.length < REPRINT_COST
  && (!tray.length || def(tray[0]).r === def(c).r) && free(c, tray) > 0;
/** false when the tray holds something that is no longer a spare */
export const valid = (tray: Copy[]) => tray.every((c, k) => canAdd(tray.slice(0, k), c));

/** the spares of one colour that can still go in. like in spares(), n can be 0 for a twin */
export const usable = (r: number, tray: Copy[] = []) => spares().filter(c => def(c).r === r && free(c, tray) > 0)
  .map(c => ({ ...c, n: c.v === TWIN ? freeOf(c.id, tray) - free({ id: c.id, v: 0 }, tray) : free(c, tray) }));
/** how many labels of one colour you could put in */
export const usableCount = (r: number) => LABELS.filter(l => l.r === r)
  .reduce((a, l) => a + freeOf(l.id), 0);
/** is there any reprint to make right now? */
export const canReprint = () => RAR.some((_, r) => r < RAR.length - 1 && usableCount(r) >= REPRINT_COST);

/** top up the tray with spares of one colour, from the biggest piles first. it leaves twins out: only
 *  the player puts one in */
export function fill(r: number, tray: Copy[] = []): Copy[] {
  const out = [...tray], need = REPRINT_COST;
  const piles = () => LABELS.filter(l => l.r === r).map(l => ({ id: l.id, v: 0 })).filter(c => canAdd(out, c))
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
  if (tray.length !== REPRINT_COST || !valid(tray)) return null;
  const r = def(tray[0]).r + 1;
  return { r, choose: r <= REPRINT_CHOOSE_MAX && tray.every(c => c.id === tray[0].id) };
}

/** do it: the spares are gone and the new label is yours at once, so closing the app loses
 *  nothing. pick = the chosen label, when there is a choice. null = not possible */
export function reprint(tray: Copy[], pick?: number): { c: Copy; isNew: boolean } | null {
  const res = result(tray); if (!res) return null;
  if (res.choose && (pick === undefined || labelOf(pick)?.r !== res.r || setOf(pick) !== setOf(tray[0].id))) return null;
  tray.forEach(removeCopy);
  const c = res.choose ? { id: pick!, v: rollPrint(res.r) } : rollOf(res.r), isNew = addCopy(c);
  if (S.offer && !canGive(S.offer)) S.offer = null;
  hooks.changed();
  return { c, isNew };
}
