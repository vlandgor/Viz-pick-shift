// Draws the open tab from the game state. Cheap enough to run after every change.
import qrcode from "qrcode-generator";
import { BATCH_SIZE, LABELS, RAR, SETS, STREAK_DAYS, TWIN, isSpecial } from "../config/data";
import type { Batch, Copy, Deal } from "../core/types";
import { $, esc, plural } from "../core/util";
import { APP_NAME } from "../platform/channel";
import { S, bookCopy, clock, count, countOf, dayNo, nextBatchAt, nextBatchIn, def, held, intro, labelOf, labelsOf, owned, printing, setOf, spareCount, spareOf, spares } from "../game/game";
import { qrText, spell } from "../game/swap";
import { copyName, coverHTML, emptyLabel, labelHTML, miniHTML } from "../render/label";
import { canReprint } from "../game/reprint";
import { reprintView } from "./reprint";
import { type Tab, tab } from "./screens";
import { shine } from "./shine";
import { stripAuto, stripMoves } from "./strip";

export const icon = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const BOX = icon('<path d="M3 8.500 12 4l9 4.500v8L12 21l-9-4.500zM3 8.500l9 4.500 9-4.500M12 13v8"/>');
const CAM = icon('<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10"/>');
const ARROWS = icon('<path d="M8.500 20V5M4.500 9l4-4 4 4M15.500 4v15M11.500 15l4 4 4-4"/>');
const PRINTER = `<svg class="art" viewBox="0 0 130 110" aria-hidden="true"><circle cx="86" cy="36" r="72" fill="#cfe4f8"/><rect x="42" y="34" width="68" height="42" rx="7" fill="#2b2f36"/><rect x="42" y="34" width="68" height="13" rx="6" fill="#0071dc"/><circle cx="100" cy="56" r="3" fill="#ffc220"/><rect x="50" y="62" width="44" height="4" rx="2" fill="#0d0f12"/><path d="M53 64h38v34H53z" fill="#fff"/><path d="M57 80h13v13H57zM74 80h13v13H74z" fill="#f08c00"/><path d="M57 70h22v4H57z" fill="#2b2f36"/><path d="M60 83h4v3h-4zM65 88h3v3h-3zM77 84h3v5h-3zM82 82h3v3h-3z" fill="#fff"/></svg>`;

const bar = (set: number) => `<div class="pb"><i style="width:${owned(set) / labelsOf(set).length * 100}%"></i></div>`;
/** the arrow back to the list, next to the title of a screen */
export const backBtn = (act: string) => `<button class="back" data-do="${act}" aria-label="Back">${icon('<path d="M15 5l-7 7 7 7"/>')}</button>`;
/** the main button of a screen: always at the bottom, also when the screen scrolls */
export const foot = (inner: string) => `<i class="grow"></i><div class="foot">${inner}</div>`;
const pill = (set: number) => !owned(set) ? `<span class="pill none">0 of ${labelsOf(set).length}</span>` : S.done[set] ? `<span class="pill gold">★ ${owned(set) < labelsOf(set).length ? `${owned(set)} of ${labelsOf(set).length}` : "Finished"}</span>` : `<span class="pill">${owned(set)} of ${labelsOf(set).length}</span>`;
/** how much of a set you have, short. a star once it is finished */
const tally = (k: number) => S.done[k] && owned(k) === labelsOf(k).length ? "★" : `${owned(k)}/${labelsOf(k).length}`;
/** Home has room for this many sets. with more, it shows the ones closest to finished */
const HOME_SETS = 4;
function homeSets(): number[] {
  const all = SETS.map((_, k) => k); if (all.length <= HOME_SETS) return all;
  const part = (k: number) => { const p = owned(k) / labelsOf(k).length; return p === 1 ? -1 : p; };
  return all.sort((a, b) => part(b) - part(a) || a - b).slice(0, HOME_SETS);
}

