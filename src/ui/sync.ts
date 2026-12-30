// Keeps the phone up to date with the server: when the game is opened or comes back, and every few
// seconds while a swap is open, because the other phone has to do something first.
import { S, clearState, setClock, setFresh, setState } from "../game/game";
import { type Answer, ApiError, api, onSignedOut } from "../net/api";
import { esc } from "../core/util";
import { buzz } from "./buzz";
import { setDeal, swapNote } from "./render";
import { resetReprint } from "./reprint";
import { busy, closeOver, formMsg, reveal, show, tab, toast, welcome } from "./screens";
import { sfx } from "./sound";
import { checkFinished } from "./finish";

/** a tap waits for the server: other taps do nothing until it answers */
let waiting = false;
export async function act(b: HTMLElement | null, send: () => Promise<Answer>, then: (a: Answer) => void = () => {}, before: () => void = () => {}): Promise<boolean> {
  if (waiting) return false;
  waiting = true; b?.setAttribute("aria-busy", "true");
  try {
    const a = await send();
    before(); setState(a.state); then(a);
    return true;
  } catch (e) {
    const msg = e instanceof ApiError ? e.message : "Something went wrong. Try again in a moment.", form = b?.closest("form");
    sfx.no(); if (form) formMsg(form, msg); else toast(msg);
    if (!(e instanceof ApiError)) console.error(e); else if (!e.offline) void refresh();
    return false;
  } finally { waiting = false; b?.removeAttribute("aria-busy"); }
}

/** get the newest state, quietly. without internet the last one stays */
let refreshing = false;
export async function refresh() {
  if (refreshing || waiting) return;
  refreshing = true;
  const old = S;
  try {
    const { state, now } = await api.game();
    if (now) setClock(now);
    // a tap that started meanwhile brings its own, newer answer
    if (waiting) return;
    if (JSON.stringify({ ...state, unlocked: S.unlocked }) !== JSON.stringify(S)) setState(state);
    swapNews(old.asked?.swap, old.asked?.name, old.pending?.swap, old.pending?.name);
  } catch (e) { if (!(e instanceof ApiError)) console.error(e); }
  finally { refreshing = false; }
}

/** what the other phone did since the last look */
function swapNews(asked?: number, asker?: string, pending?: number, partner?: string) {
  if (S.asked && S.asked.swap !== asked) {
    sfx.slip(); buzz("label");
    if (tab !== "swap") toast(`${S.asked.name} said yes to your offer. Open Swap.`);
  } else if (asked && !S.asked) toast(`${asker} cancelled. You kept your label.`);
  if (S.news) showNews(); else if (pending && !S.pending) toast(`${partner} said no. You kept your label.`);
}
/** they confirmed: the big moment, on the phone of the one who said yes */
function showNews() {
  const n = S.news; if (!n || busy()) return;
  S.news = null; setDeal(null); show("swap");
  reveal(n.get, `From ${esc(n.name)}`, n.isNew, swapNote(n.get), checkFinished, sfx.swap);
  void api.seen(n.swap).catch(() => {});       // no answer: it is shown again next time
}

export function initSync() {
  document.addEventListener("visibilitychange", () => { if (!document.hidden && S.name) void refresh(); });
  // not in the background: a day only counts when the player is here
  addEventListener("online", () => { if (S.name && !document.hidden) void refresh(); });
  let beat = 0;
  setInterval(() => {
    beat++;
    const open = S.offer || S.pending || S.asked || S.news;
    // on the Swap tab people are looking at each other's phones. elsewhere there is no hurry
    if (open && !document.hidden && (tab === "swap" || beat % 5 === 0)) void refresh();
  }, 2500);
  onSignedOut(() => { setDeal(null); resetReprint(); setFresh(false); clearState(); closeOver(); show("home"); welcome("in"); });
}
