// The Test lab, only in the Dev build: choose the labels of a pack, change the odds, and set up a
// book. It can use a book of its own, so testing leaves the real one alone.
import "../styles/lab.css";
import { BATCH_SIZE, LABELS, LEGENDARY_AFTER, MAX_WAITING, PRINTS, RAR, REPRINT_COST, SETS, STREAK_DAYS, isSpecial } from "../config/data";
import { $ } from "../core/util";
import { type Luck, REAL, S, extraBatch, hooks, labelOf, loadState, newGame, printing, setDailyLuck } from "../game/game";
import { type Slot, type Tried, almostFinish, anySlot, canPrint, fillBook, giveSpares, putPack, skipDay, tryPacks } from "../game/lab";
import { miniHTML } from "../render/label";
import { loadGame, loadLab, saveLab, useBook } from "../storage/save";
import { backBtn, clearRun } from "./render";
import { closeOver, enterIntro, openSheet, show, toast } from "./screens";
import { shine } from "./shine";
import { sfx } from "./sound";

type Tab = "pack" | "odds" | "book";
/** what the lab remembers. test = the test book is open, unset = the lab was never opened */
interface Lab { test?: boolean; tab: Tab; slots: Slot[]; at: number; luck: Luck; keep: boolean }
let lab: Lab = { tab: "pack", slots: Array.from({ length: BATCH_SIZE }, anySlot), at: 0, luck: REAL, keep: false };
let tried: Tried | null = null;

const PRESETS: [string, Luck][] = [["Real odds", REAL], ["Lucky day", { odds: [35, 25, 20, 12, 8], special: 15 }], ["All equal", { odds: [20, 20, 20, 20, 20], special: 20 }]];
const KINDS: [number, string][] = [[0, "Clean"], [3, "Bad cut"], [4, "Double"], [5, "Negative"], [6, "Twin"]];
const REAL_SPECIAL = Math.round(PRINTS.reduce((a, p, v) => a + (isSpecial(v) ? p.odds : 0), 0) * 100);

const keepUp = () => { saveLab(lab); setDailyLuck(lab.keep ? lab.luck : REAL); $("test").hidden = !lab.test; };
/** before the save is read: open the book that was open last */
export function startLab() {
  const old = loadLab() as Lab | null;
  if (old && old.slots?.length === BATCH_SIZE && old.slots.every(s => !s.id || labelOf(s.id))) lab = old;
  useBook(!!lab.test);
  if (lab.test && !loadGame()) { lab.test = false; useBook(false); }
  keepUp();
}

// ---- drawing ----
const PLAY = `<i class="go"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 0l11 7-11 7z"/></svg></i>`;
const toggle = (act: string, on: boolean, t: string, small: string) =>
  `<div class="cd rows"><button data-do="${act}" role="switch" aria-checked="${on}"><span>${t}<small>${small}</small></span><i class="tog"></i></button></div>`;
const testToggle = () => toggle("labBook", !!lab.test, "Use a test book", lab.test ? "Your real book stays as it is" : "Off: labels go in your real book");
const random = (r: number, attrs: string, cls = "", text = "") =>
  `<button class="q ${cls}" style="--r:${r < 0 ? "#74767c" : RAR[r].c}" ${attrs} aria-label="Random ${r < 0 ? "label" : RAR[r].n}"><b>?</b>${text}</button>`;

function pack() {
  const s = lab.slots[lab.at], l = s.id ? labelOf(s.id)! : null, sel = (on: boolean) => on ? "sel" : "";
  const chip = (r: number, t: string) => `<button data-do="labRarity" data-r="${r}" aria-pressed="${s.r === r}">${t}</button>`;
  return `<div class="five5">${lab.slots.map((x, k) => { const at = `data-do="labSlot" data-k="${k}"`; return x.id ? miniHTML(labelOf(x.id)!, x, 0, at, sel(k === lab.at)) : random(x.r, at, sel(k === lab.at)); }).join("")}</div>
 <div class="cd ed"><div class="lb"><b>Label ${lab.at + 1}</b><span>Tap a label above to change it</span></div>
 <div class="ch">${chip(-1, "Any")}${RAR.map((x, r) => chip(r, `<i style="background:${x.c}"></i>${x.n}`)).join("")}</div>
 <div class="lb"><b>Label</b><span>Swipe for more</span></div>
 <div class="strip">${random(s.r, `data-do="labLabel" data-id="0"`, sel(!s.id), "<span>Random</span>")}${LABELS.filter(x => s.r < 0 || x.r === s.r).map(x => miniHTML(x, { id: x.id, v: 0 }, 0, `data-do="labLabel" data-id="${x.id}"`, sel(x.id === s.id))).join("")}</div>
 <div class="lb"><b>Print</b></div>${l ? `<div class="kd">${KINDS.map(([v, n]) => { const ok = canPrint(l.id, v); return `<div class="${ok ? "" : "cant"}">${miniHTML(l, { id: l.id, v: ok ? v : 0 }, 0, ok ? `data-do="labKind" data-v="${v}"` : "disabled", sel(v === s.v))}${n}</div>`; }).join("")}</div>`
    : `<p class="luck">A random label has normal luck. Choose a label to choose its print.</p>`}</div>
 ${testToggle()}`;
}

