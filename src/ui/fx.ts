// Game feel: what plays when something happens. Coins fly to the cash counter on a sale, a
// case flies onto the shelf and pops, a new case shakes and flips open (with a banner for an
// Epic, a Legendary or a collectable), the backroom flashes red when stock expires, and Rosa
// says a line. The game calls `hooks` before it redraws, so each effect grabs what it needs
// from the screen first and plays after the redraw.
import { ART, RAR } from "../config/data";
import type { Label, Task } from "../core/types";
import { $, dollars, money } from "../core/util";
import { S, hooks, marketX, priceOf } from "../game/game";
import { line, say } from "./manager";
import { view } from "./screens";
import { sfx } from "./sound";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** run after the redraw that follows the current action */
const after = (f: () => void) => requestAnimationFrame(() => requestAnimationFrame(f));
const onPlay = () => view() === "play";

function el(cls: string, html = "", r?: DOMRect) {
  const d = document.createElement("div");
  d.className = cls; d.innerHTML = html;
  if (r) Object.assign(d.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  $("fx").appendChild(d);
  return d;
}
const center = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2];
function restartClass(e: Element | null, cls: string) {
  if (!e) return; e.classList.remove(cls); void (e as HTMLElement).offsetWidth; e.classList.add(cls);
}

/** a few coins arc from one place to the cash counter, which then bumps */
export function coins(from: DOMRect, n = 6) {
  const to = $("cashPill").getBoundingClientRect(), [x0, y0] = center(from), [x1, y1] = center(to);
  if (still()) { restartClass($("cashPill"), "bump"); return; }
  for (let k = 0; k < n; k++) {
    const c = el("coin", "$"); c.style.left = x0 - 11 + "px"; c.style.top = y0 - 11 + "px";
    const dx = x1 - x0, dy = y1 - y0, j = (Math.random() - 0.5) * 60;
    const a = c.animate([
      { transform: "translate(0,0) scale(.5)", opacity: 0 },
      { transform: `translate(${j}px,${-40 - Math.random() * 30}px) scale(1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${dx}px,${dy}px) scale(.55)`, opacity: 1 },
    ], { duration: 620 + k * 40, delay: k * 50, easing: "cubic-bezier(.45,0,.75,.6)", fill: "both" });
    a.onfinish = () => { c.remove(); if (k === 0) { restartClass($("cashPill"), "bump"); sfx.coin(); } };
  }
}

/** text that rises and fades, e.g. +$12.40 next to the cash */
export function floatText(txt: string, x: number, y: number, cls = "") {
  const d = el("float " + cls, txt); d.style.left = x + "px"; d.style.top = y + "px";
  setTimeout(() => d.remove(), 1400);
}

/** a copy of the card on screen, to fly somewhere while the real one is redrawn */
function ghostCard() {
  const c = $("cur").querySelector<HTMLElement>(".card"); if (!c || !onPlay()) return null;
  const r = c.getBoundingClientRect(), g = el("ghost", "", r);
  const copy = c.cloneNode(true) as HTMLElement; copy.classList.remove("unbox", "enter"); copy.style.transform = "";
  copy.querySelector(".caseface")?.remove();
  g.appendChild(copy);
  return { g, r };
}

// ---- the game's moments ----

hooks.sold = (l: Label, p: number) => {
  const inHand = $("cur").dataset.id === String(l.id), good = marketX(l) >= 1.08 || (p > S.bestSale && S.soldN > 3);
  const cheap = marketX(l) <= 0.85;
  const gc = inHand ? ghostCard() : null;
  const sellBtn = document.querySelector<HTMLElement>('#panel [data-act="sell"]');
  const from = gc ? gc.r : sellBtn?.getBoundingClientRect() ?? $("cashPill").getBoundingClientRect();
  if (gc && !still()) {
    const a = gc.g.animate([{ transform: "none", opacity: 1 }, { transform: "translate(-70px,-30px) rotate(-14deg) scale(.6)", opacity: 0 }],
      { duration: 320, easing: "ease-in", fill: "forwards" });
    a.onfinish = () => gc.g.remove();
  } else gc?.g.remove();
  if (!onPlay()) return;
  after(() => {
    coins(from, Math.min(10, 3 + l.ri * 2));
    const cr = $("cashPill").getBoundingClientRect();
    setTimeout(() => floatText("+" + money(p), cr.left + cr.width / 2, cr.bottom + 12, "plus"), 450);
    if (good) {
      const sr = $("stage").getBoundingClientRect();
      setTimeout(() => { floatText("DING!", sr.left + sr.width / 2, sr.top + sr.height / 2, "ding"); sfx.ding(); }, 380);
      say(line("flip"), "wow");
    } else if (cheap && Math.random() < 0.5) say(line("cheap", { d: l.dept.n }), "worried");
  });
};

