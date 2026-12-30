// The menu (☰): it slides in from the left over the open tab. Your profile is on top, and Settings
// and How to play open as pages inside it.
import { BATCH_SIZE, LABELS, LEGENDARY_AFTER, MAX_WAITING, ODDS, RAR, FREE_BEST, REPRINT_COST, STREAK_DAYS } from "../config/data";
import { $, esc } from "../core/util";
import { APP_NAME, IS_WEB } from "../platform/channel";
import { BUILD } from "../platform/dev";
import { installWay } from "../platform/web";
import { S, dayNo, owned, spareCount } from "../game/game";
import { buzzOn, canBuzz } from "./buzz";
import { icon } from "./render";
import { soundOn } from "./sound";

export type Page = "top" | "settings" | "how" | "odds";
let page: Page = "top";

export const X = icon('<path d="M6 6l12 12M18 6 6 18"/>');
const BACK = icon('<path d="M15 5l-7 7 7 7"/>');
const GO = icon('<path d="M9 5l7 7-7 7"/>');
const GEAR = icon('<path d="M10.24 5.43 L10.55 2.81 L13.45 2.81 L13.76 5.43 L15.40 6.11 L17.47 4.48 L19.52 6.53 L17.89 8.60 L18.57 10.24 L21.19 10.55 L21.19 13.45 L18.57 13.76 L17.89 15.40 L19.52 17.47 L17.47 19.52 L15.40 17.89 L13.76 18.57 L13.45 21.19 L10.55 21.19 L10.24 18.57 L8.60 17.89 L6.53 19.52 L4.48 17.47 L6.11 15.40 L5.43 13.76 L2.81 13.45 L2.81 10.55 L5.43 10.24 L6.11 8.60 L4.48 6.53 L6.53 4.48 L8.60 6.11z"/><circle cx="12" cy="12" r="3"/>');
const QR = icon('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM20 14v2.500M17.500 20H20M14 20v-.5"/>');
const BOOK = icon('<path d="M12 6C9.500 4.200 6 4 3 4.500v14c3-.5 6.500-.3 9 1.500 2.500-1.800 6-2 9-1.500v-14C18 4 14.500 4.200 12 6zM12 6v14"/>');

const STAR = icon('<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>');

/** a row that opens a page or a panel */
const row = (act: string, text: string, ic = "", tag = "") => `<button ${act}>${ic}<span>${text}</span>${tag}${GO}</button>`;
const toggle = (act: string, text: string, on: boolean) =>
  `<button data-do="${act}" role="switch" aria-checked="${on}"><span>${text}</span><i class="tog"></i></button>`;
const stat = (n: number, text: string) => `<div><b>${n}</b><span>${text}</span></div>`;

function top() {
  const n = owned(), sp = spareCount();
  return `<div class="cd"><div class="ln2"><h2 class="who">${esc(S.name)}</h2><button data-do="rename">Edit name</button></div>
 <div class="rw"><small>Your book</small><b>${n} of ${LABELS.length} labels</b></div><div class="pb"><i style="width:${n / LABELS.length * 100}%"></i></div>
 <div class="stats">${stat(dayNo(), "Day")}${stat(S.swaps, S.swaps === 1 ? "Swap" : "Swaps")}${stat(sp, sp === 1 ? "Spare" : "Spares")}</div></div>
 <div class="cd rows big">${S.finds?.length ? row('data-do="specials"', "Specials", STAR, S.freshFind ? `<em class="nw">New</em>` : "") : ""}${row('data-do="menuPage" data-p="settings"', "Settings", GEAR)}${row('data-do="menuPage" data-p="how"', "How to play", BOOK)}</div>
 <p class="fine">Made for fun by Playcebo Games.<br>This is not a work app.</p>`;
}
const settings = () => `<div class="cd rows">${toggle("sound", "Sounds", soundOn())}${canBuzz() ? toggle("buzz", "Vibration", buzzOn()) : ""}${installWay()
  ? row('data-do="install"', installWay() === "ios" ? "How to add to Home Screen" : "Add to Home Screen") : ""}${row('data-do="password"', "Change password")}${row('data-do="leave"', "Sign out")}<button class="danger" data-do="wipe"><span>Start over</span></button></div>${S.dev
  ? `<h3>Dev options</h3><div class="cd rows">${toggle("unlock", "Unlock everything", !!S.unlocked)}
 ${row('data-do="extra"', "Get a regular pack<small>Random labels</small>")}${row('data-do="showPack"', "Get a show pack<small>Legendary last</small>")}${row('data-do="specialPack"', "Get a special pack<small>One special label</small>")}</div>` : ""}<i class="grow"></i>`;
const how = () => `<div class="cd"><ol class="steps">
 <li><b>Print</b>${BATCH_SIZE} random labels every day. Any of them can be the big one.</li>
 <li><b>Collect</b>New labels fill your book. Extra copies are spares.</li>
 <li><b>Swap</b>Trade spares with a coworker, or reprint them into a better one.</li></ol></div>
 <div class="cd rows">${row('data-do="menuPage" data-p="odds"', "Odds and details")}</div><i class="grow"></i>`;
const odds = () => `<div class="cd"><small>The chance for each label</small>${RAR.map((x, r) => `<div class="odds"><i style="background:${x.c}"></i>${x.n}<b>${ODDS[r]}%</b></div>`).join("")}</div>
 <div class="cd"><ul class="how">
 <li>A batch is never all Common.</li>
 <li>After ${LEGENDARY_AFTER} batches in a row without a Legendary, the next one has one. Yours so far: ${S.dry ?? 0}.</li>
 <li>Every batch is a random mix of all collections.</li>
 <li>You get one batch a day. The ones you don't print wait for you, up to ${MAX_WAITING}.</li>
 <li>Open the game ${STREAK_DAYS} days in a row and you get a free batch. Its best color is ${RAR[FREE_BEST].n}. Then the count starts again. It also does when you miss a day.</li>
 <li>A reprint takes ${REPRINT_COST} spares of one color.</li>
 <li>Mixed spares give a random label from any collection. If they're all the same label, you choose the new one from its collection, except for a legendary.</li>
 <li>A swap is one for one, any color for any color.</li></ul></div>`;

const DRAW: Record<Page, () => string> = { top, settings, how, odds };
const TITLE: Record<Page, string> = { top: APP_NAME, settings: "Settings", how: "How to play", odds: "Odds and details" };

export function openMenu(p: Page = "top") {
  page = p;
  $("menu").innerHTML = `<header>${p === "top" ? "" : `<button class="burger" data-do="menuBack" aria-label="Back">${BACK}</button>`}<b>${TITLE[p]}</b>${p === "top" && IS_WEB ? `<button class="burger" data-do="share" aria-label="Share the game">${QR}</button>` : ""}<button class="burger" data-do="close" aria-label="Close">${X}</button></header>
 <div class="in">${DRAW[p]()}<p class="fine" data-do="version">Version ${__APP_VERSION__}${BUILD ? `<br>${esc(BUILD)}` : ""}</p></div>`;
  // a panel can be open: the dev options code is typed in one
  $("sheet").classList.remove("on"); $("menu").classList.add("on"); $("scrim").classList.add("on");
}
/** one page back. false = already on the first one */
export function menuBack(): boolean {
  if (page === "top") return false;
  openMenu(page === "odds" ? "how" : "top");
  return true;
}
/** the dev options just came or went: draw the page that is open again */
export function redrawMenu() { openMenu(page); }
