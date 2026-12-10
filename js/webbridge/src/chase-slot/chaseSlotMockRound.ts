/**
 * One play of the chase-slot mock, dealt whole as the backend deals it: the paid spin with the Chef's walk or the
 * chickens that start a bonus game, a bought bonus game, a Chef march, or Mystery Order's first board. Money
 * inside the reply is against the base bet (`unit`); the round's coefficient is against what the play charged, so
 * a bought mode shows it divided by the price.
 */
import type { ChaseSlotAction, ChaseSlotBonusBuy, ChaseSlotBonusGame, ChaseSlotSpinResult } from '@omega/webbridge-protocol';
import {
  dealBoard,
  drawInt,
  evaluateLines,
  forceLine,
  pickOf,
  placeChickens,
  type RandomSource,
} from './chaseSlotMockBoards';
import { MODE_PRICES } from './chaseSlotMockTables';
import { playBonusGame, playChefMarch, playChefWalk, type MarchChef, type MockPlay, type MockStep } from './chaseSlotMockBonus';

/** A base-game feature a dev key forces instead of waiting for the draw. */
export type ChaseSlotMockOutcome = 'lose' | 'win' | 'chef' | 'bonus';

/** What a base spin, Hot Order or Dinner Frenzy may bring: the chance of a Chef's walk and of a bonus game. */
const SPIN_ODDS = {
  base: { chef: 0.1, bonus: 0.015 },
  hot_order: { chef: 0.14, bonus: 0.1 },
  dinner_frenzy: { chef: 0.2, bonus: 0.3 },
} as const;

type SpinMode = keyof typeof SPIN_ODDS;

/** Bonus games a spin may land, by weight; Dinner Frenzy leans to the stronger ones. */
const BONUS_DRAW: Readonly<Record<SpinMode, readonly (readonly [ChaseSlotBonusGame, number])[]>> = {
  base: [['lunch_rush', 5], ['crazy_kitchen', 3], ['chicken_hunt', 2]],
  hot_order: [['lunch_rush', 4], ['crazy_kitchen', 3], ['chicken_hunt', 3]],
  dinner_frenzy: [['lunch_rush', 2], ['crazy_kitchen', 4], ['chicken_hunt', 4]],
};

const MYSTERY_DRAW: readonly (readonly [ChaseSlotBonusGame | 'empty', number])[] = [['crazy_kitchen', 35], ['chicken_hunt', 30], ['empty', 35]];

const STARTING_CHICKENS = 3;
const NO_LINES_TRIES = 50;

export interface ChaseSlotDeal {
  readonly bet: number;
  readonly currency: string;
  readonly random: RandomSource;
  readonly bonusBuy?: ChaseSlotBonusBuy;
  readonly outcome?: ChaseSlotMockOutcome;
}

const drawWeighted = <T>(entries: readonly (readonly [T, number])[], random: RandomSource): T => {
  let remaining = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) {
    remaining -= weight;
    if (remaining < 0) return value;
  }
  return entries[entries.length - 1]![0];
};

const join = (...plays: readonly MockPlay[]): MockPlay => ({ steps: plays.flatMap(({ steps }) => steps), paid: plays.reduce((sum, { paid }) => sum + paid, 0) });

/** A board that pays nothing, so a forced loss really loses. */
const losingBoard = (random: RandomSource): string[] => {
  let board = dealBoard(0, random);
  for (let attempt = 0; attempt < NO_LINES_TRIES && evaluateLines(board, [], 1) !== null; attempt += 1) board = dealBoard(0, random);
  return board;
};

/** The paid spin as one step: its lines, and `extra` events after its `SPIN`. */
const plainSpin = (board: string[], unit: number, extra: readonly ChaseSlotAction[] = []): MockPlay => {
  const lines = evaluateLines(board, [], unit);
  const actions: ChaseSlotAction[] = [{ action: 'SPIN', respin: false, march: false, included: false }, ...extra, ...(lines === null ? [] : [lines])];
  return { steps: [{ board: board.join(''), actions }], paid: lines === null ? 0 : Number(lines.totalAmount) };
};

