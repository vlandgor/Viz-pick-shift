// Redraws every view from the game state. Cheap enough to run after every action.
import { ANIMALS, CATALOG, DEPTS, DONE_EXTRA_X, DONE_X, PACKS, PROD, RAR, SET_BONUS, SHIFTS, UPG } from "../config/data";
import { $, money } from "../core/util";
import { S, SLOTS, TRUCK, canCollect, canKeep, colX, current, packCost, priceOf, regOf } from "../game/game";
import { codeSVG, labelHTML, miniHTML } from "../render/label";
import { layout } from "./layout";

const pct = (d: number) => Math.round((S.idx[d] - 1) * 100);
const arrow = (d: number) => (d >= 0 ? "▲" : "▼") + " " + Math.abs(d) + "%";

export function render() {
  const l = current();
  if (l && l.animal >= 0) S.found[l.animal] = 1;
  const lay = layout();

  // header, task bar, progress
  $("sShift").textContent = `${S.shift}/${SHIFTS}`; $("sCash").textContent = money(S.cash);
  $("play").classList.toggle("ordering", S.phase === "order");
  $("phase").textContent = S.phase === "order" ? "End of shift " + S.shift
    : l && l.src && !S.shelf.includes(l) ? "Morning delivery: " + l.src
    : S.phase === "review" ? "Backroom check, oldest first" : S.phase === "truck" ? "Truck unload" : "Shift over";
  const qn = S.phase === "review" ? S.queue.length : S.phase === "truck" ? S.truck.length : 0;
  $("phaseR").textContent = qn ? `Case ${S.i + 1} of ${qn}` : S.phase === "order" ? "Pick tomorrow's delivery" : "";
  $("prog").style.width = qn ? ((S.i + 1) / qn * 100) + "%" : "100%";
  document.body.className = "lay-" + lay; $("layBtn").textContent = "Backroom · Layout " + lay.toUpperCase();

  // the case in hand
  $("cur").innerHTML = l ? labelHTML(l) + (() => {
    const d = pct(l.dept.id);
    return `<div class="stick ${d >= 0 ? "up" : "down"}">${money(priceOf(l))}<small>${arrow(d)} vs regular</small></div>`;
  })() : "";
  const rest = S.phase === "review" ? [...S.queue.slice(S.i + 1), ...S.truck] : S.phase === "truck" ? S.truck.slice(S.i + 1) : [];
  $("upnext").innerHTML = rest.length
    ? rest.slice(0, 5).map(x => `<div class="nx">${miniHTML(x)}</div>`).join("") + (rest.length > 5 ? `<p>+${rest.length - 5}</p>` : "")
    : "<p>Last one this shift.</p>";

  if (l) {
    const p = priceOf(l), d = pct(l.dept.id), trend = S.idx[l.dept.id] - S.last[l.dept.id];
    const isNew = !S.shelf.includes(l), full = !canKeep(l), exp = !isNew && l.left <= 1;
    const warn = exp ? "Expires tonight. Keep it and it's gone." : full ? "Shelf is full. Sell this one."
      : isNew ? `Keep shelves it (${S.shelf.length}/${SLOTS()} used).` : "Keep leaves it on the shelf.";
    $("panel").innerHTML = `<div class="pr"><span class="price">${money(p)}</span>
   <span class="delta ${d >= 0 ? "up" : "down"}">${arrow(d)}</span><span class="vs">vs ${money(regOf(l))}</span></div>
   <div class="chips">${canCollect(l) ? `<span class="hot">${S.book[l.name] ? "Upgrade for" : "New for"} ${l.dept.n} set</span>` : `<span class="hot">Extra · collector ${colX(l)}×</span>`}<span>Dept <b>${l.dept.id} ${l.dept.n}</b> ${trend >= 0 ? "rising" : "falling"}</span>
   <span>Expires <b>${l.left <= 1 ? "tonight" : "in " + l.left + " shifts"}</b></span>${l.src ? `<span>From <b>${l.src}</b></span>` : ""}<span>Shelf ${S.shelf.length}/${SLOTS()}</span></div>
   <div class="note${exp || full ? " warn" : ""}">${warn}</div>
   ${canCollect(l) ? `<button class="collect" data-act="collect">Collect into ${l.dept.n} set</button>` : ""}<div class="btns"><button class="sell" data-act="sell">${lay === "b" ? "← Sell" : "Sell"}</button><button data-act="keep" ${full ? "disabled" : ""}>${lay === "b" ? "Keep →" : "Keep"}</button></div><div class="swipehint">or swipe the label</div>`;
  } else $("panel").innerHTML = "";
  $("ticker").textContent = S.news;

  // shelf
  const slots: string[] = [];
  for (let k = 0; k < SLOTS(); k++) { const x = S.shelf[k]; slots.push(`<div class="slot">${x ? miniHTML(x, x === l) : "empty"}</div>`); }
  $("shelf").innerHTML = slots.join("");

  // market
  $("mkt").innerHTML = DEPTS.map(d => {
    const pc = pct(d.id), w = Math.min(50, Math.abs(pc) / 2.4);
    return `<div class="mrow"><span>${d.id} · ${d.n}</span><div class="track"><b style="${pc >= 0 ? "left:50%" : "right:50%"};width:${w}%;background:var(${pc >= 0 ? "--up" : "--down"})"></b></div><span class="delta ${pc >= 0 ? "up" : "down"}" style="font-size:14px">${pc >= 0 ? "+" : ""}${pc}%</span></div>`;
  }).join("");
  $("news").textContent = S.news;
  $("log").innerHTML = S.log.map(t => `<li>${t}</li>`).join("") || "<li>Nothing yet.</li>";

  // book
  $("sets").innerHTML = DEPTS.map((d, di) => {
    const ps = CATALOG[di], got = ps.filter(([n]) => S.book[n]).length, done = got === ps.length;
    return `<div class="box set${done ? " done" : ""}"><div class="sethead"><b>${d.n}</b><span>${done ? "Complete · sells " + DONE_X + "×, extras " + DONE_EXTRA_X + "×" : got + " of " + ps.length + " · bonus " + money(SET_BONUS)}</span></div>
  <span class="bar"><i style="width:${got / ps.length * 100}%"></i></span>
  <div class="cards">${ps.map(([n]) => { const b = S.book[n]; return `<div class="card">${b ? miniHTML(b) : `<div class="miss">${n}</div>`}</div>`; }).join("")}</div></div>`;
  }).join("");
  $("dex").innerHTML = ANIMALS.map((a, k) => `<figure class="${S.found[k] ? "" : "no"}"><div>${codeSVG({ animal: k, ri: 4, seed: 1 })}</div>${S.found[k] ? a.n : "???"}</figure>`).join("");
  $("odds").innerHTML = RAR.map(r => `<div><i style="background:${r.c}"></i>${r.n}<span>${r.w}% · ×${r.m}</span></div>`).join("");
  $("best").textContent = "$" + S.best;

  // end of shift: delivery order and upgrades
  $("earned").textContent = money(S.earned);
  $("offers").innerHTML = PACKS.map((pk, k) => {
    const lock = S.earned < pk.un;
    return `<div class="pack${lock ? " locked" : ""}" style="--r:${pk.col}"><div class="sheet"><i></i><i></i><i></i></div><div class="oinfo"><b>${pk.n}</b>
  <span>${pk.k} labels · values ×${pk.m}${pk.min ? " · " + RAR[pk.min].n + " or better" : ""}</span>
  ${lock ? `<span class="bar"><i style="width:${Math.min(100, S.earned / pk.un * 100)}%"></i></span><span>Unlocks at ${money(pk.un)} earned</span>`
    : `<button class="sell" data-buy="${k}" ${S.cash < packCost(pk) || S.phase !== "order" ? "disabled" : ""}>Order for ${money(packCost(pk))}</button>`}</div></div>`;
  }).join("");
  $("upgs").innerHTML = UPG.map((u, k) => {
    const lv = S.up[u.k], c = u.c[lv];
    return `<div class="upg"><div><b>${u.n}</b> <span class="lv">${"●".repeat(lv)}${"○".repeat(u.c.length - lv)}</span><span>${u.d}</span></div>
  <button data-up="${k}" ${c === undefined || S.cash < c || S.phase === "done" ? "disabled" : ""}>${c === undefined ? "Max" : money(c)}</button></div>`;
  }).join("");
  $("deptpick").innerHTML = [{ n: "Any dept" }, ...DEPTS].map((d, k) => `<button data-dept="${k - 1}" aria-pressed="${S.packDept === k - 1}">${d.n}</button>`).join("")
    + `<span>${S.packDept >= 0 ? "Only " + DEPTS[S.packDept].n + " labels, +25% price" : "Labels from any department"}</span>`;
  $("truckInfo").textContent = `${TRUCK()} random labels · values ×1 · free`;

  // tab bar hints
  const hot = DEPTS.reduce((a, d) => S.idx[d.id] > S.idx[a.id] ? d : a);
  $("nPlay").textContent = S.phase === "truck" ? "truck" : S.phase === "review" ? "shelf check" : S.phase === "order" ? "order" : "done";
  $("nShelf").textContent = `${S.shelf.length}/${SLOTS()}`;
  $("nMkt").textContent = `${hot.n} ▲`;
  $("nCodes").textContent = `${Object.keys(S.book).length}/${PROD.length}`;
}
