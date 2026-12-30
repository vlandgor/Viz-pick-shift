// The rules behind the Test lab of the Dev build (ui/lab.ts): a pack you choose, a try of 1,000
// packs, and ready situations for the test book. No DOM here.
import { BATCH_SIZE, LABELS, PRINTS, RAR, REPRINT_COST, SETS, isSpecial } from "../config/data";
import type { Copy } from "../core/types";
import { type Luck, S, addCopy, addWaiting, countStreak, def, held, hooks, labelOf, labelsOf, rollLabels, rollOf, rollRarity, spareOf } from "./game";

/** one place in a pack you choose. id 0 = a random label of rarity r, r -1 = of any rarity */
export interface Slot { r: number; id: number; v: number }
export const anySlot = (): Slot => ({ r: -1, id: 0, v: 0 });
/** can this label have this print? */
export const canPrint = (id: number, v: number) => !v || (PRINTS[v].odds > 0 && !(PRINTS[v].codeOnly && labelOf(id)!.r > 1));

/** put the chosen pack on the printer. it leaves the bad luck count alone */
export function putPack(slots: Slot[]) {
  const labels = slots.map((s): Copy => s.id ? { id: s.id, v: s.v } : rollOf(s.r < 0 ? rollRarity() : s.r));
  S.batch = { labels, out: 0, isNew: [] };
}

/** what a number of packs would give, in percent of the labels. nothing goes in the book */
export interface Tried { packs: number; got: number[]; special: number; withLegendary: number; longest: number }
export function tryPacks(luck: Luck, packs = 1000): Tried {
  const n = RAR.map(() => 0), all = packs * BATCH_SIZE; let special = 0, withLegendary = 0, dry = 0, longest = 0;
  for (let k = 0; k < packs; k++) {
    const labels = rollLabels(dry, luck), top = labels.some(c => def(c).r === RAR.length - 1);
    labels.forEach(c => { n[def(c).r]++; if (isSpecial(c.v)) special++; });
    if (top) { withLegendary++; dry = 0; } else longest = Math.max(longest, ++dry);
  }
  return { packs, got: n.map(x => x / all * 100), special: special / all * 100, withLegendary, longest };
}

// ---- situations: they change the open book, so the lab only offers them for the test book ----

/** as if a day went by, one more in a row. the real clock and the next midnight stay as they are */
export function skipDay() { S.start--; addWaiting(1); countStreak(true); hooks.changed(); }

/** every label of a set but one, so the next one finishes it. returns the missing one */
export function almostFinish(set: number): number {
  const miss = SETS[set].cover;
  labelsOf(set).forEach(l => { if (l.id !== miss && !held(l.id)) addCopy({ id: l.id, v: 0 }); });
  delete S.have[miss]; delete S.days?.[miss]; S.finds = S.finds?.filter(f => f.id !== miss);
  // an open swap could promise the label that is gone now
  S.offer = S.pending = null; S.done[set] = 0; hooks.changed();
  return miss;
}
/** enough mixed spares of every colour that can be reprinted */
export function giveSpares() {
  for (let r = 0; r < RAR.length - 1; r++)
    LABELS.filter(l => l.r === r).slice(0, REPRINT_COST).forEach(l => { while (spareOf(l.id) < 1) addCopy({ id: l.id, v: 0 }); });
  hooks.changed();
}
/** every label, really in the book. the sets count as finished, without the celebrations */
export function fillBook() {
  LABELS.forEach(l => { if (!held(l.id)) addCopy({ id: l.id, v: 0 }); });
  S.done = SETS.map((_, s) => labelsOf(s).length); hooks.changed();
}
