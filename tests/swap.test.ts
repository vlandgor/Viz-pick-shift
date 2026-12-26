import { expect, it } from "vitest";
import { parse, qrText, spell } from "../src/game/swap";

it("a swap code reads the same from the QR and typed, with or without the dash", () => {
  expect(spell("7KQ2MX")).toBe("7KQ-2MX");
  for (const t of [qrText("7KQ2MX"), "7KQ-2MX", " 7kq 2mx ", "7kq2mx"]) expect(parse(t)).toEqual({ code: "7KQ2MX" });
});
it("anything else is told apart from a code of the Android app", () => {
  for (const t of ["", "7KQ2M", "https://example.com", "VIZPICK2:", "7KQ2M'"]) expect(parse(t)).toEqual({ msg: "That isn't a swap code from this game." });
  expect(parse("VIZPICK1:ABCDEFGHJKMN:Ana")).toEqual({ msg: expect.stringContaining("Android app") });
});
