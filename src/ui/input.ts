// Every tap goes through one place: [data-tab] opens a tab, [data-do] runs an action.
import { REPRINT_COST, isSpecial } from "../config/data";
import type { Copy } from "../core/types";
import { $, esc } from "../core/util";
import { type Pack, S, batchChance, count, countOf, def, extraBatch, hooks, justFinished, newGame, print } from "../game/game";
import { IS_DEV, devOptions, tryCode, versionTap } from "../platform/dev";
import { cancelPending, closeClosing, confirm, read, sayYes, setOffer } from "../game/swap";
import { type Filter, JAM, JAM_OUT, batchDone, clearRun, deal, feed, render, setDeal, setFilter, setPage, setWanted, wanted } from "./render";
import { labActions, labInput } from "./lab";
import { reprintBack, resetReprint, runReprint, setFrom, setPick, trayAdd, trayFill, trayRemove } from "./reprint";
import { scanMsg, startScan } from "./scan";
import { type Tab, askCode, askInstall, askName, closeOver, confirmWipe, introDone, nameDone, closeSpecials, openLabel, openSet, openSpecial, openSpecials, plainSpare, reveal, show, showFinished, stick, toShelf, toast } from "./screens";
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

/** the note on the big reveal of a special label */
const SAVED = "It's saved in Specials.";
/** the printer's sound, and no taps until the label has been seen. a special one jams first */
function comesOut(c: Copy) {
  if (!isSpecial(c.v)) { sfx.print(); return; }
  sfx.jam(JAM_OUT / 1000); quiet = Date.now() + JAM + 350;
  // the dot on the menu waits for the label too
  $("fresh").style.animationDelay = `${JAM}ms`;
}

/** the last label was looked at */
const done = () => { batchDone(); introDone(); };

function printNext() {
  feed(); $("print").scrollTop = 0;
  const c = print(); if (!c) return;
  const b = S.batch!, last = b.out === b.labels.length, isNew = b.isNew[b.out - 1], r = def(c).r, odd = isSpecial(c.v);
  comesOut(c);
  // an Epic or a Legendary gets the big dark blue moment, once it is out of the printer
  if (r >= 3) setTimeout(() => reveal(c, odd ? "This one is special" : last ? "Last label" : "Look at that", isNew,
    odd ? SAVED : `Only 1 batch in ${Math.round(1 / batchChance(r))} has ${r === 4 ? "a legendary" : "an epic"}.`, () => { done(); checkFinished(); }), odd ? JAM + 100 : 1100);
  else setTimeout(() => landed(isNew, r), odd ? JAM : 800);
}

