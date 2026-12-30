// Every tap goes through one place: [data-tab] opens a tab, [data-do] runs an action.
import { REPRINT_COST, isSpecial } from "../config/data";
import { $, esc } from "../core/util";
import type { Copy } from "../core/types";
import { S, batchChance, clearState, countOf, def, hooks, intro, printing, setFresh, setState } from "../game/game";
import { type Answer, ApiError, type Pack, api, claim, joinAsGuest, newPassword, signIn, signOut } from "../net/api";
import { versionTap } from "../platform/dev";
import { askBrowserToInstall, copyLink, openChrome, openSafari } from "../platform/web";
import { parse } from "../game/swap";
import { type Filter, JAM, JAM_OUT, SAVED, batchDone, clearRun, deal, feed, render, setDeal, setFilter, setPage, setWanted, swapNote, wanted } from "./render";
import { order, reprintBack, reprinted, resetReprint, setFrom, setPick, trayAdd, trayFill, trayRemove } from "./reprint";
import { scanMsg, startScan } from "./scan";
import { type Tab, askCode, askInstall, askName, askPassword, closeOver, closeSpecials, confirmLeave, confirmWipe, enterIntro, formMsg, introDone, nameDone, noChrome, openLabel, openSet, openShare, openSpecial, openSpecials, plainSpare, reveal, show, stick, toShelf, toast, welcome } from "./screens";
import { buzz, buzzOn, setBuzz } from "./buzz";
import { checkFinished } from "./finish";
import { type Page, menuBack, openMenu, redrawMenu } from "./menu";
import { setSound, sfx, soundOn } from "./sound";
import { act, refresh } from "./sync";

/** the sounds of an ordinary label once it is out of the printer */
function landed(isNew: boolean, r: number) {
  buzz("label");
  if (isNew) sfx.book();
  if (!checkFinished() && r === 2) sfx.rare(2);
}

/** the printer's sound, and no taps until the label has been seen. a special one jams first */
function comesOut(c: Copy) {
  if (!isSpecial(c.v)) { quiet = Date.now() + 1150; sfx.print(); return; }
  sfx.jam(JAM_OUT / 1000); quiet = Date.now() + JAM + 350;
  // the dot on the menu waits for the label too
  $("fresh").style.animationDelay = `${JAM}ms`;
}

/** the last label was looked at */
const done = () => { batchDone(); introDone(); };

/** the server prints the label, then it slides out here */
const printNext = (b: HTMLElement | null) => act(b, async () => { if (intro() && !S.name) await joinAsGuest(); return api.print(); }, ({ got }) => {
  $("print").scrollTop = 0;
  const b = S.batch!, c = got!, last = b.out === b.labels.length, isNew = !!c.isNew, r = def(c).r, odd = isSpecial(c.v);
  comesOut(c);
  // an Epic or a Legendary gets the big dark blue moment, once it is out of the printer
  if (r >= 3) setTimeout(() => reveal(c, odd ? "This one is special" : last ? "Last label" : "Look at that", isNew,
    odd ? SAVED : `Only 1 batch in ${Math.round(1 / batchChance(r))} has ${r === 4 ? "a legendary" : "an epic"}.`, () => { done(); checkFinished(); }), odd ? JAM + 100 : 1100);
  else setTimeout(() => landed(isNew, r), odd ? JAM : 800);
}, feed);

function runReprint(b: HTMLElement) {
  const { tray, pick } = order(); let a: Answer;
  void act(b, async () => a = await api.reprint(tray, pick), ({ got }) => {
    const c = got!, isNew = !!c.isNew, r = def(c).r, odd = isSpecial(c.v);
    $("reprint").scrollTop = 0; comesOut(c);
    if (r >= 3) setTimeout(() => reveal(c, "Reprinted", isNew, odd ? SAVED : `Made from ${REPRINT_COST} of your spares.`, () => { resetReprint(); render(); checkFinished(); }), odd ? JAM + 100 : 1100);
    else setTimeout(() => landed(isNew, r), odd ? JAM : 800);
  }, () => reprinted(a.got!, !!a.got!.isNew));
}

/** a scanned or typed code: show what they offer. a wrong one leaves the scanner open */
async function onCode(text: string) {
  const p = parse(text);
  if ("msg" in p) { scanMsg(p.msg); sfx.no(); return; }
  scanMsg("Reading…");
  try {
    const { state, offer } = await api.readOffer(p.code); if (!$("scan").classList.contains("on")) return;
    // your own offer is what you give, unless you change it
    const mine = state.offer;
    if (mine) setDeal({ ...offer!, give: { id: mine.id, v: mine.v } }); else setWanted(offer!);
    show("swap"); sfx.slip();
  } catch (e) { scanMsg(e instanceof ApiError ? e.message : "Something went wrong. Try again."); sfx.no(); }
}

