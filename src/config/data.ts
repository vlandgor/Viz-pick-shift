// ---------------------------------------------------------------------------
// Every number and list the game is built from. All of these are first guesses to tune.
// ---------------------------------------------------------------------------
import type { ArtDef, Dept, PackDef, Rarity, SetDef, UpgradeDef } from "../core/types";

/** shifts in one run */
export const SHIFTS = 15;
export const START_CASH = 150;
export const BASE_SLOTS = 8;
/** cases on the free standard truck each shift (Bigger truck adds TRUCK_STEP per level) */
export const BASE_TRUCK = 20, TRUCK_STEP = 3;

/** the sheets you can order at the end of a shift. un = lifetime sales needed to unlock */
export const PACKS: PackDef[] = [
  { n: "Starter sheet", c: 150, k: 20, m: 1, min: 0, bump: 0, ab: 0, un: 0, col: "#6b6f76" },
  { n: "Stock sheet", c: 300, k: 22, m: 2, min: 0, bump: .3, ab: .01, un: 1000, col: "#2f9e44" },
  { n: "Premium sheet", c: 1000, k: 24, m: 5, min: 1, bump: .3, ab: .02, un: 3000, col: "#1c7ed6" },
  { n: "Collector sheet", c: 4000, k: 26, m: 12, min: 2, bump: .35, ab: .04, un: 10000, col: "#8e44ec" },
  { n: "Vault sheet", c: 18000, k: 30, m: 30, min: 3, bump: .4, ab: .06, un: 40000, col: "#f08c00" },
];
/** a sheet aimed at one department costs this much more */
export const DEPT_SHEET_X = 1.25;

export const UPG: UpgradeDef[] = [
  { k: "slots", n: "Extra shelving", d: "+2 shelf slots.", c: [300, 600, 1000, 1600, 2500, 4000] },
  { k: "truck", n: "Bigger truck", d: "+3 cases on every truck.", c: [400, 800, 1400] },
  { k: "fresh", n: "Cold room", d: "New cases last 1 shift longer.", c: [350, 750] },
  { k: "luck", n: "Lucky scanner", d: "Better rarity and collectable odds on new cases.", c: [450, 900, 1600] },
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
export const SET_BONUS = 1000, EXTRA_X = 2, DONE_EXTRA_X = 3;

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
