// Redraws the game from its state. Cheap enough to run after every action.
import { ART, DEPTS, DONE_EXTRA_X, PACKS, RAR, SETS, SET_BONUS, TIERS, UPG } from "../config/data";
import type { Label, TierDef } from "../core/types";
import { $, dollars, money } from "../core/util";
import {
  S, SLOTS, TRUCK, canCollect, bonuses, canExpand, canKeep, claimable, colX, current, goalMet, goalText, goalValue, goalsMet,
  nextTier, packCost, packOpen, replacedValue, setDone, setOf, marketX, priceOf, rarityX, taskText, tier, upCap,
} from "../game/game";
import { artSVG, cardHTML, labelHTML, shelfMiniHTML } from "../render/label";
import { onCurrent } from "./fx";
import { rosaSVG } from "./manager";
import { panelHooks, show, view } from "./screens";
import { soundOn } from "./sound";

const pct = (d: number) => Math.round((S.idx[d] - 1) * 100);
const updn = (d: number) => d >= 0 ? "up" : "down";
const pctTxt = (d: number) => (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(d) + "%";
const xTxt = (x: number) => "×" + (Number.isInteger(x) ? x : x.toFixed(2).replace(/0$/, ""));

/** the price, step by step: regular, market change, rarity, then any bonuses */
function calcSteps(l: Label): [string, string, string][] {
  const d = Math.round((marketX(l) - 1) * 100);
  return [[money(l.base), "Regular", ""], [pctTxt(d), "Market", updn(d)], [xTxt(rarityX(l)), RAR[l.ri].n, ""],
    ...bonuses(l).map(([n, x]) => [xTxt(x), n, "bonus"] as [string, string, string])];
}
const expires = (left: number) => left <= 1 ? "tonight" : "in " + left + " shifts";
/** price direction for the sticker: ▲▲ / ▲ / – / ▼ / ▼▼ from the label's market change */
function arrows(l: Label) {
  const m = marketX(l);
  return m >= 1.2 ? ["up", "▲▲"] : m >= 1.03 ? ["up", "▲"] : m <= 0.8 ? ["down", "▼▼"] : m <= 0.97 ? ["down", "▼"] : ["flat", "–"];
}
/** the shelf life left, as a bar of segments that drains */
function lifeBar(left: number) {
  const n = Math.max(4, Math.min(8, left)), c = left <= 1 ? "bad" : left === 2 ? "low" : "ok";
  return `<span class="life ${c}" title="Expires ${expires(left)}">${Array.from({ length: n }, (_, k) => `<i class="${k < left ? "f" : ""}"></i>`).join("")}</span>`;
}
/** a sparkline of a department's price index over the last few shifts */
function spark(v: number[]) {
  if (v.length < 2) v = [v[0] ?? 1, v[0] ?? 1];
  const lo = Math.min(...v, 0.9), hi = Math.max(...v, 1.1), w = 100, h = 28;
  const pts = v.map((x, k) => `${(k / (v.length - 1) * w).toFixed(1)},${(h - (x - lo) / (hi - lo) * h).toFixed(1)}`).join(" ");
  const y1 = (h - (1 - lo) / (hi - lo) * h).toFixed(1);
  return `<svg class="spark" viewBox="-2 -2 104 32" preserveAspectRatio="none"><line x1="0" x2="100" y1="${y1}" y2="${y1}"/><polyline points="${pts}"/></svg>`;
}
/** which label has had its case opened already, so a redraw doesn't replay the reveal */
let revealed = -1;
export const markRevealed = (id: number) => { revealed = id; };
/** the first tier that opens a thing, for "Unlocks at Grocery" */
const tierWhere = (f: (t: TierDef) => boolean) => TIERS.find(f)?.n ?? "a later store";
const lockSVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;

/** the goals toward the next tier, with progress bars and the Expand button */
function goalsHTML(t: TierDef) {
  const rows = t.req.map(g => {
    const v = goalValue(g), done = goalMet(g), f = Math.min(1, v / g.n);
    const num = g.k === "earned" ? `${dollars(Math.min(v, g.n))} / ${dollars(g.n)}` : `${Math.min(v, g.n)} / ${g.n}`;
    return `<li class="${done ? "done" : ""}"><div><span>${goalText(g)}</span><em>${done ? "Done" : num}</em></div><span class="bar"><i style="width:${f * 100}%"></i></span></li>`;
  }).join("");
  const met = goalsMet();
  const btn = !t.ready ? `<button disabled>Coming soon</button>`
    : `<button class="sell" data-expand ${canExpand() ? "" : "disabled"}>${met && S.cash < t.cost ? `Save ${dollars(t.cost)}` : `Expand · ${dollars(t.cost)}`}</button>`;
  return `<ul class="goals">${rows}</ul><div class="expand"><span>${met ? (t.ready ? (S.cash >= t.cost ? "All goals done!" : `Need ${dollars(t.cost - S.cash)} more cash`) : "All goals done. This store comes in the next update.") : `Then pay ${dollars(t.cost)} to expand`}</span>${btn}</div>`;
}

// the Market tab gets a dot when a demand spike or slump hasn't been looked at yet
let seenNews = "";
/** which page of the book is open */
let bookPage = 0;
export function openBookPage(p: number) { bookPage = p; render(); }
panelHooks.opened = v => { if (v === "marketV") seenNews = S.news; render(); };

export function render() {
  const l = current();

  // top panel: store and shift, cash, then the goal bar toward the next store
  $("sStore").textContent = tier().n;
  $("sShift").textContent = `Shift ${S.shift}`;
  $("storeBtn").classList.toggle("ready", canExpand());
  $("sCash").textContent = money(S.cash);
  const nt0 = nextTier();
  const gf = nt0 ? nt0.req.reduce((a, g) => a + Math.min(1, goalValue(g) / g.n), 0) / nt0.req.length : 1;
  $("goalFill").style.width = gf * 100 + "%";
  $("goalBar").classList.toggle("ready", goalsMet());
  $("goalBar").title = nt0 ? `Next store: ${nt0.n}, ${Math.round(gf * 100)}% of goals` : "Top store";
  $("play").classList.toggle("ordering", S.phase === "order");
  if (S.phase === "order") $("bubble").classList.remove("on");

  // the backroom: shelves of small labels. glowing = rare, wobbling with a "!" = last shift
  const rows: string[] = [];
  for (let k = 0; k < SLOTS(); k += 4) {
    let row = "";
    for (let j = k; j < Math.min(k + 4, SLOTS()); j++) {
      const x = S.shelf[j];
      row += x ? `<button class="slot${x === l ? " cur" : ""}${x.ri >= 3 || x.art >= 0 ? " glow" : ""}${x.left <= 1 ? " bad" : ""}" data-id="${x.id}" aria-label="${x.name}, ${RAR[x.ri].n}, ${money(priceOf(x))}">${shelfMiniHTML(x)}</button>`
        : `<span class="slot empty"></span>`;
    }
    rows.push(`<div class="srow">${row}</div>`);
  }
  $("shelves").innerHTML = rows.join("");
  $("brN").textContent = `${S.shelf.length}/${SLOTS()}`;
  $("backroom").classList.toggle("full", S.shelf.length >= SLOTS());

  // the label in hand. a new case from the truck opens first (shake, flip, glow)
  const prev = $("cur").dataset.id;
  const fresh = !!l && !S.shelf.includes(l) && l.id !== revealed;
  if (!l) { $("cur").innerHTML = ""; $("cur").dataset.id = ""; }
  else if (prev !== String(l.id)) {
    $("cur").innerHTML = cardHTML(l, fresh); $("cur").dataset.id = String(l.id);
    // restart the reveal timing (sticker and shelf life appear once the case is open)
    ["stage", "deal"].forEach(id => { $(id).classList.remove("unboxing"); if (fresh) { void $(id).offsetWidth; $(id).classList.add("unboxing"); } });
    if (fresh) revealed = l.id;
    onCurrent(l, fresh);
  }
  else { const c = $("cur").querySelector<HTMLElement>(".card"); if (c) c.style.transform = ""; }

  // the price sticker on the card: the price and an arrow for the market
  if (l) {
    const [dir, ar] = arrows(l);
    $("sticker").innerHTML = `<b>${money(priceOf(l))}</b><span class="${dir}">${ar}</span>`;
    $("sticker").className = "sticker " + dir;
  }
  $("sticker").hidden = !l;

  // under it: how long it lasts, one short flag, then Sell and Keep (or Collect)
  if (l) {
    const isNew = !S.shelf.includes(l), full = !canKeep(l), exp = !isNew && l.left <= 1;
    const col = canCollect(l);
    const flag = col ? (S.book[l.art] ? `<span class="hot">★ Better than your ${RAR[S.book[l.art].ri].n}</span>`
        : `<span class="hot">★ New for your book</span>`)
      : exp ? `<span class="warn">Expires tonight</span>` : full ? `<span class="warn">Shelf full</span>`
      : l.art >= 0 ? `<span class="hot">Collector pays ${colX(l)}×</span>` : "";
    $("dealInfo").innerHTML = `<div class="meta"><span class="hg" aria-hidden="true">⏳</span>${lifeBar(l.left)}${flag}</div>`;
    $("panel").innerHTML = `<button class="sell" data-act="sell">Sell</button>${col
      ? `<button class="collect" data-act="collect">Collect</button>`
      : `<button data-act="keep" ${full ? "disabled" : ""}>Keep</button>`}`;
  } else $("panel").innerHTML = $("dealInfo").innerHTML = "";
  $("deal").hidden = !l;

  // the dock: the shelf check or the truck, with a box for every case still to go
  {
    const review = S.phase === "review", list = review ? S.queue : S.truck, left = Math.max(0, list.length - S.i);
    const shown = Math.min(left, 10);
    const icon = review ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16M20 4v16M4 9h16M4 15h16"/></svg>`
      : `<svg viewBox="0 0 32 22" aria-hidden="true"><rect x="1" y="2" width="19" height="14" rx="2"/><path d="M20 7h6l4 5v4H20z"/><circle cx="7" cy="18" r="3"/><circle cx="24" cy="18" r="3"/></svg>`;
    $("truckRow").innerHTML = `<span class="ticon ${review ? "rv" : ""}">${icon}</span><span class="tinfo"><b>${review ? "Shelf check" : l && l.src ? l.src : "Truck"}</b><em>${left} ${left === 1 ? "case" : "cases"} left</em></span>
  <span class="boxes">${Array.from({ length: shown }, (_, k) => `<i class="${k === 0 ? "open" : ""}"></i>`).join("")}${left > shown ? `<em>+${left - shown}</em>` : ""}</span>`;
  }
  $("mgrFace").innerHTML ||= rosaSVG;
  const cl = claimable();
  $("mgrBadge").hidden = !cl; $("mgrBadge").textContent = String(cl);

  // label details panel
  if (l) {
    const p = priceOf(l), d = pct(l.dept.id), trend = S.idx[l.dept.id] - S.last[l.dept.id];
    const row = (k: string, v: string) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    $("info").innerHTML = `<div class="full">${labelHTML(l)}</div><dl class="facts">
  ${row("Regular price", money(l.base))}
  ${row("Market", `<span class="delta ${updn(d)}">${pctTxt(d)}</span>, ${trend >= 0 ? "rising" : "falling"}`)}
  ${row("Rarity", `${RAR[l.ri].n} ×${rarityX(l)}`)}${bonuses(l).map(([n, x]) => row(n, "×" + x)).join("")}
  ${row("Sell price", `<b>${money(p)}</b>`)}${row("Department", l.dept.id + " · " + l.dept.n)}
  ${row("Expires", expires(l.left))}${row("Shelf", `${S.shelf.length} of ${SLOTS()} used${S.shelf.includes(l) ? ", this one is on it" : ""}`)}
  ${l.art >= 0 ? row("Collection", `${ART[l.art].n} · ${setOf(l.art).n} page · ${canCollect(l) ? (S.book[l.art] ? "better than your copy" : "new") : `extra, sells ${colX(l)}×`}`) : ""}
  ${replacedValue(l) ? row("Your old copy", `sells for ${money(replacedValue(l))}`) : ""}
  ${l.src ? row("From", l.src) : ""}</dl>`;
  } else {
    $("info").innerHTML = `<p class="sub">No case in hand.</p>`;
    if (view() === "infoV") show("play");
  }

  // market: the tab opens at Grocery
  const mOpen = tier().market;
  $("mktLock").hidden = mOpen;
  $("mktLock").querySelector("b")!.textContent = "Opens at " + tierWhere(t => t.market);
  document.querySelectorAll<HTMLElement>("[data-mkt]").forEach(e => e.hidden = !mOpen);
  $("mkt").innerHTML = DEPTS.map(d => {
    const pc = pct(d.id);
    return `<div class="mrow"><span>${d.n}</span>${spark([...(S.hist[d.id] ?? []), S.idx[d.id]])}<span class="delta ${updn(pc)}">${pc >= 0 ? "+" : ""}${pc}%</span></div>`;
  }).join("");
  // the price math for the label in hand
  $("lblCalc").innerHTML = l ? `<div class="lchead"><b>${l.name}</b><span>${RAR[l.ri].n}</span></div>
   <div class="calc">${calcSteps(l).map(([v, k, c]) => `<span${c ? ` class="${c}"` : ""}><b>${v}</b>${k}</span>`).join("")}</div>
   <div class="lcsum"><span>Sell price</span><b>${money(priceOf(l))}</b></div>` : `<p class="sub">No case in hand.</p>`;
  $("news").textContent = S.news;
  $("log").innerHTML = S.log.map(t => `<li>${t}</li>`).join("") || "<li>Nothing yet.</li>";

  // book: page tabs, then the open page's cards (silhouettes for the ones still missing)
  if (bookPage >= SETS.length) bookPage = 0;
  $("pagetabs").innerHTML = SETS.map((st, si) => {
    const got = ART.filter((a, k) => a.set === si && S.book[k]).length;
    return `<button role="tab" data-page="${si}" aria-selected="${si === bookPage}">${st.n}<em>${got}/${st.items.length}</em></button>`;
  }).join("");
  {
    const st = SETS[bookPage], cards = ART.map((a, k) => [a, k] as const).filter(([a]) => a.set === bookPage);
    const got = cards.filter(([, k]) => S.book[k]).length, done = setDone(st);
    $("page").className = "box page" + (done ? " done" : "");
    $("page").innerHTML = `<div class="sethead"><b>${st.n}</b><span>${done ? `Complete · extras sell ${DONE_EXTRA_X}×` : `${got} of ${cards.length} · bonus ${dollars(SET_BONUS)}`}</span></div>
  <span class="bar"><i style="width:${got / cards.length * 100}%"></i></span>
  <div class="cards">${cards.map(([a, k]) => { const b = S.book[k];
    return `<figure class="bk${b ? "" : " no"}" style="--r:${b ? RAR[b.ri].c : "transparent"}"><div>${artSVG(k, b ? b.ri : 0, "", !b)}</div><figcaption><b>${a.n}</b><span>${b ? RAR[b.ri].n : "Not found"}</span></figcaption></figure>`;
  }).join("")}</div>`;
  }
  $("odds").innerHTML = RAR.map(r => `<div><i style="background:${r.c}"></i>${r.n}<span>${r.w}% · ×${r.m}</span></div>`).join("");

  // the manager's tasks (her panel, and a copy on the end of shift screen)
  const taskRows = S.tasks.map((t, k) => {
    const num = t.k === "earn" ? `${dollars(t.got)} / ${dollars(t.n)}` : t.k === "fresh" || t.k === "bigSale" ? "" : `${t.got} / ${t.n}`;
    return `<div class="taskrow${t.done ? " done" : ""}"><span class="tick" aria-hidden="true">${t.done ? "✓" : ""}</span>
  <div class="oinfo"><b>${taskText(t)}</b><span>${t.paid ? "Paid" : t.done ? "Done!" : num || "Not yet"}</span></div>
  ${t.done && !t.paid ? `<button class="collect" data-claim="${k}">Claim ${dollars(t.r)}</button>` : `<span class="rw${t.paid ? " paid" : ""}">${dollars(t.r)}</span>`}</div>`;
  }).join("");
  $("tasks").innerHTML = taskRows;
  const nDone = S.tasks.filter(t => t.done).length;
  $("rosaSays").textContent = nDone === S.tasks.length ? "All done today. You're a star!" : cl ? "Nice work! Grab your reward." : nDone ? `${nDone} down, ${S.tasks.length - nDone} to go.` : "Here's what I need from you today.";
  $("mgrBig").innerHTML ||= rosaSVG;
  $("recap").innerHTML = S.phase === "order" ? `<h3>Rosa's tasks <span>${nDone} of ${S.tasks.length} done</span></h3><div class="list">${taskRows}</div>` : "";

  // end of shift: next store goals, delivery order and upgrades
  $("orderT").textContent = "Plan tomorrow";
  const nt = nextTier();
  $("goals").innerHTML = nt ? `<h3>Next store: ${nt.n}</h3><div class="box gbox${goalsMet() && nt.ready ? " ready" : ""}">${goalsHTML(nt)}</div>` : "";
  $("earned").textContent = money(S.earned);
  $("truckInfo").textContent = `${TRUCK()} random labels`;
  $("deptpick").hidden = !tier().deptSheets;
  $("deptpick").innerHTML = [{ n: "Any dept" }, ...DEPTS].map((d, k) => `<button data-dept="${k - 1}" aria-pressed="${S.packDept === k - 1}">${d.n}</button>`).join("");
  $("offers").innerHTML = PACKS.map((pk, k) => {
    const lock = !packOpen(k), dept = tier().deptSheets && S.packDept >= 0;
    return `<div class="pack${lock ? " locked" : ""}" style="--r:${pk.col}"><i class="sw"></i><div class="oinfo"><b>${pk.n}</b>
  <span>${lock ? `Unlocks at ${tierWhere(t => t.packs > k)}` : `${TRUCK()} labels · ×${pk.m}${pk.min ? " · " + RAR[pk.min].n + "+" : ""}${dept ? " · " + DEPTS[S.packDept].n + " only" : ""}`}</span></div>
  ${lock ? `<span class="lock" aria-label="Locked">${lockSVG}</span>` : `<button class="sell" data-buy="${k}" ${S.cash < packCost(pk) || S.phase !== "order" ? "disabled" : ""}>${dollars(packCost(pk))}</button>`}</div>`;
  }).join("");
  $("upgs").innerHTML = UPG.map((u, k) => {
    const lv = S.up[u.k], c = u.c[lv], cap = upCap(k), maxed = lv >= u.c.length;
    // capped by the store: the next level opens at a bigger store
    const capped = !maxed && lv >= cap, where = tierWhere(t => u.cap[TIERS.indexOf(t)] > lv);
    const d = u.d.replace("{step}", String(tier().truckStep));
    return `<div class="upg${capped ? " locked" : ""}"><div class="oinfo"><b>${u.n} <span class="lv">${"●".repeat(lv)}${"○".repeat(Math.max(0, cap - lv))}</span></b><span>${capped ? (lv ? "Next level" : "Unlocks") + " at " + where : d}</span></div>
  ${capped ? `<span class="lock" aria-label="Locked">${lockSVG}</span>` : `<button data-up="${k}" ${maxed || S.cash < c ? "disabled" : ""}>${maxed ? "Max" : dollars(c)}</button>`}</div>`;
  }).join("");

  // store panel: every tier, the one you're in, and the goals toward the next
  $("tiers").innerHTML = TIERS.map((t, k) => {
    const st = k < S.tier ? "past" : k === S.tier ? "now" : k === S.tier + 1 ? "next" : "later";
    const tagTxt = st === "past" ? "Done" : st === "now" ? "You are here" : !t.ready ? "Coming soon" : st === "next" ? "Next" : "Locked";
    return `<div class="tier ${st}"><div class="th"><span class="num">${k + 1}</span><b>${t.n}</b><em>${tagTxt}</em></div>
  <p>${t.perks.join(" · ")}</p>${st === "next" ? goalsHTML(t)
    : st === "later" ? `<ul class="goals later">${t.req.map(g => `<li><div><span>${goalText(g)}</span></div></li>`).join("")}<li><div><span>Expand for ${dollars(t.cost)}</span></div></li></ul>` : ""}</div>`;
  }).join("");

  // tab bar hints
  const hot = DEPTS.reduce((a, d) => S.idx[d.id] > S.idx[a.id] ? d : a);
  $("nPlay").textContent = S.phase === "truck" ? "truck" : S.phase === "review" ? "shelf check" : "order";
  $("soundBtn").textContent = soundOn() ? "Sound: on" : "Sound: off";
  $("nMkt").textContent = mOpen ? `${hot.n} ▲` : "locked";
  $("nCodes").textContent = `${Object.keys(S.book).length}/${ART.length}`;
  $("bookN").textContent = `${Object.keys(S.book).length}/${ART.length}`;
  $("nDot").hidden = !(mOpen && /spike|slump/i.test(S.news) && S.news !== seenNews);
}
