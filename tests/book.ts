import type { Copy } from "../src/core/types";
import { S, held } from "../src/game/game";

/** put a copy in the book on this phone, the way the server would. true = it is new */
export function addCopy(c: Copy): boolean {
  const isNew = held(c.id) === 0;
  (S.have[c.id] ??= [0, 0, 0, 0, 0, 0, 0])[c.v]++;
  return isNew;
}
