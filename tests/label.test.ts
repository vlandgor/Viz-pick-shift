import { expect, it } from "vitest";
import { BLUES, LABELS, TWIN, WHITES, WHITES_PALE } from "../src/config/data";
import { cells, labelHTML, miniHTML } from "../src/render/label";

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

it("a Rare picture is white on blue, blue on white as a negative, better ones keep their colours and shine", () => {
  for (const l of LABELS.filter(l => l.art)) {
    const html = labelHTML({ id: l.id, v: 0 }), fills = (v: number) => [...labelHTML({ id: l.id, v }).matchAll(/ fill="(#\w+)"/g)].map(m => m[1]);
    expect(html.includes("glint")).toBe(l.r > 2);
    expect(html.includes("foil")).toBe(l.r === 4);
    if (l.r !== 2) continue;
    const [area, ...inks] = fills(0), [negArea, ...negInks] = fills(5);
    expect(area).toBe("#1c7ed6"); expect(inks).toContain("#ffffff");
    for (const c of inks) expect([area, ...WHITES, ...WHITES_PALE]).toContain(c);
    expect(negArea).toBe("#ffffff"); expect(negInks).toContain(BLUES[1]);
    for (const c of negInks) expect([negArea, ...BLUES]).toContain(c);
  }
});

it("a twin has the same block on both sides and a small tag, not the stamp of a special label", () => {
  const l = LABELS.find(l => l.id === 8)!, twin = labelHTML({ id: 8, v: TWIN }), sides = [...twin.matchAll(/ d="([^"]+)"/g)].map(m => m[1].replace(/M\S+ /g, m => `M${+m.slice(1) % 11} `));
  expect(sides.length).toBe(2); expect(sides[0]).toBe(sides[1]); expect(twin).toContain(">Twin<"); expect(twin).not.toContain("Special");
  const mini = miniHTML(l, { id: 8, v: TWIN }, 1, ""); expect(mini).toContain(">Twin<"); expect(mini).not.toContain("★");
  expect(labelHTML({ id: 8, v: 0 }) + miniHTML(l, { id: 8, v: 0 }, 1, "")).not.toContain("Twin");
});
