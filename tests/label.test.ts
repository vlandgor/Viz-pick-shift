import { beforeEach, expect, it } from "vitest";
import { COLOURS, LABELS, PALETTE, TWIN, WHITES, WHITES_PALE } from "../src/config/data";
import { S, addCopy, dayOf, newGame, today } from "../src/game/game";
import { cells, labelHTML, miniHTML } from "../src/render/label";
import { SCENE_H, SCENE_W, sceneOf } from "../src/render/scenes";

beforeEach(() => newGame("Vlad"));

it("every regular label has its own code of a few big shapes, the same on every draw", () => {
  const seen = new Set<string>();
  for (const l of LABELS.filter(l => !l.art)) {
    const both = cells(l.id);
    expect(cells(l.id)).toEqual(both);
    // two equal blocks are only for a twin
    expect(both[0]).not.toEqual(both[1]);
    for (const b of both) { expect(b.length).toBeGreaterThanOrEqual(5); expect(b.length).toBeLessThanOrEqual(11); }
    seen.add(JSON.stringify(both));
  }
  expect(seen.size).toBe(LABELS.filter(l => !l.art).length);
});

it("a picture is white on the colour of its label, or in its own colours for a Legendary, and the other way round as a negative", () => {
  for (const l of LABELS.filter(l => l.art)) {
    const html = (v: number) => labelHTML({ id: l.id, v }), fills = (v: number) => [...html(v).matchAll(/<rect[^>]* fill="(#\w+)"/g)].map(m => m[1]), k = l.r - 2;
    expect(html(0).includes("glint")).toBe(l.r > 2);
    expect(html(0).includes("foil")).toBe(l.r === 4);
    if (l.r < 4) expect(fills(0)).toContain("#ffffff");
    for (const c of fills(0)) expect(l.r === 4 ? Object.values(PALETTE) : ["#1c7ed6", ...WHITES[k], ...WHITES_PALE[k]]).toContain(c);
    expect(fills(5)).toContain(COLOURS[k][1]);
    for (const c of fills(5)) expect(["#ffffff", ...COLOURS[k]]).toContain(c);
  }
});

it("every Legendary has a scene of its own, and no other label has one", () => {
  const seen = new Set<string>();
  for (const l of LABELS) {
    const s = sceneOf(l.id);
    if (l.r < 4) { expect(s).toBeNull(); continue; }
    expect(s, `${l.n} needs a scene in src/render/scenes.ts`).not.toBeNull();
    expect(s!.length).toBe(SCENE_W * SCENE_H * 3); seen.add(s!.join());
  }
  expect(seen.size).toBe(LABELS.filter(l => l.r === 4).length);
});

it("the date is the day you got the label, and there is always one", () => {
  const c = { id: 8, v: 0 }, day = Math.floor(Date.UTC(2026, 11, 5) / 864e5);
  expect(labelHTML(c, "", day)).toContain("<time>12/05/26</time>");
  // not in the book: only shown by "unlock everything"
  expect(dayOf(c)).toBe(today());
  addCopy(c); expect(dayOf(c)).toBe(today()); S.days![8] = day; addCopy(c); expect(dayOf(c)).toBe(day);
  // from before days were saved: the first day of the book, also after another copy
  S.start = day - 3; S.have[22] = [1]; expect(dayOf({ id: 22, v: 0 })).toBe(day - 3); addCopy({ id: 22, v: 0 }); expect(dayOf({ id: 22, v: 0 })).toBe(day - 3);
  addCopy({ id: 8, v: 4 }); expect(dayOf({ id: 8, v: 4 })).toBe(today()); expect(dayOf(c)).toBe(day);
});

it("a twin has the same block on both sides and a small tag, not the stamp of a special label", () => {
  const l = LABELS.find(l => l.id === 8)!, twin = labelHTML({ id: 8, v: TWIN }), sides = [...twin.matchAll(/<path fill="#fff" d="([^"]+)"/g)].map(m => m[1]);
  expect(sides.length).toBe(2); expect(sides[0]).toBe(sides[1]); expect(twin).toContain(">Twin<"); expect(twin).not.toContain("Special");
  // the marks lie on top: the text of the label stays the same
  const text = (v: number) => labelHTML({ id: 8, v }).match(/<div class="lf">.*?<\/div>/)![0];
  for (const v of [TWIN, 4, 5]) { expect(text(v)).toBe(text(0)); expect(labelHTML({ id: 8, v })).toContain('class="mark"'); }
  const mini = miniHTML(l, { id: 8, v: TWIN }, 1, ""); expect(mini).toContain(">Twin<"); expect(mini).not.toContain("★");
  expect(labelHTML({ id: 8, v: 0 }) + miniHTML(l, { id: 8, v: 0 }, 1, "")).not.toContain("Twin");
});
