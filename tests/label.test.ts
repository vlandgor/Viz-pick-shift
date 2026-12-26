import { expect, it } from "vitest";
import { LABELS } from "../src/config/data";
import { cells } from "../src/render/label";

it("every regular label has its own code, about half white, the same on every draw", () => {
  const seen = new Set<string>();
  for (const l of LABELS.filter(l => !l.art)) {
    const both = cells(l.id);
    expect(cells(l.id)).toEqual(both);
    for (const b of both) { const n = b.filter(Boolean).length; expect(n).toBeGreaterThanOrEqual(15); expect(n).toBeLessThanOrEqual(19); }
    seen.add(JSON.stringify(both));
  }
  expect(seen.size).toBe(LABELS.filter(l => !l.art).length);
});
