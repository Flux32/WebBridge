/**
 * The chase-slot tables the mock deals from, repeated from `protocol/src/chaseSlot.ts`: only protocol types are
 * imported, so the package runs on a protocol release without the constants of this channel
 * (the one it pins is older). A test holds every table equal to the protocol's.
 */
import type { ChaseSlotBonusBuy, ChaseSlotBonusGame } from '@omega/webbridge-protocol';

export const REELS = 5;
export const ROWS = 3;
export const CELLS = REELS * ROWS;

export const CHEF = 'a';
export const CHICKEN = 'b';
export const GOLDEN_EGG = 'c';
/** A line of wilds only pays as the best symbol: the frying pan. */
export const BEST_SYMBOL = '1';

/** What 3, 4 and 5 of a symbol in a row pay, in base bets, by its code. */
export const PAYTABLE: Readonly<Record<string, Readonly<Record<3 | 4 | 5, number>>>> = {
  '1': { 3: 0.15, 4: 0.6, 5: 2 },
  '2': { 3: 0.13, 4: 0.5, 5: 1.5 },
  '3': { 3: 0.1, 4: 0.4, 5: 1.25 },
  '4': { 3: 0.1, 4: 0.4, 5: 1.25 },
  '5': { 3: 0.05, 4: 0.2, 5: 0.75 },
  '6': { 3: 0.05, 4: 0.2, 5: 0.75 },
  '7': { 3: 0.04, 4: 0.15, 5: 0.5 },
  '8': { 3: 0.04, 4: 0.15, 5: 0.5 },
  '9': { 3: 0.03, 4: 0.13, 5: 0.4 },
};

/** The 20 lines: `winLineNumber - 1` → the board cells of each, reel 1 to reel 5. */
export const WIN_LINES: readonly (readonly number[])[] = [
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
];

/** One Chef's multiplier never goes above this. */
export const CHEF_MAX_MULTIPLIER = 100;

/** The bonus games: free spins, the Chef's starting multiplier and what each pass over the reels adds. */
export const BONUS_GAMES: Readonly<Record<ChaseSlotBonusGame, { spins: number; chefStart: number; passGrowth: readonly number[] }>> = {
  lunch_rush: { spins: 10, chefStart: 2, passGrowth: [1, 3, 5, 10] },
  crazy_kitchen: { spins: 10, chefStart: 5, passGrowth: [5, 10] },
  chicken_hunt: { spins: 12, chefStart: 10, passGrowth: [10] },
};

/** The paid modes' prices in base bets. */
export const MODE_PRICES: Readonly<Record<ChaseSlotBonusBuy, number>> = {
  hot_order: 2,
  dinner_frenzy: 10,
  chef_parade: 150,
  kitchen_takeover: 1000,
  lunch_rush: 100,
  crazy_kitchen: 200,
  mystery_order: 300,
};
