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

/** a batch is one print run: this many labels, in the order they were rolled */
export const BATCH_SIZE = 5;
/** the chance (out of 100) of every rarity in RAR order. each label of a batch rolls on its own,
 *  but a batch is never all commons */
export const ODDS = [60, 25, 12, 2.5, 0.5];
/** bad luck has a limit: after this many batches in a row without a legendary, the next one has one */
export const LEGENDARY_AFTER = 69;
/** a new book starts with this many batches. then there is one a day */
export const START_BATCHES = 3;
/** batches that are not printed wait, up to this many */
export const MAX_WAITING = 5;
/** open the game this many days in a row and you get a free batch. then the count starts again */
export const STREAK_DAYS = 3;
/** the best colour in a free batch (index into RAR), so the big labels stay special */
export const FREE_BEST = 2;

/** special prints: a label where the printer went wrong. the game keeps them a secret: it never
 *  names the kind, the odds or how many there are. every label rolls on its own, and nothing is
 *  ever guaranteed. odds = the chance for each label, codeOnly = only on labels with the two-block
 *  code. saves and swap codes hold the place in this list, so only add at the end, 8 at most.
 *  a twin is not a mistake: the same block came out twice, like a nice number on a bus ticket. it is
 *  an ordinary label with a small tag */
export const PRINTS: { n: string; odds: number; codeOnly?: boolean }[] = [
  { n: "clean", odds: 0 },
  // these two are not printed any more, but whoever has one keeps it
  { n: "faded", odds: 0 },
  { n: "crooked", odds: 0 },
  { n: "bad cut", odds: 1 / 300 },
  { n: "double print", odds: 1 / 300 },
  { n: "negative", odds: 1 / 500 },
  { n: "twin", odds: 1 / 500, codeOnly: true },
];
/** the place of the twin in PRINTS */
export const TWIN = 6;
/** is this print a special one? a clean label and a twin are ordinary */
export const isSpecial = (v: number) => v > 0 && v !== TWIN;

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

/** the inks of a picture, for Rare, Epic and Legendary (render/label.ts): white on the colour of the
 *  label, like the squares of a code. four strengths: for the colours of the picture that are darker
 *  than its most used one, the most used one, the lighter ones and the whites */
export const WHITES = [["#9ccbf7", "#ffffff", "#cfe6fb", "#ffffff"], ["#cdb0fb", "#ffffff", "#dcc8fc", "#ffffff"], ["#ffd98c", "#ffffff", "#ffedc2", "#ffffff"]];
/** the same for a picture that is mostly white already, such as the milk carton */
export const WHITES_PALE = [["#0f4c8a", "#8ec5f7", "#d8ebfd", "#ffffff"], ["#4a1790", "#c9a6ff", "#e8dafe", "#ffffff"], ["#8a4b00", "#ffd98c", "#ffedc2", "#ffffff"]];
/** the same for a negative print: the colour of the label on a white area. a Legendary has its
 *  hologram there, so these only shade it */
export const COLOURS = [["#0f4c8a", "#1c7ed6", "#7ab8f0", "#cfe6fb"], ["#5a1fa8", "#8e44ec", "#b98af5", "#e3d3fd"], ["#7a400080", "#0000", "#ffffff66", "#ffffff99"]];

/** the collections. each has its own page in the book, and a batch is a mix of all of them.
 *  `from` is the id of its first label: a set runs up to the next one's `from`,
 *  which leaves room for 50 labels each.
 *  saves keep a set's place in this list, so add new sets at the end */
