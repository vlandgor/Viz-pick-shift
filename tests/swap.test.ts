import { beforeEach, describe, expect, it } from "vitest";
import { LABELS } from "../src/config/data";
import type { Deal } from "../src/core/types";
import { S, addCopy, count, loadState, newGame, specials } from "../src/game/game";
import { DONE, cancelPending, confirm, decode, doneCode, encode, offerCode, qrText, read, sayYes, setOffer, spell, yesCode } from "../src/game/swap";

// two phones: each is a save, and `on` picks up the right one for a step
const phone: Record<string, string> = {};
function on<T>(who: string, f: () => T): T { loadState(JSON.parse(phone[who])); const r = f(); phone[who] = JSON.stringify(S); return r; }
const total = (who: string) => on(who, () => Object.values(S.have).flat().reduce((a, b) => a + b, 0));
const TURTLE = { id: 28, v: 0 }, BANANA = { id: 23, v: 2 };

beforeEach(() => {
  newGame("Vlad"); S.pid = 111; addCopy(TURTLE); addCopy(TURTLE); phone.vlad = JSON.stringify(S);
  newGame("Maya: <b>"); S.pid = 222; addCopy({ id: 23, v: 0 }); addCopy(BANANA); phone.maya = JSON.stringify(S);
});
/** steps 1 and 2: Vlad offers, Maya says yes. returns Maya's code */
function untilYes() {
  const offer = on("vlad", () => { setOffer(TURTLE); return qrText(offerCode()); });
  return { offer, yes: on("maya", () => {
    const r = read(offer); if (r.k !== "offer") throw new Error(JSON.stringify(r));
    expect(r.from.name).toBe("Vlad"); expect(r.from.get).toEqual(TURTLE);
    expect(sayYes({ ...r.from, give: BANANA })).toBe(true);
    return qrText(yesCode(S.pending!));
  }) };
}
const vladConfirms = (yes: string) => on("vlad", () => {
  const r = read(yes); if (r.k !== "yes") throw new Error(JSON.stringify(r));
  expect(r.deal.name).toBe("Maya: <b>"); expect(r.deal.get).toEqual(BANANA);
  expect(confirm(r.deal)).toBe(true);
  return qrText(doneCode(S.closing!));
});

describe("codes", () => {
  it("are 12 letters and survive a round trip, also typed with dashes and lookalikes", () => {
    for (let k = 0; k < 500; k++) {
      const c = { t: k % 3, nonce: Math.floor(Math.random() * 2 ** 20), id: LABELS[k % LABELS.length].id, v: k % 7, pid: Math.floor(Math.random() * 2 ** 20) };
      const s = encode(c); expect(s).toHaveLength(12);
      expect(decode(s)).toEqual(c);
      expect(decode(spell(s).toLowerCase().replace(/0/g, "o").replace(/1/g, "l"))).toEqual(c);
    }
  });
  it("catch almost every typing mistake", () => {
    let bad = 0; const s = encode({ t: 0, nonce: 123456, id: 7, v: 0, pid: 654321 });
    for (let k = 0; k < 12; k++) for (const ch of "ABCDEFGH23456789") if (s[k] !== ch && decode(s.slice(0, k) + ch + s.slice(k + 1))) bad++;
    expect(bad).toBeLessThan(6);
  });
  it("other QR codes are refused", () => { ["https://example.com", "", "VIZPICK1:", "VIZPICK1:AAAAAAAAAAAA:x"].forEach(t => expect(read(t).k).toBe("error")); });
});

describe("a swap", () => {
  it("moves one label each way and loses none", () => {
    const { yes } = untilYes(), done = vladConfirms(yes);
    const r = on("maya", () => read(done)); expect(r.k).toBe("done");
    on("vlad", () => { expect(count(28)).toBe(1); expect(S.have[23][2]).toBe(1); expect(specials()).toMatchObject([{ ...BANANA, from: "Maya: <b>" }]); expect(S.offer).toBeNull(); expect(S.swaps).toBe(1); });
    on("maya", () => { expect(count(23)).toBe(1); expect(S.have[23][0]).toBe(1); expect(specials()).toEqual([]); expect(count(28)).toBe(1); expect(S.pending).toBeNull(); });
    expect(total("vlad") + total("maya")).toBe(4);
  });
  it("can't be done twice with the same codes", () => {
    const { offer, yes } = untilYes(), done = vladConfirms(yes);
    on("maya", () => read(done));
    // scanning the yes again only shows the last code again
    expect(on("vlad", () => { const k = read(yes).k; S.closing = null; return k; })).toBe("again");
    expect(on("maya", () => read(done)).k).toBe("error");
    expect(on("maya", () => read(offer)).k).toBe("error");
    expect(total("vlad") + total("maya")).toBe(4);
  });
  it("the last code can be shown again if it was put away too early", () => {
    const { yes } = untilYes(); vladConfirms(yes);
    const again = on("vlad", () => { S.closing = null; expect(read(yes).k).toBe("again"); return qrText(doneCode(S.closing!)); });
    expect(on("maya", () => read(again)).k).toBe("done");
    expect(total("vlad") + total("maya")).toBe(4);
  });
  it("walking away before the confirm costs nothing", () => {
    untilYes(); on("maya", () => cancelPending());
    expect(total("vlad")).toBe(2); expect(total("maya")).toBe(2);
  });
  it("a yes to an offer that changed is refused", () => {
    const { yes } = untilYes(); on("vlad", () => setOffer(TURTLE));
    expect(on("vlad", () => read(yes)).k).toBe("error");
  });
  it("your own code and someone else's swap are refused", () => {
    const { offer, yes } = untilYes();
    expect(on("vlad", () => read(offer)).k).toBe("error");
    vladConfirms(yes);
    const wrong = encode({ t: DONE, nonce: 5, ...TURTLE, pid: 111 });
    expect(on("maya", () => read(wrong)).k).toBe("error");
    expect(on("maya", () => S.pending !== null)).toBe(true);
  });
  it("the last label in the book can't be given away", () => {
    on("vlad", () => { S.have[28] = [1]; setOffer(TURTLE); expect(S.offer).toBeNull(); expect(sayYes({ nonce: 1, pid: 2, name: "x", give: TURTLE, get: BANANA } as Deal)).toBe(false); });
  });
});
