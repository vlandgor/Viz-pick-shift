export interface Rarity { n: string; c: string; w: number; m: number }
export interface Dept { id: number; n: string }
/** a collectable picture: rows of palette letters, '.' = empty. set = index into SETS */
export interface ArtDef { n: string; p: string[]; set?: number }
export interface SetDef { n: string; items: ArtDef[] }

/** a sheet on the order screen. c cost, k labels, m value multiplier, min lowest rarity,
 *  bump chance of +1 rarity, ab extra collectable chance, un lifetime sales to unlock */
export interface PackDef { n: string; c: number; k: number; m: number; min: number; bump: number; ab: number; un: number; col: string }
/** an ordered sheet: the price paid and the department it targets (-1 = any) */
export interface Pack extends PackDef { dept: number }

export type UpgradeKey = "slots" | "truck" | "fresh" | "luck";
export interface UpgradeDef { k: UpgradeKey; n: string; d: string; c: number[] }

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

export type Phase = "review" | "truck" | "order" | "done";

export interface GameState {
  shift: number;
  cash: number;
  /** collection book: ART index -> the label in that card's slot */
  book: Record<number, Label>;
  /** department picked for the next sheet, -1 = any */
  packDept: number;
  up: Record<UpgradeKey, number>;
  /** lifetime sales this run (unlocks sheets) */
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
  best: number;
}
