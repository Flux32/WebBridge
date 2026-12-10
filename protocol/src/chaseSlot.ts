/**
 * Chase Slot (Chicken Chase): a 5 × 3 line slot, 20 fixed lines paying left to right. A Chef — a wild over a
 * whole reel with a multiplier — walks the reels right to left, its multiplier growing each step; Chickens
 * start a bonus game in which the Chef chases a chicken, and an escaped chicken lays a Golden Egg (a one-reveal
 * wild). The server decides everything; the client only animates.
 *
 * The round is atomic (`ModeProtocols['chaseSlot']`):
 * 1. The host forwards the server's play reply as is: `ApplySpinResult` (JSON string). It carries the whole
 *    round — the paid spin, the Chef's included steps, a bonus game or a Chef march — as `boards[i]` with
 *    `actions[i]`, `rounds` of them.
 * 2. The engine plays them in order and then sends ONE `SpinReady`; until then the host keeps the bet bar
 *    locked and the win parked.
 * 3. `get-game-state` is `{ status: 'none' }`: a round never outlives its reply, nothing is left to resume.
 *
 * The round's mode is `value.bonusBuy` of the play (`CHASE_SLOT_ROUND_MODES`, none for the base game); the play's
 * `amount` is the full price, bet × `priceInBets`. Inside the reply every amount is in money with 12 decimals,
 * against the base bet `betAmount / bonusBuyFactor`; only the top-level `winAmount` is the round's win, rounded
 * down to `bet.decimalPlaces`. The game may sell the modes in a shop of its own, as dragon-pots does.
 */

/** The cabinet: five reels, three rows. A board string is row-major: cell `row * count + reel`, row 0 on top. */
export const CHASE_SLOT_REELS = { count: 5, rows: 3 } as const;

/** Board codes. A code is a key, not a number. */
export const CHASE_SLOT_SYMBOLS = {
  fryingPan: '1',
  feather: '2',
  hotSauce: '3',
  rollingPin: '4',
  ace: '5',
  king: '6',
  queen: '7',
  jack: '8',
  ten: '9',
  /** The Chef: a wild over all three cells of its reel, adding its multiplier to the lines it is part of. */
  chef: 'a',
  /** The Chicken (FS): pays nothing and breaks a line; starts a bonus game, and adds a free spin inside one. */
  chicken: 'b',
  /** The Golden Egg: a plain wild without a multiplier, for one reveal. */
  goldenEgg: 'c',
} as const;

export type ChaseSlotSymbol = (typeof CHASE_SLOT_SYMBOLS)[keyof typeof CHASE_SLOT_SYMBOLS];

/** What 3, 4 and 5 of a symbol in a row pay, in base bets, by its code. */
export const CHASE_SLOT_PAYTABLE = {
  '1': { 3: 0.15, 4: 0.6, 5: 2 },
  '2': { 3: 0.13, 4: 0.5, 5: 1.5 },
  '3': { 3: 0.1, 4: 0.4, 5: 1.25 },
  '4': { 3: 0.1, 4: 0.4, 5: 1.25 },
  '5': { 3: 0.05, 4: 0.2, 5: 0.75 },
  '6': { 3: 0.05, 4: 0.2, 5: 0.75 },
  '7': { 3: 0.04, 4: 0.15, 5: 0.5 },
  '8': { 3: 0.04, 4: 0.15, 5: 0.5 },
  '9': { 3: 0.03, 4: 0.13, 5: 0.4 },
} as const;

/** The 20 lines, `winLineNumber - 1` → the board cells of each, reel 1 to reel 5. */
export const CHASE_SLOT_WIN_LINES = [
  [5, 6, 7, 8, 9],
  [0, 1, 2, 3, 4],
  [10, 11, 12, 13, 14],
  [0, 6, 12, 8, 4],
  [10, 6, 2, 8, 14],
  [0, 1, 7, 13, 14],
  [10, 11, 7, 3, 4],
  [5, 1, 2, 3, 9],
  [5, 11, 12, 13, 9],
  [0, 6, 7, 8, 4],
  [10, 6, 7, 8, 14],
  [5, 1, 7, 13, 9],
  [5, 11, 7, 3, 9],
  [0, 6, 2, 8, 4],
  [10, 6, 12, 8, 14],
  [5, 6, 2, 8, 9],
  [5, 6, 12, 8, 9],
  [0, 11, 2, 13, 4],
  [10, 1, 12, 3, 14],
  [0, 11, 7, 13, 4],
] as const;