/** a little stack of labels: the free batch */
const STACK = `<svg class="pk" viewBox="0 0 40 40" aria-hidden="true"><g stroke="#2e2f32" stroke-width="1.4" stroke-linejoin="round"><rect x="9" y="5" width="27" height="20" rx="3" fill="#ffc220"/><rect x="6.500" y="9" width="27" height="20" rx="3" fill="#ffe08a"/><rect x="4" y="13" width="27" height="21" rx="3" fill="#fff"/></g><path d="M7.500 17h11v2.500h-11z" fill="#2e2f32"/><path d="M7.500 22h9v9h-9zM18.500 22h9v9h-9z" fill="#0053e2"/><path d="M9.500 24h2v2h-2zM12.500 27h2v2h-2zM20.500 26h2v3h-2zM24 24h2v2h-2z" fill="#fff"/></svg>`;
/** the days in a row, under the print button. yellow on the day of the free batch, and while one
 *  has no room */
function streakLine() {
  const n = S.streak ?? 1, left = STREAK_DAYS - n, row = left ? `${n} of ${STREAK_DAYS} days in a row` : `${STREAK_DAYS} days in a row`;
  const [t, small] = S.owed ? ["Your free batch is waiting", "Print one to make room"]
    : [left ? `Free batch ${left === 1 ? "tomorrow" : `in ${left} days`}` : "You got a free batch", row];
  return `<div class="streak ${S.owed || !left ? "win" : ""}">${STACK}<span><b>${t}</b>${small}</span><div class="seg" role="img" aria-label="${row}">${Array.from({ length: STREAK_DAYS }, (_, k) => `<i class="${k < n ? "y" : ""}"></i>`).join("")}</div></div>`;
}

function home() {
  const d = clock(), w = S.waiting, mid = printing(), sp = spareCount();
  const date = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const [h, p, b] = mid ? ["Still printing", `${plural(S.batch!.labels.length - S.batch!.out, "label")} to go`, "Keep printing"]
    : w ? ["Ready to print", w > 1 ? `${w} batches of ${BATCH_SIZE} labels` : `${BATCH_SIZE} random labels`, "Print my labels"]
    : ["All printed", `Next batch at ${nextTime()}.`, ""];
  return `<h1>Hello, ${esc(S.name || "there")}</h1><div class="yl"></div>
 <div class="dt"><span>Today is <b>${date}</b></span><span>Day ${dayNo()}</span></div>
 <div class="cd hero">${PRINTER}<small>${!mid && w > 1 ? "Your batches" : "Today's batch"}</small><h2>${h}</h2><p>${p}</p>${b ? `<button class="pri" data-do="printFirst">${b}</button>` : ""}${streakLine()}</div>
 <div class="cd bk"><div class="rw"><small>Your book</small><b>${owned()} of ${LABELS.length} labels</b></div>
 <div class="tiles">${homeSets().map(k => `<button data-do="openBook" data-s="${k}">${coverHTML(k)}<span><span class="rw"><b>${SETS[k].short}</b><em>${tally(k)}</em></span>${bar(k)}</span></button>`).join("")}</div>
 ${SETS.length > HOME_SETS ? `<button class="all" data-tab="book">All ${SETS.length} collections</button>` : ""}
 <div class="ln2">${BOX}<span>${sp ? plural(sp, "spare") : "No spares yet"}</span><button data-tab="swap">Swap</button></div></div>`;
}

/** a batch was printed just now: its strip stays up until it is torn off */
let onPrinter = false;
export function live(on: boolean) { onPrinter = on; }
/** put the strip away and show what the batch gave */
export function batchDone() { onPrinter = false; render(); }
/** the batches printed since the app was opened, newest first. a new day starts a new list.
 *  not saved: it is only what you see under the printer */
let run: Batch[] = [], runDay = 0;
export function clearRun() { run = []; }
function track(b: Batch) {
  if (run[0]?.no === b.no) { run[0] = b; return; }
  if (runDay !== S.lastDay) { run = []; runDay = S.lastDay; }
  run.unshift(b);
}
export const PRINTER_TOP = `<div class="mach"><div class="mt"><i></i><i class="y"></i></div><div class="slot"></div></div>`;
/** how long a special label takes to come out: the printer stops halfway. in ms, the same time as
 *  .jam in app.css. JAM_OUT = when it moves again */
