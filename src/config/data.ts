// ---------------------------------------------------------------------------
// Every number and list the game is built from. All of these are first guesses to tune.
// ---------------------------------------------------------------------------
import type { ArtDef, Dept, PackDef, Rarity, SetDef, TierDef, UpgradeDef } from "../core/types";

export const START_CASH = 40;
/** labels already on the shelf when a new store opens */
export const START_SHELF = 2;

/** the store tiers, from corner store to enterprise. You move up by meeting a tier's goals
 *  (`req`) and paying its expansion cost. Shelves hold 2 cases each. truckStep = cases the
 *  Bigger truck upgrade adds per level at this tier. packs = how many sheets (from the top of
 *  PACKS) you can order. ready = false: shown with its goals but not playable yet. */
export const TIERS: TierDef[] = [
  { n: "Corner store", shelves: 2, truck: 5, truckStep: 1, packs: 1, market: false, deptSheets: false, cost: 0, req: [], ready: true,
    perks: ["2 shelves", "5 cases a shift", "Starter sheets"] },
  { n: "Grocery", shelves: 3, truck: 10, truckStep: 2, packs: 2, market: true, deptSheets: true, cost: 300, ready: true,
    req: [{ k: "sold", n: 30 }, { k: "earned", n: 500 }],
    perks: ["3 shelves, room to build 6", "10 cases a shift", "Market tab opens", "Stock sheets", "Sheets for one department", "Lucky scanner"] },
  { n: "Supercenter", shelves: 5, truck: 20, truckStep: 3, packs: 4, market: true, deptSheets: true, cost: 2500, ready: false,
    req: [{ k: "earned", n: 4000 }, { k: "pages", n: 1 }],
    perks: ["20 cases a shift", "Premium and Collector sheets", "Auto-sell for commons"] },
  { n: "Distribution center", shelves: 7, truck: 30, truckStep: 4, packs: 5, market: true, deptSheets: true, cost: 25000, ready: false,
    req: [{ k: "earned", n: 50000 }, { k: "pages", n: 2 }],
    perks: ["Bulk orders", "Vault sheets", "Better Legendary odds"] },
  { n: "Enterprise", shelves: 9, truck: 30, truckStep: 5, packs: 5, market: true, deptSheets: true, cost: 150000, ready: false,
    req: [{ k: "earned", n: 400000 }, { k: "pages", n: 4 }],
    perks: ["Endless mode", "Prestige reset for a permanent bonus"] },
];

/** the sheets you can order at the end of a shift instead of the free truck. A sheet brings as
 *  many cases as the truck would, with better labels. c = price per case, so sheets grow with
 *  the store. which ones you can order depends on the tier (TIERS[].packs) */
export const PACKS: PackDef[] = [
  { n: "Starter sheet", c: 10, m: 1.5, min: 0, bump: .25, ab: .02, col: "#6b6f76" },
  { n: "Stock sheet", c: 30, m: 2.5, min: 0, bump: .35, ab: .03, col: "#2f9e44" },
  { n: "Premium sheet", c: 100, m: 5, min: 1, bump: .3, ab: .03, col: "#1c7ed6" },
  { n: "Collector sheet", c: 350, m: 12, min: 2, bump: .35, ab: .05, col: "#8e44ec" },
  { n: "Vault sheet", c: 1500, m: 30, min: 3, bump: .4, ab: .07, col: "#f08c00" },
];
/** a sheet aimed at one department costs this much more */
export const DEPT_SHEET_X = 1.25;

/** c = cost of each level; cap = the highest level you can buy at each tier */
export const UPG: UpgradeDef[] = [
  { k: "slots", n: "Extra shelving", d: "+1 shelf (2 cases).", c: [120, 250, 400, 700, 1200, 2000, 3500, 6000], cap: [1, 3, 5, 7, 8] },
  { k: "truck", n: "Bigger truck", d: "+{step} cases on every truck.", c: [150, 400, 900, 2000, 4500], cap: [1, 2, 3, 4, 5] },
  { k: "fresh", n: "Cold room", d: "New cases last 1 shift longer.", c: [80, 300, 1500], cap: [1, 2, 3, 3, 3] },
  { k: "luck", n: "Lucky scanner", d: "Better rarity and collectable odds on new cases.", c: [350, 900, 2500], cap: [0, 2, 3, 3, 3] },
];

