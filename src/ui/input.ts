// Taps, swipes and keys.
import { $ } from "../core/util";
import { S, buy, canKeep, collect, current, hooks, keep, sell, setPackDept, upgrade } from "../game/game";
import { layout, nextLayout } from "./layout";
import { type View, show } from "./screens";

export function initInput() {
  // Sell / Keep / Collect on the deal panel
  $("panel").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]");
    if (!b || b.disabled) return;
    ({ sell, keep, collect } as Record<string, () => void>)[b.dataset.act!]?.();
  });

  // end of shift: department pick, delivery order, upgrades
  $("order").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!b || b.disabled) return;
    if (b.dataset.dept) setPackDept(+b.dataset.dept);
    else if (b.dataset.buy) buy(+b.dataset.buy);
    else if (b.dataset.up) upgrade(+b.dataset.up);
  });

  $("layBtn").onclick = () => { nextLayout(); hooks.render(); };

  // layout B: swipe the label left to sell, right to keep
  let x0: number | null = null;
  const cur = $("cur");
  const lbl = () => cur.querySelector<HTMLElement>(".label");
  cur.addEventListener("pointerdown", e => { if (layout() === "b" && current()) x0 = e.clientX; });
  cur.addEventListener("pointermove", e => {
    if (x0 === null) return; const lb = lbl();
    if (lb) lb.style.transform = `translateX(${e.clientX - x0}px) rotate(${(e.clientX - x0) / 30}deg)`;
  });
  cur.addEventListener("pointerup", e => {
    if (x0 === null) return; const dx = e.clientX - x0; x0 = null; const l = current();
    if (dx < -70) sell(); else if (dx > 70 && l && canKeep(l)) keep(); else { const lb = lbl(); if (lb) lb.style.transform = ""; }
  });
  cur.addEventListener("pointercancel", () => { x0 = null; hooks.render(); });

  $("nav").addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (b) show(b.dataset.v as View);
  });

  // desktop: S sells, K keeps
  document.addEventListener("keydown", e => {
    if (!$("play").classList.contains("on") || S.phase === "order") return;
    const k = e.key.toLowerCase(), l = current();
    if (k === "s") sell(); else if (k === "k" && l && canKeep(l)) keep();
  });
}