export const JAM = 2400, JAM_OUT = 1850;
/** the printer and what came out of it. a special label jams on its way out. anim = it comes out now,
 *  secret = it only peeks out, the big reveal shows it first */
export function printed(c: Copy, title: string, anim: boolean, secret: boolean) {
  const odd = isSpecial(c.v), top = !odd ? PRINTER_TOP : `<div class="mach scr"><div class="lcd"><small class="bad">Print error</small>${anim ? `<b class="oops">Paper jam...</b>` : ""}<b class="${anim ? "late" : ""}">${secret ? "&nbsp;" : title}</b></div><div class="mt"><i class="r"></i><i></i></div><div class="slot"></div></div>`;
  const move = anim ? odd ? "jam" : "slide" : "";
  return `${top}<div class="feedbox"><div class="feed ${secret ? "peek" : ""} ${move}"${secret ? ` aria-hidden="true"` : ""}>${labelHTML(c, "", S.lastDay)}</div></div>${odd && anim ? `<div class="note oops" aria-hidden="true"><b>Something went wrong</b><span>Let's see what comes out.</span></div>` : ""}`;
}
/** the note under a label that just came out. spare = where one you already have goes */
export const printNote = (c: Copy, isNew: boolean, spare: string) => isSpecial(c.v) ? specialNote
  : `<b>${isNew ? "New for your book" : "You already have this one"}</b><span>${c.v === TWIN ? `${isNew ? "And" : "But"} both sides match. Nice find!` : isNew ? "It's stuck in and safe." : spare}</span>`;
const savedLink = (t: string) => `<button class="link sv" data-do="specials">${t} ${icon('<path d="M9 5l7 7-7 7"/>')}</button>`;
const specialNote = `<b>This one is special</b>${savedLink("Saved in Specials")}`;
/** the note on the big reveal of a special label, and after a swap */
export const SAVED = "It's saved in Specials.";
export const swapNote = (c: Copy) => isSpecial(c.v) ? `Swap done. ${SAVED}` : "Swap done. Nice trade!";
/** how long until the next free batch, for the printer's screen */
/** midnight, or on a trip the time it is here when it's midnight at home */
const nextTime = () => { const t = nextBatchAt(); return t.getHours() + t.getMinutes() ? t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "midnight"; };
const countdown = () => { const m = nextBatchIn(), h = Math.floor(m / 60); return `${h ? `${h} h ` : ""}${m % 60} min`; };
/** the countdown moves on while the screen is open. cheaper than a redraw */
export function tick() { const el = document.getElementById("next"); if (el) el.textContent = countdown(); }
/** the printer when it is idle: its screen says what comes next */
const idlePrinter = (first = "") => `<div class="mach scr"><div class="lcd">${first || S.waiting
  ? `<small>Ready to print</small><b>${first || `${plural(S.waiting, "batch", "batches")} waiting`}</b>`
  : `<small>Next batch in</small><b id="next">${countdown()}</b>`}</div><div class="mt"><i></i><i class="y"></i></div><div class="slot"></div></div>`;
/** everything printed in a row, bigger: three across for one batch, four for more */
const gotLabels = (bs: Batch[]) => `<div class="got ${bs.length > 1 ? "many" : ""}">${bs.flatMap(b => b.labels.map((c, k) =>
  miniHTML(def(c!), c, 0, `data-do="label" data-id="${c!.id}" data-v="${c!.v}"`, "", b.isNew[k]))).join("")}</div>`;