/** w = weight out of 100, m = rarity multiplier on the price */
export const RAR: Rarity[] = [
  { n: "Common", c: "#6b6f76", w: 55, m: 1 },
  { n: "Uncommon", c: "#2f9e44", w: 25, m: 2 },
  { n: "Rare", c: "#1c7ed6", w: 12, m: 3 },
  { n: "Epic", c: "#8e44ec", w: 6, m: 5 },
  { n: "Legendary", c: "#f08c00", w: 2, m: 10 },
];
/** a collectable label (a picture instead of the two-block code) multiplies the price by this */
export const ART_X = 5;

export const DEPTS: Dept[] = [
  { id: 1, n: "Dairy" }, { id: 2, n: "Meat" }, { id: 3, n: "Produce" },
  { id: 4, n: "Bakery" }, { id: 5, n: "Frozen" }, { id: 6, n: "Snacks" },
];

/** products per department, in DEPTS order: [label name, base price] */
export const CATALOG: [string, number][][] = [
  [["WHL MLK 1GAL", 4], ["GRK YGRT 32OZ", 6], ["CHDR BLK 8OZ", 5], ["BTTR SLTD 1LB", 5], ["LG EGGS 12C", 4], ["CRM CHS 8OZ", 3]],
  [["GRND BEEF 1LB", 7], ["CHKN BRST 2LB", 9], ["BCN THCK 12OZ", 8], ["PRK CHOP 4PK", 10], ["TRKY DELI 9OZ", 6], ["RIBEYE STK", 16]],
  [["BNNA BNCH", 2], ["GALA APPL 3LB", 5], ["AVCDO 4CT", 6], ["BBY SPNCH 5OZ", 4], ["STRWBRY 1LB", 5], ["YLW ONION 3LB", 3]],
  [["WHT BRD LOAF", 3], ["BAGEL PLN 6C", 4], ["CRSSNT 4PK", 6], ["CHOC CHP CKY", 5], ["SRDGH BOULE", 6], ["CNMN ROLL 6C", 5]],
  [["PZZA PEPP 12IN", 7], ["VAN ICE CRM", 6], ["FRZ PEAS 16OZ", 2], ["FISH STCK 24C", 8], ["WAFFLE 10C", 4], ["FRZ BRRY MIX", 7]],
  [["CRNCH CHPS 12OZ", 4], ["PRTZL TWST 16OZ", 3], ["GMMY BRS 2LB", 7], ["PPCRN BTR 6PK", 4], ["TRL MIX 26OZ", 9], ["CHOC BAR 6PK", 6]],
];
/** every product: [name, department index, base price] */
export const PROD: [string, number, number][] = CATALOG.flatMap((ps, di) => ps.map(([n, b]) => [n, di, b] as [string, number, number]));

/** collections: cash for finishing a set; extra copies of a card you own sell for EXTRA_X,
 *  or DONE_EXTRA_X once its set is complete */
export const SET_BONUS = 500, EXTRA_X = 2, DONE_EXTRA_X = 3;

/** colours used in collectable pictures, one letter each ('.' = empty) */
export const PALETTE: Record<string, string> = {
  r: "#e03131", m: "#a61e4d", p: "#f783ac", y: "#f5b700", o: "#f76707", g: "#2f9e44", l: "#8ce99a",
  b: "#7c4a1e", w: "#ffffff", v: "#7048e8", k: "#343a40", s: "#868e96", c: "#22b8cf", u: "#1c7ed6",
};

/** the collection book: one page per set. each card is a picture of up to 19x8 squares,
 *  the same square size as the regular two-block code */
