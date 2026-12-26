// Every tap goes through one place: [data-tab] opens a tab, [data-do] runs an action.
import { REPRINT_COST } from "../config/data";
import type { Copy } from "../core/types";
import { $, esc } from "../core/util";
import { S, batchChance, chooseSet, count, def, extraBatch, hooks, justFinished, newGame, print } from "../game/game";
import { devOptions, tryCode, versionTap } from "../platform/dev";
import { cancelPending, closeClosing, confirm, read, sayYes, setOffer } from "../game/swap";
import { type Filter, batchDone, bookPage, clearRun, deal, feed, render, setDeal, setFilter, setPage, setWanted, wanted } from "./render";
import { reprintBack, resetReprint, runReprint, setFrom, setPick, trayAdd, trayFill, trayRemove } from "./reprint";
import { scanMsg, startScan } from "./scan";
import { type Tab, askCode, askInstall, askName, askSet, closeOver, confirmWipe, nameDone, openLabel, openSet, plainSpare, reveal, show, showFinished, stick, toShelf, toast } from "./screens";
import { buzz, buzzOn, setBuzz } from "./buzz";
import { type Page, menuBack, openMenu, redrawMenu } from "./menu";
import { setSound, sfx, soundOn } from "./sound";

/** celebrate a finished set, once */
const checkFinished = () => { const set = justFinished(); if (set === null) return false; showFinished(set); return true; };

/** the sounds of an ordinary label once it is out of the printer */
function landed(isNew: boolean, r: number) {
  buzz("label");
  if (isNew) sfx.book();
  if (!checkFinished() && r === 2) sfx.rare(2);
}

function printNext() {
  feed(); $("print").scrollTop = 0;
  const c = print(); if (!c) return;
  const b = S.batch!, last = b.out === b.labels.length, isNew = b.isNew[b.out - 1], r = def(c).r;
  sfx.print();
  // an Epic or a Legendary gets the big dark blue moment, once it is out of the printer
  if (r >= 3) setTimeout(() => reveal(c, last ? "Last label" : "Look at that", isNew,
    `Only 1 batch in ${Math.round(1 / batchChance(r))} has ${r === 4 ? "a legendary" : "an epic"}.`, () => { batchDone(); checkFinished(); }), 1100);
  else setTimeout(() => landed(isNew, r), 800);
}

function runReprintNow() {
  const res = runReprint(); render(); if (!res) return;
  const { c, isNew } = res, r = def(c).r;
  $("reprint").scrollTop = 0; sfx.print();
  if (r >= 3) setTimeout(() => reveal(c, "Reprinted", isNew, `Made from ${REPRINT_COST[r - 1]} of your spares.`, () => { resetReprint(); render(); checkFinished(); }), 1100);
  else setTimeout(() => landed(isNew, r), 800);
}

/** a scanned or typed code. true = the scanner can close */
function onCode(text: string): boolean {
  const res = read(text);
  if (res.k === "error") { scanMsg(res.msg); sfx.no(); return false; }
  if (res.k === "offer") {
    if (S.offer) setDeal({ d: { ...res.from, give: { id: S.offer.id, v: S.offer.v } }, yes: false }); else setWanted(res.from);
  } else if (res.k === "yes") setDeal({ d: res.deal, yes: true });
  else setDeal(null);
  show("swap");
  if (res.k === "done") got(res.deal.get, res.deal.name); else sfx.slip();
  return true;
}
function got(c: Copy, from: string, note = "Swap done. Nice trade!") {
  // the label is already in: it is new if this is the only copy
  reveal(c, `From ${esc(from)}`, count(c.id) === 1, note, checkFinished, sfx.swap);
}

/** dev options: a pack on top of the daily ones */
function extraPack(legendary: boolean) {
  if (!devOptions() || Date.now() < quiet) return;
  const ok = extraBatch(legendary); show("print");
  if (ok) ACTIONS.print($("print")); else { sfx.no(); toast("Finish this batch first, then get another pack."); }
}

/** a switch in the menu moves in place */
const flip = (b: HTMLElement, on: boolean) => b.setAttribute("aria-checked", String(on));