export const SETS: SetDef[] = [
  { n: "Produce cooler", short: "Produce", from: 1, cover: 21 },
  { n: "Bakery", short: "Bakery", from: 51, cover: 71 },
  { n: "Meat", short: "Meat", from: 101, cover: 114 },
  { n: "Dairy", short: "Dairy", from: 151, cover: 168 },
];
/** every label of every set. to rename a label just change `n` (up to about 13 letters fit).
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
  { id: 31, n: "RUSSET 5LB", r: 0 },
  { id: 32, n: "YLW ONIONS", r: 0 },
  { id: 33, n: "ROMA TOMATO", r: 0 },
  { id: 34, n: "SWT CORN", r: 0 },
  { id: 35, n: "ZUCCHINI", r: 0 },
  { id: 36, n: "GRN BEANS", r: 0 },
  { id: 37, n: "AVOCADO", r: 1 },
  { id: 38, n: "BRSSL SPRTS", r: 1 },
  { id: 39, n: "SWT POTATO", r: 1 },
  { id: 40, n: "Pineapple", r: 2, art: ["...g.g.g...", "....ggg....", "...ggggg...", "...yoyoy...", "..yoyoyoy..", "..oyoyoyo..", "..yoyoyoy..", "...oyoyo..."] },
  // Bakery
  { id: 51, n: "WHITE BREAD", r: 0 },
  { id: 52, n: "WHEAT BREAD", r: 0 },
  { id: 53, n: "ITALIAN BREAD", r: 0 },
  { id: 54, n: "FRNCH BREAD", r: 0 },
  { id: 55, n: "HMBRGR BUNS", r: 0 },
  { id: 56, n: "HOT DOG BUNS", r: 0 },
  { id: 57, n: "DINNER ROLLS", r: 0 },
  { id: 58, n: "SANDWCH ROLLS", r: 0 },
  { id: 59, n: "BAGELS 6CT", r: 0 },
  { id: 60, n: "ENGLSH MUFFNS", r: 0 },
  { id: 61, n: "FLR TORTILLAS", r: 0 },
  { id: 62, n: "PITA BREAD", r: 0 },
  { id: 63, n: "SOURDOUGH", r: 1 },
  { id: 64, n: "CROISSANT 6CT", r: 1 },
  { id: 65, n: "CINN ROLLS", r: 1 },
  { id: 66, n: "BLBRY MUFFINS", r: 1 },
  { id: 67, n: "BANANA BREAD", r: 1 },
  { id: 68, n: "COFFEE CAKE", r: 1 },
  { id: 69, n: "ANGEL FOOD", r: 1 },
  { id: 70, n: "BROWNIE BITES", r: 1 },
  { id: 71, n: "Donut", r: 2, art: ["....ppppp....", "..ppwpppcpp..", ".pppppppppyp.", ".pyppp.ppppp.", ".pppp...pppp.", ".tpppp.pppwt.", "..ttppppptt..", "....ttttt...."] },
  { id: 72, n: "Cupcake", r: 2, art: [".....r.....", "....ppp....", "...ppwpp...", "..ppppypp..", ".pcpppppwp.", "..uuuuuuu..", "..ucucucu..", "...cucuc..."] },
  { id: 73, n: "Pretzel", r: 2, art: ["..nnnn...nnnn..", ".nn..nn.nn..nn.", ".n....nnn....n.", ".nw...nwn...wn.", "..nn.nn.nn.nn..", "...nnn...nnn...", "..nwnnnwnnnwn..", "..nn.nnnnn.nn.."] },
  { id: 74, n: "Cookie", r: 2, art: ["...tttt....", "..ttbtt....", ".tttttt....", ".tbttttt.t.", ".ttttbttbt.", ".ttttttttt.", "..tbtttbt..", "...ttttt..."] },
  { id: 75, n: "Birthday Cake", r: 2, art: ["...y...y...y...", "...r...u...g...", "..ppppppppppp..", "..pwppwppwppp..", "..ttttttttttt..", "..ppppppppppp..", "..ttttttttttt..", ".sssssssssssss."] },
  { id: 76, n: "Duck", r: 3, art: ["...yyyy.......", "..ykyyyy......", "oooyyyyy......", "...yyyy.....y.", "..yyyyyyyyyyy.", ".yyyyyyooyyyy.", ".yyyyyoooyyy..", "...yyyyyyyy..."] },
  { id: 77, n: "Bee", r: 3, art: ["......cc..cc...", ".....cccc.ccc..", "......ccccc....", "...yykkyykky...", "..ykykkyykkyk..", "..yyykkyykkykk.", "..yyykkyykkyk..", "...yykkyykky..."] },
  { id: 78, n: "Hedgehog", r: 3, art: [".....b.b.b.b....", "....bbbbbbbbb...", "...bbbbbbbbbbb..", "..ttbbbbbbbbbbb.", ".tktbbbbbbbbbbb.", "kttttbbbbbbbbbb.", ".tttttttttttttt.", "...tt..tt..tt..."] },
  { id: 79, n: "Gingerbread", r: 4, art: ["....bbb....", "...bkbkb...", "...bbrbb...", ".ibbbbbbbi.", ".ibbbgbbbi.", "...bbrbb...", "..bbb.bbb..", "..iii.iii.."] },
  { id: 80, n: "Dragon", r: 4, art: [".....g.g....vvv....", "....ggggg..vvvv....", "yo.ggkggg.vvvvv...g", "royggggggggvvv...gg", "yo...ggggggggggggg.", ".....ggllllggggg...", "......gllllggg.....", "......gg...gg......"] },

  // Meat
  { id: 101, n: "GRND BEEF 1LB", r: 0 },
  { id: 102, n: "GRND TURKEY", r: 0 },
  { id: 103, n: "CHKN BREAST", r: 0 },
  { id: 104, n: "CHKN WINGS", r: 0 },
  { id: 105, n: "WHOLE CHKN", r: 0 },
  { id: 106, n: "PORK CHOPS", r: 0 },
  { id: 107, n: "BRKFST SAUSGE", r: 0 },
  { id: 108, n: "HOT DOGS 8CT", r: 0 },
  { id: 109, n: "RIBEYE", r: 1 },
  { id: 110, n: "SIRLOIN TIP", r: 1 },
  { id: 111, n: "BEEF BRISKET", r: 1 },
  { id: 112, n: "BABY BACK RIB", r: 1 },
  { id: 113, n: "LAMB CHOPS", r: 1 },
  { id: 114, n: "Steak", r: 2, art: ["...mmmmmm.....", "..mrrrrrrmmm..", ".mrrriirrrrrm.", ".mrrriiirrrrrm", ".mrrrrirrprrrm", ".mrrprirrrrrm.", "..mrrrirrrmm..", "...mmmmmmm...."] },
  { id: 115, n: "Bacon", r: 2, art: ["mmm...mmm...mmm...", "pppmmmpppmmmpppmmm", "rrrppprrrppprrrppp", "...rrr...rrr...rrr", "mmm...mmm...mmm...", "pppmmmpppmmmpppmmm", "rrrppprrrppprrrppp", "...rrr...rrr...rrr"] },
  { id: 116, n: "Drumstick", r: 2, art: ["...bbbbb.......", "..bttbbbbb.....", ".bttbbbbbbb..hh", ".btbbbbbbbbb.hh", ".bbbbbbbbbbhhh.", ".bbbbbbbbbb..hh", "..bbbbbbbb...hh", "....bbbb......."] },
  { id: 117, n: "Ham", r: 2, art: ["....bbbbbb......", "..ppppbbbbbb....", ".ppppppbbtbbb...", ".pphhpppbbbbbbhh", ".pphhpppbbtbbhhh", ".ppppppbbbbbb.hh", "..ppppbbbbbb....", "....bbbbbb......"] },
  { id: 118, n: "Bulldog", r: 3, art: [".bb.......bb.", ".bbbtttttbbb.", "..ttttttttt..", "..tktttttkt..", "..tttkkkttt..", ".ttttikitttt.", ".ttitttttitt.", "..rrrryrrrr.."] },
  { id: 119, n: "Crocodile", r: 3, art: [".....ggg...........", "....ggkgg.g.g.g....", ".gggggggggggggggg..", ".gigigiggggggggggg.", ".rrrrrrgggggggggggg", ".igigigggllllggg.gg", ".ggggggggggggggg...", "......gg....gg....."] },
  { id: 120, n: "T-Rex", r: 4, art: ["..ggggg..........", ".ggkgggg.........", ".ggggggg.........", ".igig.ggg.......g", "..gggggggggg...gg", "....g.gggggggggg.", "......gggggggg...", "......gg..gg....."] },

  // Dairy
  { id: 151, n: "WHOLE MILK GL", r: 0 },
  { id: 152, n: "2% MILK GAL", r: 0 },
  { id: 153, n: "SKIM MILK GAL", r: 0 },
  { id: 154, n: "HALF AND HALF", r: 0 },
  { id: 155, n: "LRG EGGS 12CT", r: 0 },
  { id: 156, n: "SOUR CREAM", r: 0 },
  { id: 157, n: "COTTAGE CHS", r: 0 },
  { id: 158, n: "CREAM CHEESE", r: 0 },
  { id: 159, n: "SHRD CHEDDAR", r: 0 },
  { id: 160, n: "AMERCN SLICES", r: 0 },
  { id: 161, n: "GREEK YOGURT", r: 1 },
  { id: 162, n: "CHOC MILK", r: 1 },
  { id: 163, n: "COFFEE CRMR", r: 1 },
  { id: 164, n: "WHIPPED CREAM", r: 1 },
  { id: 165, n: "STRING CHEESE", r: 1 },
  { id: 166, n: "BROWN EGGS", r: 1 },
  { id: 167, n: "Cheese", r: 2, art: ["..........yyy..", ".......yyyyyy..", "....yyyyyyyyy..", ".yyyyyyyyyyyy..", ".oooooooooooo..", ".yyooyyyyyyyy..", ".yyooyyyyooyy..", ".yyyyyyyyooyy.."] },
  { id: 168, n: "Milk Carton", r: 2, art: ["...uuuuu...", "..uuuuuuu..", ".iiiiiiiii.", ".ikkiiiiii.", ".ikkkiiiii.", ".iiiiikkii.", ".iiiiiikii.", ".uuuuuuuuu."] },
  { id: 169, n: "Fried Egg", r: 2, art: ["..kkkkkkkk.......", ".kiiiiiiiikk.....", "kiiiyyiiiiiik....", "kiiywyyiiiiikkkkk", "kiiyyyyiiiiikkkkk", "kiiiyyiiiiiik....", ".kiiiiiiiikk.....", "..kkkkkkkk......."] },
  { id: 170, n: "Butter", r: 2, art: ["...eeeeeeeeeeee.", "..eeeeeeeeeeeey.", ".yyyyoyyyyyyyyy.", ".yyyyoyyyyyyyyy.", ".yyyyoyyyyyyyy..", "ssssssssssssssss", "..ssssssssssss.."] },
  { id: 171, n: "Cow", r: 3, art: ["..s.......s..", "..ss.....ss..", "kkkkkiiiiikkk", "..kkkkiiiii..", "..kikkiikii..", "..iiiiiiiii..", "..ppppppppp..", "..ppkpppkpp.."] },
  { id: 172, n: "Mouse", r: 3, art: ["....sss.........", "...sppps........", "..ssppppsss.....", ".sskssssssss...p", "psssssssssssss.p", ".sssssssssssss.p", "...ssssssssssspp", "...pp....pp....."] },
  { id: 173, n: "Chick", r: 3, art: ["...yyyyy...", "..yyyyyyy..", "..ykyyyky..", "..yyyoyyy..", ".yyyyyyyyy.", ".iyiyiyiyi.", ".iiiiiiiii.", "..iiiiiii.."] },
  { id: 174, n: "Cheese Moon", r: 4, art: ["....yyyy.....", "..yyyoo...y..", "..yoyy.......", ".yyyy......y.", ".yyoy........", ".yyyyy....y..", "..yyoyyyyyy..", "....yyyyy...."] },
  { id: 175, n: "Yeti", r: 4, art: ["....iiiii....", "...iccccci...", "...ickckci...", "..iicccccii..", ".iiiikkkiiii.", ".ii.iiiii.ii.", ".cc.iiiii.cc.", "....ii.ii...."] },
];
