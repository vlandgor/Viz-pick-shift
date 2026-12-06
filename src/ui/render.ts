// Redraws the game from its state. Cheap enough to run after every action.
import { ART, DEPTS, DONE_EXTRA_X, PACKS, RAR, SETS, SET_BONUS, TIERS, UPG } from "../config/data";
import type { Label, TierDef } from "../core/types";
import { $, dollars, money } from "../core/util";
import {
  S, SLOTS, TRUCK, canCollect, bonuses, canExpand, canKeep, colX, current, goalMet, goalText, goalValue, goalsMet,
  nextTier, packCost, packOpen, replacedValue, setDone, setOf, marketX, priceOf, rarityX, tier, upCap,
} from "../game/game";
import { artSVG, cardHTML, labelHTML, miniHTML } from "../render/label";
import { panelHooks, show, view } from "./screens";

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

  // top panel: shift and cash, task bar, progress
  $("sStore").textContent = tier().n;
  $("sShift").textContent = `Shift ${S.shift}`;
  $("storeBtn").classList.toggle("ready", canExpand());
  $("sCash").textContent = money(S.cash);
  const qn = S.phase === "review" ? S.queue.length : S.phase === "truck" ? S.truck.length : 0;
  $("prog").style.width = qn ? (S.i / qn * 100) + "%" : "100%";
  $("play").classList.toggle("ordering", S.phase === "order");
  $("phase").textContent = S.phase === "order" ? "End of shift " + S.shift
    : l && l.src && !S.shelf.includes(l) ? "Delivery: " + l.src
    : S.phase === "review" ? "Shelf check" : "Truck unload";
  $("phaseR").textContent = qn ? `Case ${S.i + 1} of ${qn}` : S.phase === "order" ? "Order delivery" : "";

  // the label: name, rarity and the big code. tap it for the rest
  const prev = $("cur").dataset.id;
  if (!l) { $("cur").innerHTML = ""; $("cur").dataset.id = ""; }
  else if (prev !== String(l.id)) { $("cur").innerHTML = cardHTML(l); $("cur").dataset.id = String(l.id); }
  else { const c = $("cur").querySelector<HTMLElement>(".card"); if (c) c.style.transform = ""; }

  // its info: price, a few chips, the buttons
  if (l) {
    const isNew = !S.shelf.includes(l), full = !canKeep(l), exp = !isNew && l.left <= 1;
    const col = canCollect(l);
    const flag = exp && !col ? `<span class="warn">Expires tonight</span>` : full && !col ? `<span class="warn">Shelf full</span>`
      : col ? (S.book[l.art] ? `<span class="hot">Better than your ${RAR[S.book[l.art].ri].n}</span><span>Old copy sells ${money(replacedValue(l))}</span>`
        : `<span class="hot">New for ${setOf(l.art).n} page</span>`)
      : "";
    $("dealInfo").innerHTML = `<div class="pr"><small>Sell price</small><span class="price">${money(priceOf(l))}</span></div>
   <div class="calc">${calcSteps(l).map(([v, k, c]) => `<span${c ? ` class="${c}"` : ""}><b>${v}</b>${k}</span>`).join("")}</div>
   <div class="chips">${flag}${exp ? "" : `<span>${l.left} shifts left</span>`}<span>Shelf ${S.shelf.length}/${SLOTS()}</span></div>`;
    // two choices: Sell, and Keep, which becomes Collect when the label is new (or better) for the book
    $("panel").innerHTML = `<button class="sell" data-act="sell">Sell</button>${col
      ? `<button class="collect" data-act="collect">Collect</button>`
      : `<button data-act="keep" ${full ? "disabled" : ""}>Keep</button>`}`;
  } else $("panel").innerHTML = $("dealInfo").innerHTML = "";
  $("deal").hidden = !l;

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
  ${l.src ? row("From", l.src) : ""}</dl>`;
  } else {
    $("info").innerHTML = `<p class="sub">No case in hand.</p>`;
    if (view() === "infoV") show("play");
  }

  // shelf
  const slots: string[] = [];
  for (let k = 0; k < SLOTS(); k++) { const x = S.shelf[k]; slots.push(`<div class="slot">${x ? miniHTML(x, x === l) : "empty"}</div>`); }
  $("shelf").innerHTML = slots.join("");
  $("shelfN").textContent = `${S.shelf.length}/${SLOTS()}`;

  // market: the tab opens at Grocery
  const mOpen = tier().market;
  $("mktLock").hidden = mOpen;
  $("mktLock").querySelector("b")!.textContent = "Opens at " + tierWhere(t => t.market);
  document.querySelectorAll<HTMLElement>("[data-mkt]").forEach(e => e.hidden = !mOpen);
  $("mkt").innerHTML = DEPTS.map(d => {
    const pc = pct(d.id), w = Math.min(50, Math.abs(pc) / 2.4);
    return `<div class="mrow"><span>${d.id} · ${d.n}</span><div class="track"><b style="${pc >= 0 ? "left:50%" : "right:50%"};width:${w}%;background:var(${pc >= 0 ? "--up" : "--down"})"></b></div><span class="delta ${updn(pc)}">${pc >= 0 ? "+" : ""}${pc}%</span></div>`;
  }).join("");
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
  $("nShelf").textContent = `${S.shelf.length}/${SLOTS()}`;
  $("nMkt").textContent = mOpen ? `${hot.n} ▲` : "locked";
  $("nCodes").textContent = `${Object.keys(S.book).length}/${ART.length}`;
  $("bookN").textContent = `${Object.keys(S.book).length}/${ART.length}`;
  $("nDot").hidden = !(mOpen && /spike|slump/i.test(S.news) && S.news !== seenNews);
}