function runReprintNow() {
  const res = runReprint(); render(); if (!res) return;
  const { c, isNew } = res, r = def(c).r, odd = isSpecial(c.v);
  $("reprint").scrollTop = 0; comesOut(c);
  if (r >= 3) setTimeout(() => reveal(c, "Reprinted", isNew, odd ? SAVED : `Made from ${REPRINT_COST} of your spares.`, () => { resetReprint(); render(); checkFinished(); }), odd ? JAM + 100 : 1100);
  else setTimeout(() => landed(isNew, r), odd ? JAM : 800);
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
function got(c: Copy, from: string, note = isSpecial(c.v) ? `Swap done. ${SAVED}` : "Swap done. Nice trade!") {
  // the label is already in: it is new if this is the only copy
  reveal(c, `From ${esc(from)}`, count(c.id) === 1, note, checkFinished, sfx.swap);
}

/** dev options: a pack on top of the daily ones */
function extraPack(pack: Pack) {
  if (!devOptions() || Date.now() < quiet) return;
  const ok = extraBatch(pack); show("print");
  if (ok) ACTIONS.print($("print")); else { sfx.no(); toast("Finish this batch first, then get another pack."); }
}

/** put another book on screen: nothing of the old one stays */
function otherBook(load: () => void) { setDeal(null); resetReprint(); setPage(null); load(); clearRun(); batchDone(); }

/** a switch in the menu moves in place */
const flip = (b: HTMLElement, on: boolean) => b.setAttribute("aria-checked", String(on));

/** a printed label has to be seen before the next one: ignore taps while it slides out */
let quiet = 0;
const ACTIONS: Record<string, (b: HTMLElement) => void> = {
  menu: () => openMenu(), menuPage: b => openMenu(b.dataset.p as Page), menuBack: () => { menuBack(); }, close: closeOver, stick: b => { sfx.book(); stick(b.dataset.to!); },
  install: () => askInstall(), playHere: nameDone,
  rename: () => askName(), sound: b => { setSound(!soundOn()); sfx.tap(); flip(b, soundOn()); },
  buzz: b => { setBuzz(!buzzOn()); buzz("label"); flip(b, buzzOn()); },
  wipe: confirmWipe, wipeYes: () => { const n = S.name; closeOver(); otherBook(() => newGame(n, true)); show("home"); },
  printFirst: () => { show("print"); ACTIONS.print($("print")); },
  print: () => { if (Date.now() < quiet) return; quiet = Date.now() + 1150; printNext(); },
  version: () => { const t = versionTap(); if (t) { sfx.tap(); if (t === "ask") askCode(); else redrawMenu(); } },
  unlock: b => { S.unlocked = !S.unlocked; hooks.changed(); flip(b, S.unlocked); },
  extra: () => extraPack("regular"), showPack: () => extraPack("show"), specialPack: () => extraPack("special"),
  batchDone: done,
  openBook: b => openSet(+b.dataset.s!), bookBack: toShelf,
  toReprint: () => { resetReprint(); show("reprint"); },
  reFrom: b => { setFrom(+b.dataset.r!); render(); $("reprint").scrollTop = 0; },
  reBack: () => { reprintBack(); render(); },
  reAdd: b => { trayAdd({ id: +b.dataset.id!, v: +b.dataset.v! }); sfx.slip(); render(); },
  reOut: b => { sfx.slip(); trayRemove(+b.dataset.k!); render(); },
  reFill: b => { sfx.slip(); const msg = trayFill(+b.dataset.r!); if (msg) toast(msg); render(); },
  rePick: b => { setPick(+b.dataset.id!); render(); },
  reGo: () => { if (Date.now() < quiet) return; quiet = Date.now() + 1150; runReprintNow(); },
  reDone: () => { if (Date.now() < quiet) return; sfx.tap(); resetReprint(); render(); },
  filter: b => setFilter(b.dataset.f as Filter),
  // a special label that was swapped away in the meantime opens as an ordinary one
  label: b => { const c = { id: +b.dataset.id!, v: +(b.dataset.v ?? 0) }; if (isSpecial(c.v) && countOf(c)) openSpecial(c); else openLabel(c.id); },
  specials: () => { if (Date.now() >= quiet) openSpecials(); }, specialsBack: closeSpecials,
  special: b => openSpecial({ id: +b.dataset.id!, v: +b.dataset.v! }),
  offerSpecial: b => {
    show("swap");
    if (S.pending || S.closing) toast("Finish your open swap first."); else { if (!wanted) setDeal(null); ACTIONS.offer(b); }
  },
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
if (IS_DEV) Object.assign(ACTIONS, labActions(() => ACTIONS.print($("print")), otherBook, () => Date.now() < quiet));

/** these make their own sound, or none when the tap does nothing. every other button gets the soft tap */
const OWN_SOUND = new Set(["sound", "print", "printFirst", "extra", "showPack", "specialPack", "version", "reAdd", "reOut", "reFill", "reGo", "reDone", "yesDeal", "stick", "labPack", "labOdds"]);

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
    S.name = n.slice(0, 14); nameDone();
    if (S.intro) { S.intro = false; sfx.book(); setPage(null); show("book"); } else sfx.tap();
    hooks.changed();
  });
  if (IS_DEV) labInput();
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeOver(); });
}