hooks.kept = (l: Label) => {
  const gc = ghostCard(); if (!gc) return;
  after(() => {
    const slot = document.querySelector<HTMLElement>(`#shelves [data-id="${l.id}"]`);
    if (!slot || still()) { gc.g.remove(); restartClass(slot, "pop"); sfx.pop(); return; }
    slot.scrollIntoView({ block: "nearest" });
    const t = slot.getBoundingClientRect(), s = t.width / gc.r.width;
    slot.style.visibility = "hidden";
    const a = gc.g.animate([{ transform: "none" },
      { transform: `translate(${t.left - gc.r.left}px,${t.top - gc.r.top}px) scale(${s})` }],
      { duration: 380, easing: "cubic-bezier(.3,.7,.4,1)", fill: "forwards" });
    gc.g.style.transformOrigin = "0 0";
    sfx.whoosh();
    a.onfinish = () => { gc.g.remove(); slot.style.visibility = ""; restartClass(slot, "pop"); sfx.pop(); };
  });
};

hooks.collected = (l: Label) => {
  const gc = ghostCard();
  const book = document.querySelector<HTMLElement>('#nav [data-v="codesV"]');
  if (!gc || !book) { gc?.g.remove(); return; }
  const t = book.getBoundingClientRect();
  sfx.rare(Math.max(2, l.ri));
  if (still()) { gc.g.remove(); return; }
  gc.g.style.transformOrigin = "50% 50%";
  const a = gc.g.animate([{ transform: "none", opacity: 1 },
    { transform: `translate(${t.left + t.width / 2 - gc.r.left - gc.r.width / 2}px,${t.top - gc.r.top - gc.r.height / 2}px) scale(.12) rotate(8deg)`, opacity: .6 }],
    { duration: 520, easing: "cubic-bezier(.5,0,.6,1)", fill: "forwards" });
  a.onfinish = () => { gc.g.remove(); restartClass(book, "bump"); floatText("★ In your book", t.left + t.width / 2, t.top - 6, "star"); };
};

hooks.expired = (ls: Label[]) => {
  after(() => {
    restartClass($("backroom"), "expflash");
    const r = $("backroom").getBoundingClientRect();
    floatText(`${ls.length} expired`, r.left + r.width / 2, r.top + 30, "bad");
    sfx.buzz();
    say(line("expired"), "worried", true);
  });
};

hooks.taskDone = (t: Task) => {
  after(() => {
    sfx.task();
    restartClass($("mgrBtn"), "bump");
    say(line("task", { r: dollars(t.r) }), "wow", true);
  });
};

hooks.shiftStart = () => after(() => say(line("shift"), "happy", true));

/** when a new label comes up: open a new case (shake, flip, glow), or warn about one going bad */
let fullSaid = 0;
export function onCurrent(l: Label, unbox: boolean) {
  if (!unbox) {
    if (l.left <= 1 && S.shelf.includes(l)) say(line("bad"), "worried");
    return;
  }
  sfx.shake();
  setTimeout(() => sfx.flip(), 420);
  const big = l.ri >= 3 || l.art >= 0;
  if (l.ri >= 2 || l.art >= 0) setTimeout(() => sfx.rare(l.ri), 720);
  if (big) setTimeout(() => banner(l), 650);
  else if ($("backroom").classList.contains("full") && fullSaid !== S.shift) {
    fullSaid = S.shift; setTimeout(() => say(line("full"), "worried"), 800);
  }
}

/** the big moment for an Epic, a Legendary or a collectable: rays and a word. tap to skip */
let bannerTimer = 0;
function banner(l: Label) {
  if (!onPlay()) return;
  const word = l.art >= 0 ? (l.ri >= 3 ? RAR[l.ri].n + " picture!" : "Collectable!") : RAR[l.ri].n + "!";
  const sub = l.art >= 0 ? ART[l.art].n : l.name;
  const rv = $("reveal");
  rv.innerHTML = `<div class="rays"></div><b>${word}</b><span>${sub}</span>`;
  rv.style.setProperty("--r", RAR[l.ri].c);
  restartClass(rv, "on");
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(hideBanner, l.art >= 0 || l.ri >= 4 ? 1900 : 1400);
  say(l.art >= 0 ? line("collectable") : line("epic", { r: RAR[l.ri].n }), "wow", true);
}
export function hideBanner() { $("reveal").classList.remove("on"); }

/** tap a label on the shelf: its price pops up over it */
export function pricePop(btn: HTMLElement, l: Label) {
  document.querySelectorAll(".pricepop").forEach(e => e.remove());
  const r = btn.getBoundingClientRect(), m = marketX(l);
  const d = el("pricepop", `${money(priceOf(l))} <span class="${m >= 1.03 ? "up" : m <= 0.97 ? "down" : "flat"}">${m >= 1.03 ? "▲" : m <= 0.97 ? "▼" : "–"}</span>`);
  d.style.left = r.left + r.width / 2 + "px"; d.style.top = r.top - 6 + "px";
  setTimeout(() => d.remove(), 1800);
}

/** claiming a task: coins from its button */
export function claimFx(r: DOMRect, amount: number) {
  coins(r, 6);
  setTimeout(() => { const cr = $("cashPill").getBoundingClientRect(); floatText("+" + dollars(amount), cr.left + cr.width / 2, cr.bottom + 12, "plus"); }, 450);
}