/**
 * The paid modes of a round besides the base game: `value.bonusBuy` of the play, with the price in base bets
 * and what the round is. `boostedSpin` — a base spin with more Chickens; `chefMarch` — a series of Chef steps
 * (`march`), no bonus game; `bonusGame` — the bought bonus game starts at once; `mystery` — the first board
 * reveals a bonus game or nothing (`MYSTERY_REVEAL`). Every round of a mode is paid at its price, there is no
 * activation. `get-game-config` carries the same prices in `bonusBuyMultiplier`.
 */
export const CHASE_SLOT_ROUND_MODES = {
  hot_order: { priceInBets: 2, kind: 'boostedSpin' },
  dinner_frenzy: { priceInBets: 10, kind: 'boostedSpin' },
  chef_parade: { priceInBets: 150, kind: 'chefMarch' },
  kitchen_takeover: { priceInBets: 1000, kind: 'chefMarch' },
  lunch_rush: { priceInBets: 100, kind: 'bonusGame' },
  crazy_kitchen: { priceInBets: 200, kind: 'bonusGame' },
  mystery_order: { priceInBets: 300, kind: 'mystery' },
} as const satisfies Record<string, { priceInBets: number; kind: 'boostedSpin' | 'chefMarch' | 'bonusGame' | 'mystery' }>;

/** A paid mode: `value.bonusBuy` of the play. */
export type ChaseSlotBonusBuy = keyof typeof CHASE_SLOT_ROUND_MODES;

/** `mode` of a reply: the base game or the paid mode the play named. */
export type ChaseSlotRoundMode = 'base' | ChaseSlotBonusBuy;

/**
 * The bonus games: free spins they start with, the Chef's starting multiplier and what each pass over the
 * reels adds (the last step repeats). Chicken Hunt is not sold: Hot Order, Dinner Frenzy and Mystery Order
 * may land it, with the chicken on the board from the start.
 */
export const CHASE_SLOT_BONUS_GAMES = {
  lunch_rush: { spins: 10, chefStart: 2, passGrowth: [1, 3, 5, 10] },
  crazy_kitchen: { spins: 10, chefStart: 5, passGrowth: [5, 10] },
  chicken_hunt: { spins: 12, chefStart: 10, passGrowth: [10] },
} as const;

export type ChaseSlotBonusGame = keyof typeof CHASE_SLOT_BONUS_GAMES;

/** One Chef's multiplier never goes above this. */
export const CHASE_SLOT_CHEF_MAX_MULTIPLIER = 100;

/** A round wins at most this many base bets; the server stops the round there and may cut the last line. */
export const CHASE_SLOT_MAX_WIN_IN_BETS = 50_000;

/** `action` of a step's events, in the order they come in a step. The list is open: skip what you do not know. */
export const CHASE_SLOT_ACTIONS = {
  bonusStart: 'BONUS_START',
  spin: 'SPIN',
  mysteryReveal: 'MYSTERY_REVEAL',
  chef: 'CHEF',
  chicken: 'CHICKEN',
  freeSpins: 'FREE_SPINS',
  goldenEggs: 'GOLDEN_EGGS',
  winLines: 'WIN_LINES',
} as const;

export type ChaseSlotActionName = (typeof CHASE_SLOT_ACTIONS)[keyof typeof CHASE_SLOT_ACTIONS];

/** The first step of a bonus game. */
export interface ChaseSlotBonusStartAction {
  action: typeof CHASE_SLOT_ACTIONS.bonusStart;
  bonus: ChaseSlotBonusGame;
  /** Free spins it starts with. */
  spins: number;
}

/** Every step has one: how its board came. All three false — a paid spin, or a free spin of a bonus game. */
export interface ChaseSlotSpinAction {
  action: typeof CHASE_SLOT_ACTIONS.spin;
  /** A free repeat: after a caught chicken, or a Chef step after the paid spin. */
  respin: boolean;
  /** A step of Chef Parade or Kitchen Takeover. */
  march: boolean;
  /** A Chef step finishing the Chef's walk after a paid spin of base, Hot Order or Dinner Frenzy. */
  included: boolean;
}

