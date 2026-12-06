// Redraws the game from its state. Cheap enough to run after every action.
import { ANIMALS, CATALOG, DEPTS, DONE_EXTRA_X, DONE_X, PACKS, PROD, RAR, SET_BONUS, SHIFTS, UPG } from "../config/data";
import type { Label } from "../core/types";
import { $, dollars, money } from "../core/util";
import { S, SLOTS, TRUCK, canCollect, bonuses, canKeep, colX, current, marketX, packCost, priceOf, rarityX } from "../game/game";
import { cardHTML, codeSVG, labelHTML, miniHTML } from "../render/label";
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

// the Market tab gets a dot when a demand spike or slump hasn't been looked at yet
let seenNews = "";
panelHooks.opened = v => { if (v === "marketV") seenNews = S.news; render(); };

export function render() {
  const l = current();
  if (l && l.animal >= 0) S.found[l.animal] = 1;

  // top panel: shift and cash, task bar, progress
  $("sShift").textContent = `${S.shift}/${SHIFTS}`;
  $("sCash").textContent = money(S.cash);
  const qn = S.phase === "review" ? S.queue.length : S.phase === "truck" ? S.truck.length : 0;
  $("prog").style.width = qn ? (S.i / qn * 100) + "%" : "100%";
  $("play").classList.toggle("ordering", S.phase === "order");
  $("phase").textContent = S.phase === "order" ? "End of shift " + S.shift
    : l && l.src && !S.shelf.includes(l) ? "Delivery: " + l.src
    : S.phase === "review" ? "Shelf check" : S.phase === "truck" ? "Truck unload" : "Shift over";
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
      : col ? `<span class="hot">${S.book[l.name] ? "Better copy for set" : "New for " + l.dept.n + " set"}</span>`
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
  ${row("Collection", canCollect(l) ? (S.book[l.name] ? "Better than your copy" : "New for the " + l.dept.n + " set") : `Extra copy, sells ${colX(l)}×`)}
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

  // market
  $("mkt").innerHTML = DEPTS.map(d => {
    const pc = pct(d.id), w = Math.min(50, Math.abs(pc) / 2.4);
    return `<div class="mrow"><span>${d.id} · ${d.n}</span><div class="track"><b style="${pc >= 0 ? "left:50%" : "right:50%"};width:${w}%;background:var(${pc >= 0 ? "--up" : "--down"})"></b></div><span class="delta ${updn(pc)}">${pc >= 0 ? "+" : ""}${pc}%</span></div>`;
  }).join("");
  $("news").textContent = S.news;
  $("log").innerHTML = S.log.map(t => `<li>${t}</li>`).join("") || "<li>Nothing yet.</li>";

  // book
  $("sets").innerHTML = DEPTS.map((d, di) => {
    const ps = CATALOG[di], got = ps.filter(([n]) => S.book[n]).length, done = got === ps.length;
    return `<div class="box set${done ? " done" : ""}"><div class="sethead"><b>${d.n}</b><span>${done ? "Complete · sells " + DONE_X + "×, extras " + DONE_EXTRA_X + "×" : got + " of " + ps.length + " · bonus " + dollars(SET_BONUS)}</span></div>
  <span class="bar"><i style="width:${got / ps.length * 100}%"></i></span>
  <div class="cards">${ps.map(([n]) => { const b = S.book[n]; return `<div class="bk">${b ? miniHTML(b) : `<div class="miss">${n}</div>`}</div>`; }).join("")}</div></div>`;
  }).join("");
  $("dex").innerHTML = ANIMALS.map((a, k) => `<figure class="${S.found[k] ? "" : "no"}"><div>${codeSVG({ animal: k, ri: 4, seed: 1 })}</div>${S.found[k] ? a.n : "???"}</figure>`).join("");
  $("odds").innerHTML = RAR.map(r => `<div><i style="background:${r.c}"></i>${r.n}<span>${r.w}% · ×${r.m}</span></div>`).join("");
  $("best").textContent = "$" + S.best;

  // end of shift: delivery order and upgrades
  $("orderT").textContent = "Plan tomorrow";
  $("earned").textContent = money(S.earned);
  $("truckInfo").textContent = `${TRUCK()} random labels`;
  $("deptpick").innerHTML = [{ n: "Any dept" }, ...DEPTS].map((d, k) => `<button data-dept="${k - 1}" aria-pressed="${S.packDept === k - 1}">${d.n}</button>`).join("");
  $("offers").innerHTML = PACKS.map((pk, k) => {
    const lock = S.earned < pk.un;
    return `<div class="pack${lock ? " locked" : ""}" style="--r:${pk.col}"><i class="sw"></i><div class="oinfo"><b>${pk.n}</b>
  <span>${lock ? `Unlocks at ${dollars(pk.un)} sales` : `${pk.k} labels · ×${pk.m}${pk.min ? " · " + RAR[pk.min].n + "+" : ""}${S.packDept >= 0 ? " · " + DEPTS[S.packDept].n + " only" : ""}`}</span></div>
  ${lock ? `<span class="lock" aria-label="Locked"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>` : `<button class="sell" data-buy="${k}" ${S.cash < packCost(pk) || S.phase !== "order" ? "disabled" : ""}>${dollars(packCost(pk))}</button>`}</div>`;
  }).join("");
  $("upgs").innerHTML = UPG.map((u, k) => {
    const lv = S.up[u.k], c = u.c[lv];
    return `<div class="upg"><div class="oinfo"><b>${u.n} <span class="lv">${"●".repeat(lv)}${"○".repeat(u.c.length - lv)}</span></b><span>${u.d}</span></div>
  <button data-up="${k}" ${c === undefined || S.cash < c || S.phase === "done" ? "disabled" : ""}>${c === undefined ? "Max" : dollars(c)}</button></div>`;
  }).join("");

  // tab bar hints
  const hot = DEPTS.reduce((a, d) => S.idx[d.id] > S.idx[a.id] ? d : a);
  $("nPlay").textContent = S.phase === "truck" ? "truck" : S.phase === "review" ? "shelf check" : S.phase === "order" ? "order" : "done";
  $("nShelf").textContent = `${S.shelf.length}/${SLOTS()}`;
  $("nMkt").textContent = `${hot.n} ▲`;
  $("nCodes").textContent = `${Object.keys(S.book).length}/${PROD.length}`;
  $("nDot").hidden = !(/spike|slump/i.test(S.news) && S.news !== seenNews);
}
