// ---------------------------------------------------------------------------
// Every number and list the game is built from. All of these are first guesses to tune.
// ---------------------------------------------------------------------------
import type { Dept, PackDef, Rarity, UpgradeDef, Animal } from "../core/types";

/** shifts in one run */
export const SHIFTS = 15;
export const START_CASH = 40;
export const BASE_SLOTS = 8;
export const BASE_TRUCK = 3;

/** the sheets you can order at the end of a shift. un = lifetime sales needed to unlock */
export const PACKS: PackDef[] = [
  { n: "Starter sheet", c: 40, k: 3, m: 1, min: 0, bump: 0, ab: 0, un: 0, col: "#6b6f76" },
  { n: "Stock sheet", c: 120, k: 4, m: 2, min: 0, bump: .3, ab: .01, un: 200, col: "#2f9e44" },
  { n: "Premium sheet", c: 350, k: 4, m: 5, min: 1, bump: .3, ab: .03, un: 800, col: "#1c7ed6" },
  { n: "Collector sheet", c: 1500, k: 5, m: 12, min: 2, bump: .35, ab: .06, un: 3000, col: "#8e44ec" },
  { n: "Vault sheet", c: 5500, k: 5, m: 30, min: 3, bump: .4, ab: .1, un: 10000, col: "#f08c00" },
];
/** a sheet aimed at one department costs this much more */
export const DEPT_SHEET_X = 1.25;

export const UPG: UpgradeDef[] = [
  { k: "slots", n: "Extra shelving", d: "+2 shelf slots.", c: [60, 120, 200, 320, 500, 800] },
  { k: "truck", n: "Bigger truck", d: "+1 case on every truck.", c: [80, 160, 280] },
  { k: "fresh", n: "Cold room", d: "New cases last 1 shift longer.", c: [70, 150] },
  { k: "luck", n: "Lucky scanner", d: "Better rarity and animal odds on new cases.", c: [90, 180, 320] },
];

/** w = weight out of 100, m = rarity multiplier on the price */
export const RAR: Rarity[] = [
  { n: "Common", c: "#6b6f76", w: 55, m: 1 },
  { n: "Uncommon", c: "#2f9e44", w: 25, m: 2 },
  { n: "Rare", c: "#1c7ed6", w: 12, m: 3 },
  { n: "Epic", c: "#8e44ec", w: 6, m: 5 },
  { n: "Legendary", c: "#f08c00", w: 2, m: 10 },
];
/** a rare animal code multiplies the price by this */
export const ANIMAL_X = 5;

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

/** collections: cash for finishing a set, and sale multipliers */
export const SET_BONUS = 200, EXTRA_X = 2, DONE_X = 1.25, DONE_EXTRA_X = 3;

/** rare animal codes: 16x8 pixel art, '#' = lit */
export const ANIMALS: Animal[] = [
  { n: "Fish", p: ["................", "....###.........", "..#######....##.", ".##.######..###.", ".###########.##..", ".#########..###..", "..#######....##.", "....###........."] },
  { n: "Cat", p: [".#...#..........", ".##.##..........", ".#####......#...", ".#.#.#.......#..", ".#############..", "..###########...", "..##.##..##.##..", "..#..#...#..#..."] },
  { n: "Snail", p: ["..........#..#..", "...####....#.#..", "..##..##...###..", ".##.##.##..####.", ".##.#..##.#####.", ".##.####.######.", "################", "................"] },
  { n: "Whale", p: [".........#.#....", "..........#.....", "...#########....", ".###########...#", "###.#########.##", "#############.#.", ".############...", "...#######......"] },
  { n: "Turtle", p: [".....######.....", "....########....", "...##########.##", "..###########.##", ".##############.", "..############..", "...##.....##....", "...##.....##...."] },
];