/** Mystery Order's first board: which bonus game follows, or `empty` — none, the round pays nothing. */
export interface ChaseSlotMysteryRevealAction {
  action: typeof CHASE_SLOT_ACTIONS.mysteryReveal;
  bonus: Exclude<ChaseSlotBonusGame, 'lunch_rush'> | 'empty';
}

export interface ChaseSlotChef {
  id: number;
  /** The reel it stands on, 0 the first. */
  column: number;
  multiplier: number;
}

/** The Chefs on the board after the step; empty once the last one left it. */
export interface ChaseSlotChefAction {
  action: typeof CHASE_SLOT_ACTIONS.chef;
  chefs: ChaseSlotChef[];
}

/** The chicken the Chef chases in a bonus game. */
export interface ChaseSlotChickenAction {
  action: typeof CHASE_SLOT_ACTIONS.chicken;
  /** Board cell, `row * 5 + reel`. */
  index: number;
  /** Caught in the Chef's column: a free respin follows. */
  caught: boolean;
  /** Ran one reel further left. */
  escaped: boolean;
}

/** New Chickens landed in a bonus game, each a free spin. */
export interface ChaseSlotFreeSpinsAction {
  action: typeof CHASE_SLOT_ACTIONS.freeSpins;
  indices: number[];
  count: number;
  /** Free spins left after this step. */
  remaining: number;
}

/** Golden Eggs: the cells that turned wild this step and the eggs left in the bank. */
export interface ChaseSlotGoldenEggsAction {
  action: typeof CHASE_SLOT_ACTIONS.goldenEggs;
  wilds: number[];
  bank: number;
}

export interface ChaseSlotWinLine {
  /** 1…20, see `CHASE_SLOT_WIN_LINES`. */
  winLineNumber: number;
  /** The code the line paid for (a wild-only line pays as its best symbol). */
  symbol: string;
  /** 3…5 in a row from the first reel. */
  count: number;
  /** The board cells of the combination. */
  cells: number[];
  /** The Chefs' multipliers summed over the paid part of the line, at least 1. */
  multiplier: number;
  /** Money, 12 decimals. */
  amount: string;
}

/** The lines the step's board paid. */
export interface ChaseSlotWinLinesAction {
  action: typeof CHASE_SLOT_ACTIONS.winLines;
  winLines: ChaseSlotWinLine[];
  /** Money, 12 decimals. */
  totalAmount: string;
}

/** An event the server added later: pass it over. */
export interface ChaseSlotOtherAction {
  action: string;
  [field: string]: unknown;
}

export type ChaseSlotAction =
  | ChaseSlotBonusStartAction
  | ChaseSlotSpinAction
  | ChaseSlotMysteryRevealAction
  | ChaseSlotChefAction
  | ChaseSlotChickenAction
  | ChaseSlotFreeSpinsAction
  | ChaseSlotGoldenEggsAction
  | ChaseSlotWinLinesAction
  | ChaseSlotOtherAction;

/** The play reply: GameState with the whole round in `boards` / `actions`. */
export interface ChaseSlotSpinResult {
  status: 'win' | 'lose';
  bet: { amount: string; currency: string; decimalPlaces: number };
  /** What the play charged: the full price of the mode. */
  betAmount: string;
  /** The round's win against `betAmount`: a number in the doc, read it leniently. */
  coeff: number | string;
  currency: string;
  /** Always true: the round is atomic. */
  isFinished: boolean;
  isWin: boolean;
  /** The round's win, rounded down — the one to show and the one the balance gets. */
  winAmount: string;
  mode: ChaseSlotRoundMode;
  /** Only when the play named a paid mode. */
  bonusBuy?: ChaseSlotBonusBuy;
  /** The mode's price in base bets, 1 for the base game. */
  bonusBuyFactor: number;
  /** Steps of the round: the length of `boards` and of `actions`. */
  rounds: number;
  /** One 15-character board per step, row-major. */
  boards: string[];
  /** The events of each step, in a fixed order. */
  actions: ChaseSlotAction[][];
}

/** `get-game-state`: never a round to restore. */
export interface ChaseSlotGameState {
  status: 'none';
}