/** The paid spin of the base game and its follow-ups: a Chef's walk, the bonus game the chickens start, or nothing. */
const playSpin = (mode: SpinMode, deal: ChaseSlotDeal): MockPlay => {
  const { random, outcome, bet } = deal;
  const odds = SPIN_ODDS[mode];
  const hasBonus = outcome === 'bonus' || (outcome === undefined && random() < odds.bonus);
  const hasChef = outcome === 'chef' || (outcome === undefined && !hasBonus && random() < odds.chef);
  if (hasBonus) {
    const board = dealBoard(0, random);
    placeChickens(board, STARTING_CHICKENS, random);
    return join(plainSpin(board, bet), playBonusGame(drawWeighted(BONUS_DRAW[mode], random), bet, random));
  }
  if (hasChef) return playChefWalk(dealBoard(0, random), bet, random);
  const board = outcome === 'lose' ? losingBoard(random) : dealBoard(0, random);
  if (outcome === 'win') forceLine(board, random);
  return plainSpin(board, bet);
};

const playMystery = (deal: ChaseSlotDeal): MockPlay => {
  const { random, bet } = deal;
  const reveal = drawWeighted(MYSTERY_DRAW, random);
  const board = losingBoard(random);
  if (reveal !== 'empty') placeChickens(board, STARTING_CHICKENS, random);
  const first: MockStep = {
    board: board.join(''),
    actions: [{ action: 'SPIN', respin: false, march: false, included: false }, { action: 'MYSTERY_REVEAL', bonus: reveal }],
  };
  return join({ steps: [first], paid: 0 }, reveal === 'empty' ? { steps: [], paid: 0 } : playBonusGame(reveal, bet, random));
};

/** Chef Parade: one to three Chefs enter the fifth reel two steps apart, ×2 growing by 2 a step. */
const playParade = ({ random, bet }: ChaseSlotDeal): MockPlay => {
  const marchers: MarchChef[] = Array.from({ length: drawInt(1, 3, random) }, (_, index) => ({ startsAt: index * 2, column: 4, multiplier: 2, growth: 2 }));
  return playChefMarch(marchers, bet, random);
};

/** Kitchen Takeover: one to three Chefs on different reels at once, each ×10 or ×25. */
const playTakeover = ({ random, bet }: ChaseSlotDeal): MockPlay => {
  const reels = [4, 2, 0].slice(0, drawInt(1, 3, random));
  return playChefMarch(reels.map((column) => ({ startsAt: 0, column, multiplier: pickOf([10, 25], random), growth: 0 })), bet, random);
};

const playOf = (deal: ChaseSlotDeal): MockPlay => {
  const { bonusBuy } = deal;
  switch (bonusBuy === undefined ? 'base' : bonusBuy) {
    case 'base':
      return playSpin('base', deal);
    case 'hot_order':
      return playSpin('hot_order', deal);
    case 'dinner_frenzy':
      return playSpin('dinner_frenzy', deal);
    case 'lunch_rush':
      return playBonusGame('lunch_rush', deal.bet, deal.random);
    case 'crazy_kitchen':
      return playBonusGame('crazy_kitchen', deal.bet, deal.random);
    case 'mystery_order':
      return playMystery(deal);
    case 'chef_parade':
      return playParade(deal);
    case 'kitchen_takeover':
      return playTakeover(deal);
  }
};

/** The mode's price in base bets, 1 for the base game. */
export const priceOf = (bonusBuy: ChaseSlotBonusBuy | undefined): number => (bonusBuy === undefined ? 1 : MODE_PRICES[bonusBuy]);

/** The top-level win: the money the steps paid, cut down to cents. */
export const topWinAmount = (paid: number): string => (Math.floor(Number((paid * 100).toFixed(6))) / 100).toFixed(2);

/** Deals one play whole: a spin at the bet, or a mode bought at its full price. */
export const dealChaseSlotRound = (deal: ChaseSlotDeal): ChaseSlotSpinResult => {
  const { bet, currency, bonusBuy } = deal;
  const played = playOf(deal);
  const price = priceOf(bonusBuy);
  const betAmount = (bet * price).toFixed(2);
  const isWin = played.paid > 0;
  return {
    status: isWin ? 'win' : 'lose',
    bet: { amount: betAmount, currency, decimalPlaces: 2 },
    betAmount,
    coeff: played.paid / (bet * price),
    currency,
    isFinished: true,
    isWin,
    winAmount: topWinAmount(played.paid),
    mode: bonusBuy ?? 'base',
    ...(bonusBuy === undefined ? {} : { bonusBuy }),
    bonusBuyFactor: price,
    rounds: played.steps.length,
    boards: played.steps.map(({ board }) => board),
    actions: played.steps.map(({ actions }) => actions),
  };
};
