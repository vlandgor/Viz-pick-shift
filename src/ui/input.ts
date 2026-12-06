// Taps, swipes and keys.
import { $ } from "../core/util";
import { S, buy, canCollect, canKeep, collect, current, expand, keep, priceOf, sell, setPackDept, upgrade } from "../game/game";
import { openBookPage } from "./render";
import { type View, backFromDialog, confirmRestart, confirmSellCollectable, dialogOpen, show, view } from "./screens";

/** Sell, but a label that could go in the book asks for confirmation first */
function trySell() {
  const l = current(); if (!l) return;
  if (canCollect(l)) confirmSellCollectable(l, priceOf(l), sell); else sell();
}

export function initInput() {
  // Sell / Keep / Collect
  $("panel").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
    if (!b || b.disabled) return;
    ({ sell: trySell, keep, collect } as Record<string, () => void>)[b.dataset.act!]?.();
  });

  // end of shift: department pick, delivery order, upgrades
  $("order").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!b || b.disabled) return;
    if (b.dataset.expand !== undefined) expand();
    else if (b.dataset.dept) setPackDept(+b.dataset.dept);
    else if (b.dataset.buy) buy(+b.dataset.buy);
    else if (b.dataset.up) upgrade(+b.dataset.up);
  });

  // the label: tap for details, swipe left to sell, right to keep
  let x0: number | null = null, moved = false;
  const cur = $("cur");
  const card = () => cur.querySelector<HTMLElement>(".card");
  cur.addEventListener("pointerdown", e => {
    if (!current() || !(e.target as HTMLElement).closest(".card")) return;
    x0 = e.clientX; moved = false;
  });
  cur.addEventListener("pointermove", e => {
    if (x0 === null) return; const dx = e.clientX - x0, c = card();
    if (Math.abs(dx) > 8) moved = true;
    if (c && moved) c.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`;
  });
  cur.addEventListener("pointerup", e => {
    if (x0 === null) return; const dx = e.clientX - x0; x0 = null; const l = current();
    if (!moved) { show("infoV"); return; }
    if (dx < -70) { const c = card(); if (c) c.style.transform = ""; trySell(); } else if (dx > 70 && l && canCollect(l)) collect(); else if (dx > 70 && l && canKeep(l)) keep();
    else { const c = card(); if (c) c.style.transform = ""; }
  });
  cur.addEventListener("pointercancel", () => { x0 = null; const c = card(); if (c) c.style.transform = ""; });
  cur.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && current()) { e.preventDefault(); show("infoV"); } });

  $("pagetabs").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-page]");
    if (b) openBookPage(+b.dataset.page!);
  });

  $("nav").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (b) show(b.dataset.v as View);
  });
  $("storeBtn").addEventListener("click", () => show("storeV"));
  $("tiers").addEventListener("click", e => { if ((e.target as HTMLElement).closest("button[data-expand]:not(:disabled)")) { show("play"); expand(); } });
  $("restart").addEventListener("click", confirmRestart);
  $("scrim").addEventListener("click", () => show("play"));
  document.addEventListener("click", e => { if ((e.target as HTMLElement).closest("[data-close]")) show("play"); });

  // desktop: S sells, K keeps (or collects, when that's the second button), Esc closes the details panel
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { if (dialogOpen()) backFromDialog(); else if (view() === "infoV" || view() === "storeV") show("play"); return; }
    if (view() !== "play" || S.phase === "order" || dialogOpen()) return;
    const k = e.key.toLowerCase(), l = current();
    if (k === "s") trySell();
    else if ((k === "k" || k === "c") && l) { if (canCollect(l)) collect(); else if (canKeep(l)) keep(); }
  });
}
