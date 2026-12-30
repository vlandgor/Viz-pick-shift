export interface Rarity { n: string; c: string }
/** a collection. n = full name, short = on its cover, from = id of its first label,
 *  cover = id of the picture label on its cover */
export interface SetDef { n: string; short: string; from: number; cover: number }
/** one label of a set. r = index into RAR, art = rows of palette letters for a picture label */
export interface LabelDef { id: number; n: string; r: number; art?: string[] }

/** one printed label: which one, and which print (index into PRINTS, 0 = clean, see isSpecial) */
export interface Copy { id: number; v: number }

/** a special label you have: the day you got it (see today(), 0 = not known), and from whom if it
 *  was a swap ("" = no name) */
export interface Find extends Copy { day: number; from?: string }

/** a swap both people are looking at. nonce belongs to the first person's offer */
export interface Deal { nonce: number; pid: number; name: string; give: Copy; get: Copy }

/** one print run: its labels in order, how many are out, and which of those were new */
export interface Batch { labels: Copy[]; out: number; isNew: boolean[] }

export interface GameState {
  /** save format, bumped when it changes */
  v: number;
  name: string;
  /** random id of this player, so a phone can tell its own codes from someone else's */
  pid: number;
  /** day numbers (see today()): the first day, and the last day a free batch was given */
  start: number;
  lastDay: number;
  /** batches waiting to be printed */
  waiting: number;
  /** the first open is still going on: only the printer is on screen, until the first batch is out
   *  and the player has given a name */
  intro?: boolean;
  /** how many of the batches a new book starts with are not on the printer yet. the last one makes
   *  sure there is a spare */
  starter?: number;
  /** days in a row the game was opened, 1 to STREAK_DAYS. the last one gives a free batch */
  streak?: number;
  /** how many of the waiting batches are free ones. they are printed first */
  free?: number;
  /** a free batch that had no room among the waiting ones. it comes when one is printed */
  owed?: boolean;
  /** the batch being printed, or the last one printed */
  batch: Batch | null;
  /** batches in a row without a legendary (empty = none yet). swaps and reprints don't count */
  dry?: number;
  /** label id -> how many copies of each print (index into PRINTS) */
  have: Record<number, number[]>;
  /** label id -> the day you got it (see today()). labels from before this was saved have none */
  days?: Record<number, number>;
  /** your special labels, the oldest first. they are in `have` too */
  finds?: Find[];
  /** a special arrived and you haven't opened Specials since */
  freshFind?: boolean;
  /** the label on offer, with the number its code carries */
  offer: (Copy & { nonce: number }) | null;
  /** you said yes to someone's offer and wait for their last code */
  pending: Deal | null;
  /** the last swap you finished as the one who offered: its closing code can be shown again */
  closing: Deal | null;
  /** that swap, kept after its code is put away, in case the other phone never read it */
  last: Deal | null;
  /** offers already swapped, so an old code can't be used twice */
  used: number[];
  swaps: number;
  /** for each set, how many labels it had when you finished it (0 or empty = not yet), so a set
   *  that grows can be finished again */
  done: number[];
  /** dev option: the book shows every label. `have` stays the real book */
  unlocked?: boolean;
}