const pct = (x: number) => `${+x.toFixed(1)}%`;
const special = () => lab.luck.special ?? REAL_SPECIAL;
/** how far a slider can go: Common gives up its part, never the other colours */
const room = (r: number) => r === RAR.length ? 100 : lab.luck.odds[r] + lab.luck.odds[0];
const isPreset = (l: Luck) => l.special === lab.luck.special && l.odds.every((o, r) => o === lab.luck.odds[r]);
function odds() {
  const line = (r: number, n: string, c: string, x: number) => `<div class="sl" style="--c:${c};--p:${x}%"><span><i></i>${n}${r ? "" : "<small>gets the rest</small>"}</span>${r
    ? `<span class="pm"><button data-do="labStep" data-r="${r}" data-by="-0.5" aria-label="Less ${n}">−</button><b>${pct(x)}</b><button data-do="labStep" data-r="${r}" data-by="0.5" aria-label="More ${n}">+</button></span><input type="range" min="0" max="100" step="0.5" value="${x}" data-r="${r}" aria-label="${n}">`
    : `<b>${pct(x)}</b><div class="bar"></div>`}</div>`;
  return `<div class="ch">${PRESETS.map(([n, l], k) => `<button data-do="labPreset" data-k="${k}" aria-pressed="${isPreset(l)}">${n}</button>`).join("")}</div>
 <div class="cd sls">${RAR.map((x, r) => line(r, x.n, x.c, lab.luck.odds[r])).join("")}${line(RAR.length, "Special print", "#d0191b", special())}</div>
 ${toggle("labKeep", lab.keep, "Keep these odds", "For daily batches too")}`;
}
function results(t: Tried) {
  const o = lab.luck.odds, row = (n: string, c: string, set: number, got: number) => `<span><i style="background:${c}"></i>${n}</span><span>${pct(set)}</span><b>${got.toFixed(1)}%</b>`;
  return `<div class="two2"><div class="cd"><b>${t.withLegendary}</b><small>packs with a legendary</small></div><div class="cd"><b>${t.longest}</b><small>packs in a row without one</small></div></div>
 <div class="cd tb"><span>${(t.packs * BATCH_SIZE).toLocaleString("en-US")} labels</span><span>You set</span><span>You got</span>${RAR.map((x, r) => row(x.n, x.c, o[r], t.got[r])).join("")}${row("Special print", "#d0191b", special(), t.special)}</div>
 <p class="luck">${o[0] >= 40 && o[0] < 100 ? "Common comes out a little lower because a pack is never all Common. " : ""}${t.longest >= LEGENDARY_AFTER ? `After ${LEGENDARY_AFTER} packs without a legendary, the next one had one. ` : ""}Nothing here goes in your book.</p>`;
}

function book() {
  const off = lab.test ? "" : "disabled", dry = S.dry ?? 0;
  const step = (what: string, t: string, small: string, n: number) => `<div class="sr"><span>${t}${small ? `<small>${small}</small>` : ""}</span><div class="st"><button data-do="labCount" data-w="${what}" data-by="-1" aria-label="Less" ${off}>−</button><b>${n}</b><button data-do="labCount" data-w="${what}" data-by="1" aria-label="More" ${off}>+</button></div></div>`;
  const row = (act: string, t: string, small: string) => `<button data-do="${act}" ${off}><span><b>${t}</b><small>${small}</small></span>${PLAY}</button>`;
  return `${testToggle()}${lab.test ? "" : `<p class="luck">Turn on the test book to use these. They never change your real book.</p>`}
 <div class="${lab.test ? "" : "dis"}"><h3>Printer</h3><div class="cd rows">${step("waiting", "Batches waiting", "", S.waiting)}${step("dry", "Packs without a legendary", dry >= LEGENDARY_AFTER ? "The next pack has one for sure" : `A sure one after ${LEGENDARY_AFTER}`, dry)}</div>
 <h3>New player</h3><div class="cd rows">${row("labFirst", "See the first open", "Empties the test book")}</div>
 <h3>Labels</h3><div class="cd rows">${row("labAlmost", "Fill a collection", "All but one label")}${row("labSpares", `${REPRINT_COST} spares of each color`, "Ready to reprint")}${row("labFill", "Fill the whole book", `All ${LABELS.length} labels, for real`)}</div></div>`;
}