/** a printed label has to be seen before the next one: ignore taps while it slides out */
let quiet = 0;
const ACTIONS: Record<string, (b: HTMLElement) => void> = {
  menu: () => openMenu(), menuPage: b => openMenu(b.dataset.p as Page), menuBack: () => { menuBack(); }, close: closeOver, stick: b => { sfx.book(); stick(b.dataset.to!); },
  install: () => askInstall(), playHere: () => askName(true),
  rename: () => askName(), sound: b => { setSound(!soundOn()); sfx.tap(); flip(b, soundOn()); },
  buzz: b => { setBuzz(!buzzOn()); buzz("label"); flip(b, buzzOn()); },
  wipe: confirmWipe, wipeYes: () => { const n = S.name; closeOver(); setDeal(null); resetReprint(); setPage(null); newGame(n); clearRun(); batchDone(); show("home"); },
  printFirst: () => { show("print"); ACTIONS.print($("print")); },
  print: () => { if (Date.now() < quiet) return; quiet = Date.now() + 1150; printNext(); },
  version: () => { const t = versionTap(); if (t) { sfx.tap(); if (t === "ask") askCode(); else redrawMenu(); } },
  unlock: b => { S.unlocked = !S.unlocked; hooks.changed(); flip(b, S.unlocked); },
  extra: () => extraPack(false), showPack: () => extraPack(true),
  batchDone,
  /** the set to reprint in. the reprint tray holds one set, so it empties */
  pickSet: b => { closeOver(); resetReprint(); chooseSet(+b.dataset.s!); },
  askSet,
  openBook: b => openSet(+b.dataset.s!), bookBack: toShelf,
  toReprint: () => { resetReprint(); chooseSet(bookPage() ?? S.set); show("reprint"); },
  reFrom: b => { setFrom(+b.dataset.r!); render(); $("reprint").scrollTop = 0; },
  reBack: () => { reprintBack(); render(); },
  reAdd: b => { trayAdd({ id: +b.dataset.id!, v: +b.dataset.v! }); sfx.slip(); render(); },
  reOut: b => { sfx.slip(); trayRemove(+b.dataset.k!); render(); },
  reFill: b => { sfx.slip(); const msg = trayFill(+b.dataset.r!); if (msg) toast(msg); render(); },
  rePick: b => { setPick(+b.dataset.id!); render(); },
  reGo: () => { if (Date.now() < quiet) return; quiet = Date.now() + 1150; runReprintNow(); },
  reDone: () => { if (Date.now() < quiet) return; sfx.tap(); resetReprint(); render(); },
  filter: b => setFilter(b.dataset.f as Filter),
  label: b => openLabel(+b.dataset.id!),
  offerOf: b => {
    const c = plainSpare(+b.dataset.id!); show("swap");
    if (S.pending || S.closing) toast("Finish your open swap first."); else { setDeal(null); setOffer(c); }
  },
  offer: b => {
    const c = { id: +b.dataset.id!, v: +b.dataset.v! };
    if (wanted) { setDeal({ d: { ...wanted, give: c }, yes: false }); render(); } else setOffer(c);
    $("swap").scrollTop = 0;
  },
  unoffer: () => setOffer(null),
  scan: () => { startScan(onCode); },
  noDeal: () => { setDeal(null); render(); },
  yesDeal: () => {
    if (!deal) return;
    const { d, yes } = deal; setDeal(null);
    if (!(yes ? confirm(d) : sayYes(d))) { toast("That label isn't a spare any more."); sfx.no(); render(); return; }
    $("swap").scrollTop = 0;
    if (yes) got(d.get, d.name, `Now let ${esc(d.name)} scan your last code.`); else sfx.tap();
  },
  cancelSwap: () => { cancelPending(); toast("Swap cancelled. You kept your label."); },
  closeSwap: closeClosing,
};

/** these make their own sound, or none when the tap does nothing. every other button gets the soft tap */
const OWN_SOUND = new Set(["sound", "print", "printFirst", "extra", "showPack", "version", "reAdd", "reOut", "reFill", "reGo", "reDone", "yesDeal", "stick"]);

export function initInput() {
  document.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-tab],[data-do]"); if (!b) return;
    // the dark area behind a panel is not a button
    if (b.id !== "scrim" && !OWN_SOUND.has(b.dataset.do ?? "")) sfx.tap();
    // the Book tab always opens the shelf
    if (b.dataset.tab === "book") setPage(null);
    if (b.dataset.tab) show(b.dataset.tab as Tab); else ACTIONS[b.dataset.do!]?.(b);
  });
  document.addEventListener("submit", e => {
    e.preventDefault();
    if ((e.target as HTMLElement).id === "typed") { onCode(($("codeIn") as HTMLInputElement).value); return; }
    if ((e.target as HTMLElement).id === "devForm") {
      void tryCode(($("devIn") as HTMLInputElement).value).then(ok => {
        if (ok) { sfx.tap(); openMenu("settings"); } else { sfx.no(); toast("That isn't the code."); }
      });
      return;
    }
    const n = ($("nameIn") as HTMLInputElement).value.trim(); if (!n) { $("nameIn").focus(); return; }
    sfx.tap(); S.name = n.slice(0, 14); nameDone(); hooks.changed();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeOver(); });
}
