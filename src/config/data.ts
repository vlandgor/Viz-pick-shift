// ---------------------------------------------------------------------------
// Everything to tune: the labels, the odds and how many batches can wait.
// ---------------------------------------------------------------------------
import type { LabelDef, Rarity, SetDef } from "../core/types";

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
  t: "#dda15e", n: "#a9672b", e: "#ffe69a", h: "#ced4da", i: "#f8f9fa",
};

/** the collections. each has its own page in the book, and a batch is printed from one of them.
 *  `from` is the id of its first label: a set runs up to the next one's `from`.
 *  saves keep a set's place in this list, so add new sets at the end */
export const SETS: SetDef[] = [
  { n: "Produce cooler", short: "Produce", from: 1 },
  { n: "Bakery", short: "Bakery", from: 31 },
  { n: "Meat", short: "Meat", from: 61 },
  { n: "Dairy", short: "Dairy", from: 91 },
];
/** every label of every set, 30 to a set. to rename a label just change `n` (up to about 13 letters fit).
 *  never change or reuse an `id`: saved books and swap codes point at it. it must stay 1-255.
 *  a label with `art` shows a picture (up to 19x8 squares), the others the two-block code */
export const LABELS: LabelDef[] = [
  // Produce cooler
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
  { id: 26, n: "Cat", r: 3, art: [".k...k..........", ".kk.kk..........", ".kkkkk......k...", ".kwkwk.......k..", ".kkkkkkkkkkkkk..", "..kkkkkkkkkkk...", "..kk.kk..kk.kk..", "..k..k...k..k..."] },
  { id: 27, n: "Snail", r: 3, art: ["..........b..b..", "...bbbb....b.b..", "..bb..bb...bbb..", ".bb.bb.bb..bbbb.", ".bb.b..bb.bbbbb.", ".bb.bbbb.bbbbbb.", "bbbbbbbbbbbbbbbb", "................"] },
  { id: 28, n: "Turtle", r: 3, art: [".....gggggg.....", "....gggggggg....", "...gggggggggg.gg", "..ggggggggggg.gg", ".gggggggggggggg.", "..gggggggggggg..", "...gg.....gg....", "...gg.....gg...."] },
  { id: 29, n: "Whale", r: 4, art: [".........u.u....", "..........u.....", "...uuuuuuuuu....", ".uuuuuuuuuuu...u", "uuuwuuuuuuuuu.uu", "uuuuuuuuuuuuu.u.", ".uuuuuuuuuuuu...", "...uuuuuuu......"] },
  { id: 30, n: "UFO", r: 4, art: [".....ccc.....", "....ccccc....", "..sssssssss..", ".sysssysssys.", "..sssssssss..", "....g...g....", "...g.....g..."] },
  // Bakery
  { id: 31, n: "WHITE BREAD", r: 0 },
  { id: 32, n: "WHEAT BREAD", r: 0 },
  { id: 33, n: "ITALIAN BREAD", r: 0 },
  { id: 34, n: "FRNCH BREAD", r: 0 },
  { id: 35, n: "HMBRGR BUNS", r: 0 },
  { id: 36, n: "HOT DOG BUNS", r: 0 },
  { id: 37, n: "DINNER ROLLS", r: 0 },
  { id: 38, n: "SANDWCH ROLLS", r: 0 },
  { id: 39, n: "BAGELS 6CT", r: 0 },
  { id: 40, n: "ENGLSH MUFFNS", r: 0 },
  { id: 41, n: "FLR TORTILLAS", r: 0 },
  { id: 42, n: "PITA BREAD", r: 0 },
  { id: 43, n: "SOURDOUGH", r: 1 },
  { id: 44, n: "CROISSANT 6CT", r: 1 },
  { id: 45, n: "CINN ROLLS", r: 1 },
  { id: 46, n: "BLBRY MUFFINS", r: 1 },
  { id: 47, n: "BANANA BREAD", r: 1 },
  { id: 48, n: "COFFEE CAKE", r: 1 },
  { id: 49, n: "ANGEL FOOD", r: 1 },
  { id: 50, n: "BROWNIE BITES", r: 1 },
  { id: 51, n: "Donut", r: 2, art: ["....ppppp....", "..ppwpppcpp..", ".pppppppppyp.", ".pyppp.ppppp.", ".pppp...pppp.", ".tpppp.pppwt.", "..ttppppptt..", "....ttttt...."] },
  { id: 52, n: "Cupcake", r: 2, art: [".....r.....", "....ppp....", "...ppwpp...", "..ppppypp..", ".pcpppppwp.", "..uuuuuuu..", "..ucucucu..", "...cucuc..."] },
  { id: 53, n: "Pretzel", r: 2, art: ["..nnnn...nnnn..", ".nn..nn.nn..nn.", ".n....nnn....n.", ".nw...nwn...wn.", "..nn.nn.nn.nn..", "...nnn...nnn...", "..nwnnnwnnnwn..", "..nn.nnnnn.nn.."] },
  { id: 54, n: "Cookie", r: 2, art: ["...tttt....", "..ttbtt....", ".tttttt....", ".tbttttt.t.", ".ttttbttbt.", ".ttttttttt.", "..tbtttbt..", "...ttttt..."] },
  { id: 55, n: "Birthday Cake", r: 2, art: ["...y...y...y...", "...r...u...g...", "..ppppppppppp..", "..pwppwppwppp..", "..ttttttttttt..", "..ppppppppppp..", "..ttttttttttt..", ".sssssssssssss."] },
  { id: 56, n: "Duck", r: 3, art: ["...yyyy.......", "..ykyyyy......", "oooyyyyy......", "...yyyy.....y.", "..yyyyyyyyyyy.", ".yyyyyyooyyyy.", ".yyyyyoooyyy..", "...yyyyyyyy..."] },
  { id: 57, n: "Bee", r: 3, art: ["......cc..cc...", ".....cccc.ccc..", "......ccccc....", "...yykkyykky...", "..ykykkyykkyk..", "..yyykkyykkykk.", "..yyykkyykkyk..", "...yykkyykky..."] },
  { id: 58, n: "Hedgehog", r: 3, art: [".....b.b.b.b....", "....bbbbbbbbb...", "...bbbbbbbbbbb..", "..ttbbbbbbbbbbb.", ".tktbbbbbbbbbbb.", "kttttbbbbbbbbbb.", ".tttttttttttttt.", "...tt..tt..tt..."] },
  { id: 59, n: "Gingerbread", r: 4, art: ["....bbb....", "...bkbkb...", "...bbrbb...", ".ibbbbbbbi.", ".ibbbgbbbi.", "...bbrbb...", "..bbb.bbb..", "..iii.iii.."] },
  { id: 60, n: "Dragon", r: 4, art: [".....g.g....vvv....", "....ggggg..vvvv....", "yo.ggkggg.vvvvv...g", "royggggggggvvv...gg", "yo...ggggggggggggg.", ".....ggllllggggg...", "......gllllggg.....", "......gg...gg......"] },

  // Meat
  { id: 61, n: "GRND BEEF 1LB", r: 0 },
  { id: 62, n: "GRND TURKEY", r: 0 },
  { id: 63, n: "CHKN BREAST", r: 0 },
  { id: 64, n: "CHKN THIGHS", r: 0 },
  { id: 65, n: "CHKN WINGS", r: 0 },
  { id: 66, n: "WHOLE CHKN", r: 0 },
  { id: 67, n: "PORK CHOPS", r: 0 },
  { id: 68, n: "PORK LOIN", r: 0 },
  { id: 69, n: "STEW MEAT", r: 0 },
  { id: 70, n: "BRKFST SAUSGE", r: 0 },
  { id: 71, n: "BRATWURST", r: 0 },
  { id: 72, n: "HOT DOGS 8CT", r: 0 },
  { id: 73, n: "RIBEYE", r: 1 },
  { id: 74, n: "NY STRIP", r: 1 },
  { id: 75, n: "SIRLOIN TIP", r: 1 },
  { id: 76, n: "BEEF BRISKET", r: 1 },
  { id: 77, n: "CHUCK ROAST", r: 1 },
  { id: 78, n: "BABY BACK RIB", r: 1 },
  { id: 79, n: "LAMB CHOPS", r: 1 },
  { id: 80, n: "CORNED BEEF", r: 1 },
  { id: 81, n: "Steak", r: 2, art: ["...mmmmmm.....", "..mrrrrrrmmm..", ".mrrriirrrrrm.", ".mrrriiirrrrrm", ".mrrrrirrprrrm", ".mrrprirrrrrm.", "..mrrrirrrmm..", "...mmmmmmm...."] },
  { id: 82, n: "Bacon", r: 2, art: ["mmm...mmm...mmm...", "pppmmmpppmmmpppmmm", "rrrppprrrppprrrppp", "...rrr...rrr...rrr", "mmm...mmm...mmm...", "pppmmmpppmmmpppmmm", "rrrppprrrppprrrppp", "...rrr...rrr...rrr"] },
  { id: 83, n: "Drumstick", r: 2, art: ["...bbbbb.......", "..bttbbbbb.....", ".bttbbbbbbb..hh", ".btbbbbbbbbb.hh", ".bbbbbbbbbbhhh.", ".bbbbbbbbbb..hh", "..bbbbbbbb...hh", "....bbbb......."] },
  { id: 84, n: "Ham", r: 2, art: ["....bbbbbb......", "..ppppbbbbbb....", ".ppppppbbtbbb...", ".pphhpppbbbbbbhh", ".pphhpppbbtbbhhh", ".ppppppbbbbbb.hh", "..ppppbbbbbb....", "....bbbbbb......"] },
  { id: 85, n: "Kebab", r: 2, art: ["...bbb.gg.bbb.rr...", "...btb.gg.btb.rr...", "sssbbbsggsbbbsrrsss", "...bbb.gg.bbb.rr...", "...................", "...rr.bbb.gg.bbb...", "sssrrsbtbsggsbtbsss", "...rr.bbb.gg.bbb..."] },
  { id: 86, n: "Bulldog", r: 3, art: [".bb.......bb.", ".bbbtttttbbb.", "..ttttttttt..", "..tktttttkt..", "..tttkkkttt..", ".ttttikitttt.", ".ttitttttitt.", "..rrrryrrrr.."] },
  { id: 87, n: "Fox", r: 3, art: [".oo.......oo.", ".ooo.....ooo.", ".ooooooooooo.", ".ookoooookoo.", ".iiooooooiii.", "..iiioooiii..", "...iiikiii...", ".....iii....."] },
  { id: 88, n: "Crocodile", r: 3, art: [".....ggg...........", "....ggkgg.g.g.g....", ".gggggggggggggggg..", ".gigigiggggggggggg.", ".rrrrrrgggggggggggg", ".igigigggllllggg.gg", ".ggggggggggggggg...", "......gg....gg....."] },
  { id: 89, n: "T-Rex", r: 4, art: ["..ggggg..........", ".ggkgggg.........", ".ggggggg.........", ".igig.ggg.......g", "..gggggggggg...gg", "....g.gggggggggg.", "......gggggggg...", "......gg..gg....."] },
  { id: 90, n: "Shark", r: 4, art: ["........ss........", ".......sss......s.", "....sssssssss..ss.", "..sssssssssssssss.", ".sskssssssssssss..", "sssssssssssss.sss.", ".ririssiiiii...ss.", "...iiiiiss........"] },

  // Dairy
  { id: 91, n: "WHOLE MILK GL", r: 0 },
  { id: 92, n: "2% MILK GAL", r: 0 },
  { id: 93, n: "SKIM MILK GAL", r: 0 },
  { id: 94, n: "HALF AND HALF", r: 0 },
  { id: 95, n: "LRG EGGS 12CT", r: 0 },
  { id: 96, n: "MARGARINE", r: 0 },
  { id: 97, n: "SOUR CREAM", r: 0 },
  { id: 98, n: "COTTAGE CHS", r: 0 },
  { id: 99, n: "CREAM CHEESE", r: 0 },
  { id: 100, n: "SHRD CHEDDAR", r: 0 },
  { id: 101, n: "AMERCN SLICES", r: 0 },
  { id: 102, n: "PLN YOGURT", r: 0 },
  { id: 103, n: "GREEK YOGURT", r: 1 },
  { id: 104, n: "CHOC MILK", r: 1 },
  { id: 105, n: "OAT MILK", r: 1 },
  { id: 106, n: "COFFEE CRMR", r: 1 },
  { id: 107, n: "WHIPPED CREAM", r: 1 },
  { id: 108, n: "STRING CHEESE", r: 1 },
  { id: 109, n: "FRSH MOZZ", r: 1 },
  { id: 110, n: "BROWN EGGS", r: 1 },
  { id: 111, n: "Cheese", r: 2, art: ["..........yyy..", ".......yyyyyy..", "....yyyyyyyyy..", ".yyyyyyyyyyyy..", ".oooooooooooo..", ".yyooyyyyyyyy..", ".yyooyyyyooyy..", ".yyyyyyyyooyy.."] },
  { id: 112, n: "Milk Carton", r: 2, art: ["...uuuuu...", "..uuuuuuu..", ".iiiiiiiii.", ".ikkiiiiii.", ".ikkkiiiii.", ".iiiiikkii.", ".iiiiiikii.", ".uuuuuuuuu."] },
  { id: 113, n: "Fried Egg", r: 2, art: ["....hhhhh....", "..hhiiiiihh..", ".hiiiyyyiiih.", ".hiiywyyyiih.", "hiiiyyyyyiih.", ".hiiiyyyiiiih", "..hhiiiiihhh.", "....hhhhh...."] },
  { id: 114, n: "Butter", r: 2, art: ["...eeeeeeeeeeee.", "..eeeeeeeeeeeey.", ".yyyyoyyyyyyyyy.", ".yyyyoyyyyyyyyy.", ".yyyyoyyyyyyyy..", "ssssssssssssssss", "..ssssssssssss.."] },
  { id: 115, n: "Milkshake", r: 2, art: [".......uu..", "....r.u....", "...iiiii...", "..iiiiiii..", "..ppppppp..", "..pwppppp..", "...ppppp...", "...sssss..."] },
  { id: 116, n: "Cow", r: 3, art: ["..s.......s..", "..ss.....ss..", "kkkkkiiiiikkk", "..kkkkiiiii..", "..kikkiikii..", "..iiiiiiiii..", "..ppppppppp..", "..ppkpppkpp.."] },
  { id: 117, n: "Mouse", r: 3, art: ["....sss.........", "...sppps........", "..ssppppsss.....", ".sskssssssss...p", "psssssssssssss.p", ".sssssssssssss.p", "...ssssssssssspp", "...pp....pp....."] },
  { id: 118, n: "Chick", r: 3, art: ["...yyyyy...", "..yyyyyyy..", "..ykyyyky..", "..yyyoyyy..", ".yyyyyyyyy.", ".iyiyiyiyi.", ".iiiiiiiii.", "..iiiiiii.."] },
  { id: 119, n: "Cheese Moon", r: 4, art: ["....yyyy.....", "..yyyoo...y..", "..yoyy.......", ".yyyy......y.", ".yyoy........", ".yyyyy....y..", "..yyoyyyyyy..", "....yyyyy...."] },
  { id: 120, n: "Yeti", r: 4, art: ["....iiiii....", "...iccccci...", "...ickckci...", "..iicccccii..", ".iiiikkkiiii.", ".ii.iiiii.ii.", ".cc.iiiii.cc.", "....ii.ii...."] },
];