/** dev options: a pack on top of the daily ones */
async function extraPack(pack: Pack, b: HTMLElement) {
  if (Date.now() < quiet) return;
  if (printing()) { show("print"); sfx.no(); toast("Finish this batch first, then get another pack."); return; }
  if (await act(b, () => api.devPack(pack), () => show("print"))) void printNext(null);
}

/** a switch in the menu moves in place */
const flip = (b: HTMLElement, on: boolean) => b.setAttribute("aria-checked", String(on));

/** a printed label has to be seen before the next one: ignore taps while it slides out */
let quiet = 0;
const ACTIONS: Record<string, (b: HTMLElement) => void> = {
  menu: () => openMenu(), menuPage: b => openMenu(b.dataset.p as Page), menuBack: () => { menuBack(); }, close: closeOver, stick: b => { sfx.book(); stick(b.dataset.to!); },
  share: openShare, install: () => askInstall(), addHome: () => { closeOver(); void askBrowserToInstall(); }, openChrome: () => openChrome(noChrome), openSafari: () => openSafari((l, c) => noChrome(l, c, "Safari")), copyLink: () => { void copyLink(); }, playHere: nameDone, toSignIn: () => welcome("in"),
  toJoin: () => { if (S.guest) { welcome(); return; } nameDone(); setFresh(true); enterIntro(); },
  password: () => askPassword(), leave: () => confirmLeave(), leaveYes: () => { void signOut(); },
  rename: () => askName(), sound: b => { setSound(!soundOn()); sfx.tap(); flip(b, soundOn()); },
  buzz: b => { setBuzz(!buzzOn()); buzz("label"); flip(b, buzzOn()); },
  wipe: confirmWipe, wipeYes: b => { void act(b, api.startOver, () => { closeOver(); setDeal(null); resetReprint(); setPage(null); clearRun(); batchDone(); show("home"); }); },
  printFirst: () => { show("print"); ACTIONS.print($("print")); },
  print: b => { if (Date.now() >= quiet) void printNext(b); },
  version: b => { if (!versionTap()) return; sfx.tap(); if (S.dev) void act(b, api.devOff, redrawMenu); else askCode(); },
  unlock: b => { S.unlocked = !S.unlocked; hooks.changed(); flip(b, S.unlocked); },
  extra: b => { void extraPack("regular", b); }, showPack: b => { void extraPack("show", b); }, specialPack: b => { void extraPack("special", b); },
  batchDone: done,
  openBook: b => openSet(+b.dataset.s!), bookBack: toShelf,
  toReprint: () => { resetReprint(); show("reprint"); },
  reFrom: b => { setFrom(+b.dataset.r!); render(); $("reprint").scrollTop = 0; },
  reBack: () => { reprintBack(); render(); },
  reAdd: b => { trayAdd({ id: +b.dataset.id!, v: +b.dataset.v! }); sfx.slip(); render(); },
  reOut: b => { sfx.slip(); trayRemove(+b.dataset.k!); render(); },
  reFill: b => { sfx.slip(); const msg = trayFill(+b.dataset.r!); if (msg) toast(msg); render(); },
  rePick: b => { setPick(+b.dataset.id!); render(); },
  reGo: b => { if (Date.now() >= quiet) runReprint(b); },
  reDone: () => { if (Date.now() < quiet) return; sfx.tap(); resetReprint(); render(); },
  filter: b => setFilter(b.dataset.f as Filter),
  // a special label that was swapped away in the meantime opens as an ordinary one
  label: b => { const c = { id: +b.dataset.id!, v: +(b.dataset.v ?? 0) }; if (isSpecial(c.v) && countOf(c)) openSpecial(c); else openLabel(c.id); },
  specials: () => { if (Date.now() < quiet) return; if (S.freshFind) void api.findsSeen().catch(() => {}); openSpecials(); }, specialsBack: closeSpecials,
  special: b => openSpecial({ id: +b.dataset.id!, v: +b.dataset.v! }),
  offerSpecial: b => {
    show("swap");
    if (S.pending || S.asked) toast("Finish your open swap first."); else { if (!wanted) setDeal(null); ACTIONS.offer(b); }
  },
  offerOf: b => {
    const c = plainSpare(+b.dataset.id!); show("swap");
    if (S.pending || S.asked) toast("Finish your open swap first."); else if (c) { setDeal(null); void act(null, () => api.offer(c)); }
  },
  offer: b => {
    const c = { id: +b.dataset.id!, v: +b.dataset.v! };
    if (wanted) { setDeal({ ...wanted, give: c }); render(); } else void act(b, () => api.offer(c));
    $("swap").scrollTop = 0;
  },
  unoffer: b => { void act(b, api.unoffer); },
  scan: () => { startScan(onCode); },
  noDeal: b => {
    setDeal(null);
    if (S.asked) void act(b, () => api.cancel(S.asked!.swap), () => toast("No swap. You kept your label.")); else render();
  },
  yesDeal: b => {
    const asked = S.asked;
    if (asked) {
      void act(b, () => api.confirm(asked.swap, asked.get), ({ got }) => {
        $("swap").scrollTop = 0;
        reveal(asked.get, `From ${esc(asked.name)}`, !!got!.isNew, swapNote(asked.get), checkFinished, sfx.swap);
      });
    } else if (deal) {
      const d = deal;
      void act(b, () => api.sayYes(d.swap, d.give), () => { $("swap").scrollTop = 0; sfx.tap(); }, () => setDeal(null))
        .then(ok => { if (!ok) { setDeal(null); render(); } });
    }
  },
  cancelSwap: b => { const p = S.pending; if (p) void act(b, () => api.cancel(p.swap), () => toast("Swap cancelled. You kept your label.")); },
};

