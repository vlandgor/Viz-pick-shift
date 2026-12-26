// ---------------------------------------------------------------------------
// Everything to tune: the labels, the odds and how many batches can wait.
// ---------------------------------------------------------------------------
import type { LabelDef, Rarity } from "../core/types";

export const RAR: Rarity[] = [
  { n: "Common", c: "#6b6f76" },
  { n: "Uncommon", c: "#2f9e44" },
  { n: "Rare", c: "#1c7ed6" },
  { n: "Epic", c: "#8e44ec" },
  { n: "Legendary", c: "#f08c00" },
];

/** a batch is one print run: one entry per label, in reveal order. each entry is the chance
 *  (out of 100) of every rarity in RAR order. the best label always comes last */
export const BATCH: number[][] = [
  [100, 0, 0, 0, 0],
  [100, 0, 0, 0, 0],
  [100, 0, 0, 0, 0],
  [0, 100, 0, 0, 0],
  [0, 0, 65, 25, 10],
];
/** the show pack (dev options): a normal batch, but the last label is always a legendary */
export const SHOW_BATCH: number[][] = [...BATCH.slice(0, -1), [0, 0, 0, 0, 100]];
/** one free batch a day. missed days wait, up to this many batches */
export const MAX_WAITING = 3;

/** print mistakes. a misprint fills the same place in the book, it is just rarer.
 *  index 0 is a clean print */
export const MISPRINTS = ["", "Faded", "Crooked", "Cut off", "Double printed"];
export const MISPRINT_ODDS = 0.05;

/** a reprint: this many spares of one colour become one label a colour higher */
export const REPRINT_COST = 5;
/** spares of one single label let you choose the new one, up to this colour (index into RAR).
 *  anything above it is always random, so the legendaries stay special */
export const REPRINT_CHOOSE_MAX = 3;

/** colours used in the pictures, one letter each ('.' = empty) */
export const PALETTE: Record<string, string> = {
  r: "#e03131", m: "#a61e4d", p: "#f783ac", y: "#f5b700", o: "#f76707", g: "#2f9e44", l: "#8ce99a",
  b: "#7c4a1e", w: "#ffffff", v: "#7048e8", k: "#343a40", s: "#868e96", c: "#22b8cf", u: "#1c7ed6",
};

export const SET_NAME = "Produce cooler";
/** the first set. to rename a label just change `n` (up to about 13 letters fit).
 *  never change or reuse an `id`: saved books and swap codes point at it. it must stay 1-255.
 *  a label with `art` shows a picture (up to 19x8 squares), the others the two-block code */
export const LABELS: LabelDef[] = [
  { id: 1, n: "ROMAINE HRTS", r: 0 },
  { id: 2, n: "ICEBERG LTTC", r: 0 },
  { id: 3, n: "BBY SPNCH 5OZ", r: 0 },
  { id: 4, n: "CARROTS 2LB", r: 0 },
  { id: 5, n: "CELERY", r: 0 },
  { id: 6, n: "BRCCLI CRWN", r: 0 },
  { id: 7, n: "CAULIFLOWER", r: 0 },
  { id: 8, n: "CUCUMBER", r: 0 },
  { id: 9, n: "GRN CABBAGE", r: 0 },
  { id: 10, n: "GRN ONIONS", r: 0 },
  { id: 11, n: "RED GRAPES", r: 0 },
  { id: 12, n: "BLACKBRRY 6OZ", r: 0 },
  { id: 13, n: "BLUEBRRY 1PT", r: 1 },
  { id: 14, n: "RASPBRRY 6OZ", r: 1 },
  { id: 15, n: "ASPARAGUS", r: 1 },
  { id: 16, n: "MUSHRM 8OZ", r: 1 },
  { id: 17, n: "KALE BNCH", r: 1 },
  { id: 18, n: "CILANTRO", r: 1 },
  { id: 19, n: "BELL PPR 3CT", r: 1 },
  { id: 20, n: "SALAD KIT", r: 1 },
  { id: 21, n: "Apple", r: 2, art: [".....b.....", "....bg.....", "..rrr.rrr..", ".rwrrrrrrr.", ".rrrrrrrrr.", ".rrrrrrrrr.", "..rrrrrrr..", "...rr.rr..."] },
  { id: 22, n: "Cherries", r: 2, art: ["......gg.....", ".....g..g....", "....g....g...", "...g......g..", "..rrr....rrr.", ".rrrrr..rrrrr", ".rwrrr..rwrrr", "..rrr....rrr."] },
  { id: 23, n: "Banana", r: 2, art: ["..........b", ".........yy", "........yyy", ".......yyy.", "b....yyyy..", ".yyyyyyy...", "..yyyyy...."] },
  { id: 24, n: "Watermelon", r: 2, art: ["rrrrrrrrrrrrrrr", ".rrrkrrrrrkrrr.", "..rrrrrkrrrrr..", "...lllllllll...", "....ggggggg...."] },
  { id: 25, n: "Strawberry", r: 2, art: ["...g.g.g...", "....ggg....", "..rrrrrrr..", ".rrwrrrwrr.", ".rrrrrwrrr.", "..rwrrrrr..", "...rrrrr...", "....rrr...."] },
  { id: 26, n: "Cat", r: 3, art: [".k...k..........", ".kk.kk..........", ".kkkkk......k...", ".k.k.k.......k..", ".kkkkkkkkkkkkk..", "..kkkkkkkkkkk...", "..kk.kk..kk.kk..", "..k..k...k..k..."] },
  { id: 27, n: "Snail", r: 3, art: ["..........b..b..", "...bbbb....b.b..", "..bb..bb...bbb..", ".bb.bb.bb..bbbb.", ".bb.b..bb.bbbbb.", ".bb.bbbb.bbbbbb.", "bbbbbbbbbbbbbbbb", "................"] },
  { id: 28, n: "Turtle", r: 3, art: [".....gggggg.....", "....gggggggg....", "...gggggggggg.gg", "..ggggggggggg.gg", ".gggggggggggggg.", "..gggggggggggg..", "...gg.....gg....", "...gg.....gg...."] },
  { id: 29, n: "Whale", r: 4, art: [".........u.u....", "..........u.....", "...uuuuuuuuu....", ".uuuuuuuuuuu...u", "uuu.uuuuuuuuu.uu", "uuuuuuuuuuuuu.u.", ".uuuuuuuuuuuu...", "...uuuuuuu......"] },
  { id: 30, n: "UFO", r: 4, art: [".....ccc.....", "....ccccc....", "..sssssssss..", ".sysssysssys.", "..sssssssss..", "....g...g....", "...g.....g..."] },
];