export const SETS: SetDef[] = [
  { n: "Flowers", items: [
    { n: "Tulip", p: ["....r.r.r....", "....rrrrr....", "....rrprr....", ".....rrr.....", "......g......", "...gg.g.gg...", "....ggggg....", "......g......"] },
    { n: "Sunflower", p: ["....yyy....", "...yybyy...", "..yybbbyy..", "...yybyy...", "....yyy....", ".....g.gg..", "..gg.gg....", ".....g....."] },
    { n: "Rose", p: ["....rrr....", "...rrmrr...", "...rmrmr...", "....rrr....", "..g..g.....", "...gggg....", ".....g.gg..", ".....g....."] },
    { n: "Daisy", p: ["...w.w.w...", "....www....", "..wwyyyww..", "....www....", "...w.w.w...", ".....g.....", "...gggg....", ".....g....."] },
    { n: "Violets", p: ["..v...v...v..", ".vvv.vvv.vvv.", "..y...y...y..", "..g...g...g..", "...g..g..g...", "....g.g.g....", ".....ggg.....", "......g......"] },
  ] },
  { n: "Animals", items: [
    { n: "Fish", p: ["................", "....ooo.........", "..ooooooo....oo.", ".oo.oooooo..ooo.", ".ooooooooooo.oo..", ".ooooooooo..ooo..", "..ooooooo....oo.", "....ooo........."] },
    { n: "Cat", p: [".k...k..........", ".kk.kk..........", ".kkkkk......k...", ".k.k.k.......k..", ".kkkkkkkkkkkkk..", "..kkkkkkkkkkk...", "..kk.kk..kk.kk..", "..k..k...k..k..."] },
    { n: "Snail", p: ["..........b..b..", "...bbbb....b.b..", "..bb..bb...bbb..", ".bb.bb.bb..bbbb.", ".bb.b..bb.bbbbb.", ".bb.bbbb.bbbbbb.", "bbbbbbbbbbbbbbbb", "................"] },
    { n: "Whale", p: [".........u.u....", "..........u.....", "...uuuuuuuuu....", ".uuuuuuuuuuu...u", "uuu.uuuuuuuuu.uu", "uuuuuuuuuuuuu.u.", ".uuuuuuuuuuuu...", "...uuuuuuu......"] },
    { n: "Turtle", p: [".....gggggg.....", "....gggggggg....", "...gggggggggg.gg", "..ggggggggggg.gg", ".gggggggggggggg.", "..gggggggggggg..", "...gg.....gg....", "...gg.....gg...."] },
  ] },
  { n: "Fruit", items: [
    { n: "Apple", p: [".....b.....", "....bg.....", "..rrr.rrr..", ".rwrrrrrrr.", ".rrrrrrrrr.", ".rrrrrrrrr.", "..rrrrrrr..", "...rr.rr..."] },
    { n: "Cherries", p: ["......gg.....", ".....g..g....", "....g....g...", "...g......g..", "..rrr....rrr.", ".rrrrr..rrrrr", ".rwrrr..rwrrr", "..rrr....rrr."] },
    { n: "Banana", p: ["..........b", ".........yy", "........yyy", ".......yyy.", "b....yyyy..", ".yyyyyyy...", "..yyyyy...."] },
    { n: "Watermelon", p: ["rrrrrrrrrrrrrrr", ".rrrkrrrrrkrrr.", "..rrrrrkrrrrr..", "...lllllllll...", "....ggggggg...."] },
    { n: "Strawberry", p: ["...g.g.g...", "....ggg....", "..rrrrrrr..", ".rrwrrrwrr.", ".rrrrrwrrr.", "..rwrrrrr..", "...rrrrr...", "....rrr...."] },
  ] },
  { n: "Space", items: [
    { n: "Rocket", p: ["....r...........", "....rr..........", "yo..rsssssssss..", "yoossssccsssssrr", "yoossssccsssssrr", "yo..rsssssssss..", "....rr..........", "....r..........."] },
    { n: "Planet", p: [".......ooooo.......", ".....ooooooooo..yy.", "...yyyyyyyyyyyyy...", ".yy..ooooooooo.....", ".......ooooo......."] },
    { n: "Star", p: ["....y....", "....y....", "...yyy...", "yyyyyyyyy", ".yyyyyyy.", "..yyyyy..", ".yyy.yyy.", ".y.....y."] },
    { n: "Moon", p: ["...yyy.......", "..yy.........", ".yy.......y..", ".yy......yyy.", ".yy.......y..", "..yy.........", "...yyy......."] },
    { n: "UFO", p: [".....ccc.....", "....ccccc....", "..sssssssss..", ".sysssysssys.", "..sssssssss..", "....g...g....", "...g.....g..."] },
  ] },
];
/** every collectable card, with the index of its set */
export const ART: ArtDef[] = SETS.flatMap((st, si) => st.items.map(a => ({ ...a, set: si })));