/** these make their own sound, or none when the tap does nothing. every other button gets the soft tap */
const OWN_SOUND = new Set(["sound", "print", "printFirst", "extra", "showPack", "specialPack", "version", "reAdd", "reOut", "reFill", "reGo", "reDone", "yesDeal", "stick"]);

export function initInput() {
  document.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-tab],[data-do]"); if (!b) return;
    // the dark area behind a panel is not a button
    if (b.id !== "scrim" && !OWN_SOUND.has(b.dataset.do ?? "")) sfx.tap();
    // the Book tab always opens the shelf
    if (b.dataset.tab === "book") setPage(null);
    if (b.dataset.tab) show(b.dataset.tab as Tab); else ACTIONS[b.dataset.do!]?.(b);
  });
  document.addEventListener("submit", e => { e.preventDefault(); void submit(e.target as HTMLFormElement); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeOver(); });
}

const val = (id: string) => ($(id) as HTMLInputElement).value;
/** the account forms: the button waits, and a problem is told without closing the form */
let sending = false;
async function account(form: HTMLElement, send: () => Promise<unknown>): Promise<boolean> {
  if (sending) return false;
  const b = form.querySelector("button"); sending = true; b?.setAttribute("aria-busy", "true");
  try { await send(); return true; }
  catch (e) { sfx.no(); formMsg(form, e instanceof ApiError ? e.message : "Something went wrong. Try again in a moment."); if (!(e instanceof ApiError)) console.error(e); return false; }
  finally { sending = false; b?.removeAttribute("aria-busy"); }
}
async function submit(form: HTMLFormElement) {
  if (form.id === "typed") { void onCode(val("codeIn")); return; }
  if (form.id === "devForm") {
    void act(form.querySelector("button"), () => api.devOn(val("devIn")), a => { if (a.ok) { sfx.tap(); openMenu("settings"); } else { sfx.no(); formMsg(form, "That isn't the code."); } });
    return;
  }
  const name = document.getElementById("nameIn") ? val("nameIn").trim() : "", pass = document.getElementById("passIn") ? val("passIn") : "";
  if (form.id === "nameForm") {
    if (!name) $("nameIn").focus(); else void act(form.querySelector("button"), () => api.rename(name), () => { sfx.tap(); closeOver(); });
    return;
  }
  if (form.id === "passForm") {
    if (pass.length < 6) { formMsg(form, "The password needs 6 letters or more."); $("passIn").focus(); return; }
    if (await account(form, () => newPassword(pass))) { sfx.tap(); closeOver(); toast("Password changed."); }
    return;
  }
  const fresh = form.id === "joinForm";
  if (!name) { $("nameIn").focus(); return; }
  if (!pass || (fresh && pass.length < 6)) { if (pass) formMsg(form, "The password needs 6 letters or more."); $("passIn").focus(); return; }
  if (fresh) {
    let a: Answer;
    if (!await account(form, async () => { a = await claim(name, pass); })) return;
    sfx.book(); setState(a!.state); nameDone(); setPage(null); show("book");
    return;
  }
  if (!await account(form, () => signIn(name, pass))) return;
  // nothing of a guest stays on screen
  sfx.tap(); nameDone(); setFresh(false); clearState(); clearRun(); batchDone(); show("home"); await refresh(); enterIntro();
}