/** an Epic or a Legendary: the lights go down for it */
export const isBig = (c: Copy) => def(c).r >= 3;
/** the two lines on the screen of the printer */
export const lcd = (small: string, big: string, bad = false) => `<small class="${bad ? "bad" : ""}">${small}</small><b>${big}</b>`;
/** what it says about the label that came out last */
function lcdOf(b: Batch) {
  const c = b.labels[b.out - 1]!, isNew = b.isNew[b.out - 1], n = `Label ${b.out} of ${b.labels.length}`;
  if (isSpecial(c.v)) return lcd("Print error", "This one is special", true);
  return lcd(c.v === TWIN ? "Both sides match. Nice find!" : isNew ? "New for your book" : "You have it. It goes to your spares.", isBig(c) ? `${RAR[def(c).r].n}!` : n);
}
/** how much of the next label is out before it is printed, 0 to 1: on the first open one looks out of the printer */
export const startPart = () => intro() && !S.batch ? .48 : 0;
/** the first open. what is on the label isn't known yet: the server prints it with the first tap */
const firstOpen = () => `${idlePrinter("Your first labels")}<div class="way" aria-hidden="true"><div class="out half"><div class="one">${emptyLabel(S.lastDay)}</div></div><i class="edge"></i></div>
 <div class="after"><h1>Your first ${BATCH_SIZE} labels</h1><p class="sub">All random. Print them and see what you get.</p></div>${foot(`<button class="pri" data-do="print">Print the first label</button><button class="link mid old" data-do="toSignIn">I already have a book</button>`)}`;
/** print one label, or the rest of the batch */
const printBtns = (one: string) => `<div class="bt pr"><button data-do="printAll">Print all</button><button class="pri" data-do="print">${one}</button></div>`;
/** the strip as it hangs out of the printer, lying still. strip.ts moves it */
function strip(b: Batch) {
  const n = b.labels.length, left = n - b.out, c = b.out ? b.labels[b.out - 1] : null, big = !!c && onPrinter && isBig(c), odd = !!c && isSpecial(c.v);
  return `<div class="roll t${c ? def(c).r : 0} ${c && onPrinter && (def(c).r > 1 || odd) ? "lit" : ""}" data-do="hurry"><div class="lights" style="opacity:${big ? 1 : 0}"></div>
 <div class="mach scr"><div class="lcd" role="status">${c ? lcdOf(b) : lcd("Ready to print", plural(n, "label"))}</div><div class="mt"><i class="${odd ? "r" : ""}"></i><i class="y"></i></div><div class="slot"></div></div>
 <div class="way"><div class="out">${b.labels.slice(0, b.out).map((x, k) => `<div class="one ${big && k === b.out - 1 ? "tilt" : ""}">${labelHTML(x!, "", S.lastDay)}</div>`).join("")}</div><i class="edge"></i></div></div>
 <div class="foot dock">${stripAuto() ? `<div class="bt pr busy"><button data-do="printAll" disabled>Printing all</button></div>`
    : left ? printBtns(!c ? "Print" : left === 1 ? "Print the last label" : "Print the next label") : `<button class="pri" data-do="tear">Tear it off</button>`}</div>`;
}
function print() {
  const b = S.batch;
  if (intro() && !b) return firstOpen();
  if (!b || (!printing() && !onPrinter)) {
    // nothing on the printer: what the last batch gave, and what comes next
    const bs = !b ? [] : run[0]?.no === b.no ? run : [b], sp = spareCount();
    const all = bs.reduce((a, x) => a + x.labels.length, 0), fresh = bs.reduce((a, x) => a + x.isNew.filter(Boolean).length, 0);
    const got = b ? `<h1>${bs.length > 1 ? `${bs.length} batches` : "Batch"} printed</h1><p class="sub">${[[fresh, "new label"] as const, [all - fresh, "spare"] as const].filter(([n]) => n).map(([n, t]) => plural(n, t)).join(", ")}</p>
 ${b.labels.some(c => isSpecial(c!.v)) ? `<p class="find">${savedLink("One is special. Saved in Specials")}</p>` : ""}${gotLabels(bs)}`
      : `<h1>${S.waiting > 1 ? "Your batches" : "Today's batch"}</h1><p class="sub">${BATCH_SIZE} random labels${S.waiting > 1 ? " in each" : ""}, in any order</p>`;
    return `${idlePrinter()}<div class="after">${got}</div>${foot(S.waiting
      ? printBtns(b ? "Print the next batch" : "Print")
      : `<div class="bt">${sp
        ? `<button data-tab="book">Open book</button><button class="pri" data-tab="swap">Swap spares</button>`
        : `<button data-tab="swap">Swap spares</button><button class="pri" data-tab="book">Open book</button>`}</div>`)}`;
  }
  track(b);
  return strip(b);
}