const DRAW: Record<Tab, () => string> = { pack, odds, book };
const NAMES: [Tab, string][] = [["pack", "Pack"], ["odds", "Odds"], ["book", "Book"]];
const btns = (a: string, at: string, b: string, bt: string, off = "") => `<div class="bot bt"><button data-do="${a}" ${off}>${at}</button><button class="pri" data-do="${b}" ${off}>${bt}</button></div>`;
/** same = the same page again, so it stays where it was scrolled to */
function draw(same = true) {
  const p = $("lab"), top = same ? p.querySelector(".in")?.scrollTop ?? 0 : 0, left = same ? p.querySelector(".strip")?.scrollLeft ?? 0 : 0;
  const foot = tried ? btns("labBack", "Change odds", "labTry", "Try again") : lab.tab === "pack" ? btns("labRandom", "All random", "labPack", "Print this pack")
    : lab.tab === "odds" ? btns("labTry", "Try 1,000 packs", "labOdds", "Print 1 pack") : btns("labEmpty", "Empty test book", "labDay", "Go to next day", lab.test ? "" : "disabled");
  p.innerHTML = `<header>${backBtn("labBack")}<b>${tried ? "1,000 packs" : "Test lab"}</b><em class="nw">DEV</em></header>
 ${tried ? "" : `<div class="tabs3">${NAMES.map(([t, n]) => `<button data-do="labTab" data-t="${t}" aria-pressed="${t === lab.tab}">${n}</button>`).join("")}</div>`}
 <div class="in">${tried ? results(tried) : DRAW[lab.tab]()}</div>${foot}`;
  p.querySelector(".in")!.scrollTop = top;
  const strip = p.querySelector<HTMLElement>(".strip");
  if (strip) {
    strip.scrollLeft = left;
    // another place in the pack: bring its label into view
    const on = strip.querySelector<HTMLElement>(".sel"); if (!same && on) strip.scrollLeft = on.offsetLeft - strip.clientWidth / 2 + on.clientWidth / 2;
  }
  shine(p);
}
/** remember the change and show it */
const set = (same = true) => { keepUp(); draw(same); };

// ---- what the buttons do ----
function setOdds(r: number, x: number) {
  const o = [...lab.luck.odds];
  if (r === RAR.length) lab.luck = { odds: o, special: Math.max(0, Math.min(100, x)) };
  else {
    const to = Math.max(0, Math.min(room(r), x));
    o[0] = +(o[0] + o[r] - to).toFixed(1); o[r] = to; lab.luck = { odds: o, special: lab.luck.special };
  }
}
/** a slider moves: only the numbers change, so the finger keeps its slider. the page is drawn
 *  again when it is let go */
export function labInput() {
  const on = (e: Event) => {
    const b = e.target as HTMLInputElement; if (b.type !== "range" || !b.closest("#lab")) return;
    const r = +b.dataset.r!; setOdds(r, +b.value);
    document.querySelectorAll<HTMLElement>("#lab .sl").forEach((el, k) => {
      const x = k === RAR.length ? special() : lab.luck.odds[k];
      if (k && k !== r) return;
      el.style.setProperty("--p", `${x}%`); el.querySelector("b")!.textContent = pct(x);
      const i = el.querySelector("input"); if (i) i.value = String(x);
    });
  };
  $("lab").addEventListener("input", on);
  $("lab").addEventListener("change", () => set());
}

/** print = the print button, otherBook = clears the screens around a change of book, wait = a label
 *  is still coming out */
