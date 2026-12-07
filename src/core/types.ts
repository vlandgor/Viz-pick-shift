export interface Rarity { n: string; c: string; w: number; m: number }
export interface Dept { id: number; n: string }
/** a collectable picture: rows of palette letters, '.' = empty. set = index into SETS */
export interface ArtDef { n: string; p: string[]; set?: number }
export interface SetDef { n: string; items: ArtDef[] }

/** a sheet on the order screen. c cost per case, m value multiplier, min lowest rarity,
 *  bump chance of +1 rarity, ab extra collectable chance */
export interface PackDef { n: string; c: number; m: number; min: number; bump: number; ab: number; col: string }
/** an ordered sheet: the price paid, its size and the department it targets (-1 = any) */
export interface Pack extends PackDef { dept: number; k: number }

/** a goal for moving up a tier. sold = cases sold, earned = lifetime sales in $,
 *  pages = finished book pages, all counted over the whole game */
export type GoalKey = "sold" | "earned" | "pages";
export interface Goal { k: GoalKey; n: number }
export interface TierDef {
  n: string; shelves: number; truck: number; truckStep: number; packs: number;
  market: boolean; deptSheets: boolean; cost: number; req: Goal[]; perks: string[]; ready: boolean;
}

export type UpgradeKey = "slots" | "truck" | "fresh" | "luck";
export interface UpgradeDef { k: UpgradeKey; n: string; d: string; c: number[]; cap: number[] }

/** one case and its label */
export interface Label {
  id: number;
  name: string;
  dept: Dept;
  /** rarity index into RAR */
  ri: number;
  /** collectable picture: index into ART, or -1 for the regular two-block code */
  art: number;
  /** seeds the code pattern and bars, so a label always looks the same */
  seed: number;
  /** regular price of this product as a plain label: before market, rarity and bonuses */
  base: number;
  /** value multiplier of the sheet it came from (1 for the standard truck) */
  sheetX: number;
  /** the sheet it came from, "" for the standard truck */
  src: string;
  /** shifts until it expires; 1 = tonight */
  left: number;
  pack: number;
  upc: string;
  loc: string;
}

export type Phase = "review" | "truck" | "order";

/** one of the store manager's daily tasks. k = what counts: sellN cases sold, sellDept cases of
 *  department d (index into DEPTS) sold, bigSale one sale worth at least n dollars, rare cases of
 *  rarity index >= d sold, earn dollars of sales this shift, fresh = nothing expires tonight.
 *  got = progress, r = reward in $, paid when claimed (or at closing) */
export type TaskKey = "sellN" | "sellDept" | "bigSale" | "rare" | "earn" | "fresh";
export interface Task { k: TaskKey; n: number; d: number; got: number; r: number; done: boolean; paid: boolean }

export interface GameState {
  /** save format, bumped when it changes */
  v: number;
  /** store tier: index into TIERS */
  tier: number;
  shift: number;
  cash: number;
  /** collection book: ART index -> the label in that card's slot */
  book: Record<number, Label>;
  /** department picked for the next sheet, -1 = any */
  packDept: number;
  up: Record<UpgradeKey, number>;
  /** lifetime sales, in $ */
  earned: number;
  packs: number;
  shelf: Label[];
  /** this shift's shelf check, soonest to expire first */
  queue: Label[];
  phase: Phase;
  i: number;
  truck: Label[];
  /** tomorrow's delivery: a sheet, or null for the standard truck */
  next: Pack | null;
  /** market price index per department id, 1 = regular */
  idx: Record<number, number>;
  last: Record<number, number>;
  log: string[];
  news: string;
  soldN: number;
  lost: number;
  /** the best single sale so far (small wins get a toast early on) */
  bestSale: number;
  /** goals toward the next tier already announced, as "tier:index" */
  met: string[];
  /** the manager's tasks for this shift */
  tasks: Task[];
  /** price index per department id at the start of each recent shift, oldest first (Ledger charts) */
  hist: Record<number, number[]>;
}
