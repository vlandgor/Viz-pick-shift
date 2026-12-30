export interface Rarity { n: string; c: string }
/** a collection. n = full name, short = on its cover, from = id of its first label,
 *  cover = id of the picture label on its cover */
export interface SetDef { n: string; short: string; from: number; cover: number }
/** one label of a set. r = index into RAR, art = rows of palette letters for a picture label */
export interface LabelDef { id: number; n: string; r: number; art?: string[] }

/** one printed label: which one, and which print (index into PRINTS, 0 = clean, see isSpecial) */
export interface Copy { id: number; v: number }

/** a swap, from this player's side. swap = its number on the server */
export interface Deal { swap: number; name: string; give: Copy; get: Copy }
/** a special label you have: the day you got it (see today()), and from whom if it was a swap */
export interface Find extends Copy { day: number; from?: string }

/** one print run: its labels in order, how many are out, and which of those were new. the server
 *  sends null for labels that are not out yet */
export interface Batch { no: number; labels: (Copy | null)[]; out: number; isNew: boolean[] }

/** what the server knows about this player (game.state in supabase/migrations). the phone only
 *  draws it and keeps the last one, to have a book without internet */
export interface GameState {
  name: string;
  /** day numbers (see today()): the first day, and the last day a free batch was given */
  start: number;
  lastDay: number;
  /** when the next free batch comes, in ms since 1970. empty in a copy from an older version */
  nextAt?: number;
  /** still the first open: this account has a made-up name, until the player gives one after the first batch */
  guest?: boolean;
  /** how many of the batches a new book starts with are not printed yet */
  starter?: number;
  /** batches waiting to be printed */
  waiting: number;
  /** days in a row the game was opened, 1 to STREAK_DAYS. the last one gives a free batch.
   *  empty in a copy from an older version */
  streak?: number;
  /** a free batch that had no room among the waiting ones. it comes when one is printed */
  owed?: boolean;
  /** the batch being printed, or the last one printed */
  batch: Batch | null;
  /** batches in a row without a legendary. swaps and reprints don't count */
  dry: number;
  /** label id -> how many copies of each print (index into PRINTS) */
  have: Record<number, number[]>;
  /** label id -> the day you got your first one (see today()). empty in a copy from an older version */
  days?: Record<number, number>;
  /** your special labels, the oldest first. they are in `have` too. empty in a copy from an older version */
  finds?: Find[];
  /** a special arrived and you haven't opened Specials since */
  freshFind?: boolean;
  /** the label on offer, and the code someone else reads */
  offer: (Copy & { code: string }) | null;
  /** someone said yes to your offer: confirm it, or say no */
  asked: Deal | null;
  /** you said yes to someone's offer and wait for them to confirm */
  pending: Deal | null;
  /** they confirmed: the label is in your book, and you haven't seen it yet */
  news: (Deal & { isNew: boolean }) | null;
  swaps: number;
  /** for each set, how many labels it had when you finished it (0 or empty = not yet), so a set
   *  that grows can be finished again */
  done: Record<number, number>;
  /** the dev options are on for this player */
  dev: boolean;
  /** dev option, only on this phone: the book shows every label. `have` stays the real book */
  unlocked?: boolean;
}