export type Filter = "all" | "missing" | "spares";
let filter: Filter = "all";
export function setFilter(f: Filter) { filter = f; render(); }
/** the set the book is open at. null = the shelf with all of them */
let page: number | null = null;
export const bookPage = () => page;
/** opens the book at a set, always with all its labels, or at the shelf */
export function setPage(set: number | null) { page = set; filter = "all"; }
const shelf = () => `<h1>Your book</h1><div class="yl"></div><div class="rw tot"><small>${plural(SETS.length, "collection")}</small><b>${owned()} of ${LABELS.length} labels</b></div>
 <div class="shelf">${SETS.map((s, k) => `<button data-do="openBook" data-s="${k}">${coverHTML(k)}<span class="rw"><b>${s.short}</b><em>${tally(k)}</em></span>${bar(k)}</button>`).join("")}</div>${S.starter && S.waiting ? foot(`<p class="left"><b>${plural(S.waiting, "batch", "batches")} left to print</b></p><button class="pri" data-do="printFirst">Print the next batch</button>`) : ""}`;
function book() {
  if (page === null) return shelf();
  const set = page, labels = labelsOf(set), miss = labels.length - owned(set), sp = spareCount(set);
  const chip = (f: Filter, t: string) => `<button data-do="filter" data-f="${f}" aria-pressed="${filter === f}">${t}</button>`;
  const secs = [4, 3, 2, 1, 0].map(r => {
    const all = labels.filter(l => l.r === r), ls = all.filter(l => filter === "all" || (filter === "missing" ? !count(l.id) : spareOf(l.id) > 0));
    return ls.length ? `<div class="sh"><i style="background:${RAR[r].c}"></i><b>${RAR[r].n}</b><span>${all.filter(l => count(l.id)).length} of ${all.length}</span></div>
 <div class="gr">${ls.map(l => miniHTML(l, bookCopy(l.id), spareOf(l.id), `data-do="label" data-id="${l.id}"`)).join("")}</div>` : "";
  }).join("");
  return `<div class="bh">${backBtn("bookBack")}<h1>${SETS[set].n}</h1>${pill(set)}</div>${bar(set)}<div class="chips">${chip("all", "All")}${chip("missing", "Missing " + miss)}${chip("spares", "Spares " + sp)}</div>${filter === "spares" && sp && canReprint() ? `<button class="mt1" data-do="toReprint">Reprint into a better label</button>` : ""}
 ${secs || `<p class="empty">${filter === "missing" ? "Nothing missing. You finished the set!" : "No spares yet. Print a few more batches."}</p>`}`;
}

// ---- swap ----
/** the deal you can say yes to. (one they already said yes to is S.asked) */
export let deal: Deal | null = null;
/** someone's offer that still needs a label from you */
export let wanted: Omit<Deal, "give"> | null = null;
export function setDeal(d: typeof deal) { deal = d; wanted = null; }
export function setWanted(w: typeof wanted) { wanted = w; deal = null; }

/** a QR code as a picture. label = what it is, for a screen reader */
export function qrSvg(text: string, label: string) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(); let p = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p += `M${x} ${y}h1v1h-1z`;
  return `<svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="${label}"><path fill="#001e60" d="${p}"/></svg>`;
}
const qr = (code: string) => `${qrSvg(qrText(code), "Swap code")}<code>${spell(code)}</code>`;
const scanBtn = (t: string, pri = true) => `<button class="${pri ? "pri" : ""}" data-do="scan">${CAM}${t}</button>`;
const head = (t: string) => `<h1>${t}</h1><div class="yl"></div>`;
const offering = (c: Copy, small: string, extra = "") => `<div class="cd off"><small>${small}</small><div class="or"><div class="ol">${labelHTML(c, "sm")}</div><div><h3 class="cap">${isSpecial(c.v) ? copyName(c) : def(c).n}</h3><p>${RAR[def(c).r].n}${c.v === TWIN ? " · Twin" : ""}${extra}</p>`;

