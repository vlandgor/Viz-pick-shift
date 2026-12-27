import { expect, it } from "vitest";
import { BLUES, LABELS } from "../src/config/data";
import { cells, labelHTML } from "../src/render/label";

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

it("a Rare picture is printed in blue ink on plain paper, better ones keep their colours and shine", () => {
  for (const l of LABELS.filter(l => l.art)) {
    const html = labelHTML({ id: l.id, v: 0 }), inks = new Set([...html.matchAll(/ fill="(#\w+)"/g)].map(m => m[1]));
    expect(html.includes("glint")).toBe(l.r > 2);
    expect(html.includes("foil")).toBe(l.r === 4);
    if (l.r !== 2) continue;
    expect(inks.has(BLUES[1])).toBe(true);
    for (const c of inks) expect([...BLUES, "#ffffff"]).toContain(c);
  }
});