export function labActions(print: () => void, otherBook: (load: () => void) => void, wait: () => boolean): Record<string, (b: HTMLElement) => void> {
  const useTest = (on: boolean) => {
    const name = S.name; lab.test = on;
    otherBook(() => { useBook(on); if (!loadState(loadGame())) newGame(name); });
  };
  /** put a pack on the printer. an open batch of the real book has to be finished first */
  const start = (put: () => void) => {
    if (printing()) {
      if (!lab.test) { show("print"); sfx.no(); toast("Finish this batch first, then print your pack."); return; }
      S.batch = null; clearRun();
    }
    put(); show("print"); print();
  };
  return {
    lab: () => {
      if (wait()) return;
      closeOver(); tried = null;
      // the first time, the test book is opened, so nothing lands in the real one by mistake
      if (lab.test === undefined) useTest(true);
      set(false); $("lab").classList.add("on");
    },
    labBack: () => { if (tried) { tried = null; draw(false); } else { $("lab").classList.remove("on"); enterIntro(); } },
    labTab: b => { lab.tab = b.dataset.t as Tab; set(false); },
    labBook: () => { useTest(!lab.test); set(); },
    // pack
    labSlot: b => { lab.at = +b.dataset.k!; set(false); },
    labRarity: b => {
      const r = +b.dataset.r!, s = lab.slots[lab.at], keep = s.id && (r < 0 || labelOf(s.id)!.r === r);
      lab.slots[lab.at] = keep ? { ...s, r } : { r, id: 0, v: 0 }; set(false);
    },
    labLabel: b => { const s = lab.slots[lab.at], id = +b.dataset.id!; lab.slots[lab.at] = { r: s.r, id, v: id && canPrint(id, s.v) ? s.v : 0 }; set(); },
    labKind: b => { lab.slots[lab.at].v = +b.dataset.v!; set(); },
    labRandom: () => { lab.slots = lab.slots.map(anySlot); set(false); },
    labPack: () => start(() => putPack(lab.slots)),
    // odds
    labPreset: b => { lab.luck = PRESETS[+b.dataset.k!][1]; set(); },
    labStep: b => { const r = +b.dataset.r!; setOdds(r, (r === RAR.length ? special() : lab.luck.odds[r]) + +b.dataset.by!); set(); },
    labKeep: () => { lab.keep = !lab.keep; set(); },
    labTry: () => { tried = tryPacks(lab.luck); draw(false); },
    labOdds: () => start(() => extraBatch("regular", lab.luck)),
    // book. only for the test book
    labCount: b => {
      const by = +b.dataset.by!;
      if (b.dataset.w === "waiting") S.waiting = Math.max(0, Math.min(MAX_WAITING, S.waiting + by));
      if (b.dataset.w === "waiting") S.free = Math.min(S.free ?? 0, S.waiting);
      // it goes round, so the limit is one tap from zero
      else S.dry = ((S.dry ?? 0) + by + LEGENDARY_AFTER + 1) % (LEGENDARY_AFTER + 1);
      hooks.changed(); draw();
    },
    labAlmost: () => openSheet(`<h2>Fill a collection</h2><p>You get every label but one. The missing one goes in your pack, in place ${BATCH_SIZE}.</p><div class="col">${SETS.map((s, k) => `<button data-do="labAlmostGo" data-s="${k}">${s.short}</button>`).join("")}</div>`, "Fill a collection"),
    labAlmostGo: b => {
      const id = almostFinish(+b.dataset.s!); closeOver();
      lab.slots[BATCH_SIZE - 1] = { r: labelOf(id)!.r, id, v: 0 }; lab.at = BATCH_SIZE - 1; set();
      toast(`Only ${labelOf(id)!.n} is missing. Print your pack to finish.`);
    },
    labSpares: () => { giveSpares(); draw(); toast("Done. Open the Reprint tab to use them."); },
    labFill: () => { fillBook(); draw(); toast(`All ${LABELS.length} labels are in the test book.`); },
    labEmpty: () => { const n = S.name; otherBook(() => newGame(n)); draw(); toast("The test book is empty again."); },
    labFirst: () => { otherBook(() => newGame()); enterIntro(); },
    labDay: () => { const full = S.waiting >= MAX_WAITING; skipDay(); clearRun(); draw(); toast(full ? `A day went by. ${MAX_WAITING} batches are the most that can wait.` : S.streak === STREAK_DAYS ? `${STREAK_DAYS} days in a row. You have a free batch too.` : "A day went by. You have a new batch."); },
  };
}