function swap() {
  const d = S.asked ?? deal;
  if (d) {
    const yes = !!S.asked, who = esc(d.name), special = isSpecial(d.get.v), left = isSpecial(d.give.v) ? countOf(d.give) - 1 : count(d.give.id) - 1, has = held(d.get.id) > 0;
    return `${head("Good deal?")}<div class="cd dl"><div class="dh"><small>You give</small><span class="tg">${left} left after this</span></div>${labelHTML(d.give, "md")}</div>
 <div class="sw">${ARROWS}</div><div class="cd dl"><div class="dh"><small>${who} gives</small><span class="tg ${has && !special ? "" : "g"}">${special ? "A special one" : has ? "You already have it" : "New for your book"}</span></div>${labelHTML(d.get, "md", S.lastDay)}</div>
 <p class="wt">${yes ? `<b>✓ ${who} said yes.</b> Waiting for you.` : `${who} confirms after you.`}</p>
 ${foot(`<div class="bt"><button data-do="noDeal">No thanks</button><button class="pri" data-do="yesDeal">${yes ? "Swap" : "Yes, swap"}</button></div>`)}`;
  }
  if (S.pending) {
    const p = S.pending, who = esc(p.name);
    return `${head("You said yes")}${offering(p.get, "You'll get", ` · from ${who}`)}</div></div></div>
 <div class="cd qc"><small>Waiting for ${who}</small><p>The deal is on ${who}'s phone now. Your label moves when ${who} confirms.</p></div><button class="link mid" data-do="cancelSwap">Cancel this swap</button>`;
  }
  const o = S.offer;
  if (o && !wanted) return `${head("Swap with a coworker")}${offering(o, "You're offering", ` · ${SETS[setOf(o.id)].n}${isSpecial(o.v) ? "" : ` · ${plural(spareOf(o.id), "spare")}`}`)}<button class="link" data-do="unoffer">Change label</button></div></div></div>
 <div class="cd qc"><small>Let them scan this</small><p>They pick a label and say yes. Then you see the deal here.</p>${qr(o.code)}</div>${foot(scanBtn("Scan their code", false))}`;

  const sp = spares();
  const grid = sp.length ? SETS.map((s, k) => {
    const cs = sp.filter(c => setOf(c.id) === k);
    return cs.length ? `<div class="sh"><b>${s.n}</b><span>${plural(spareCount(k), "spare")}</span></div><div class="gr">${cs.map(c => miniHTML(labelOf(c.id)!, c, c.n, `data-do="offer" data-id="${c.id}" data-v="${c.v}"`)).join("")}</div>` : "";
  }).join("")
    : `<p class="empty">You have no spares yet. When you print a label you already have, it shows up here.</p>`;
  if (wanted) return `${head(`${esc(wanted.name)} offers`)}${offering(wanted.get, "You'd get", held(wanted.get.id) ? " · you already have it" : " · new for your book")}</div></div></div>
 <h3 class="mt0">Which spare do you give?</h3>${grid}${foot(`<button data-do="noDeal">No thanks</button>`)}`;
  return `${head("Swap with a coworker")}<p class="lead">Pick a spare to offer, or scan a coworker's code to see what they offer.</p>${grid}${foot(scanBtn("Scan their code", !sp.length))}`;
}

const DRAW: Record<Tab, () => string> = { home, print, book, reprint: reprintView, swap };
const TITLE: Record<Tab, string> = { home: APP_NAME, print: "Print", book: "Book", reprint: "Reprint", swap: "Swap" };
export function render() {
  // a label on its way out is not disturbed: strip.ts draws it before and after
  if (tab !== "print" || !stripMoves()) { $(tab).innerHTML = DRAW[tab](); shine($(tab)); }
  $("title").textContent = intro() ? TITLE.home : TITLE[tab];
  // the first open has no menu and no tabs
  document.body.classList.toggle("intro", intro());
  $("fresh").hidden = !S.freshFind;
  $("printN").hidden = !S.waiting; $("printN").textContent = String(S.waiting);
}
