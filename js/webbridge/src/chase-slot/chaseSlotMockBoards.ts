/**
 * Boards and money of the chase-slot mock, in the backend's alphabet and shapes: a board is 15 codes, row-major
 * (`row * 5 + reel`), the Chef fills all three cells of its reel, and the 20 lines pay left to right.
 */
import type { ChaseSlotChef, ChaseSlotWinLine, ChaseSlotWinLinesAction } from '@omega/webbridge-protocol';
import { BEST_SYMBOL, CHEF, CHEF_MAX_MULTIPLIER, CHICKEN, GOLDEN_EGG, PAYTABLE, REELS, ROWS, CELLS, WIN_LINES } from './chaseSlotMockTables';

export type RandomSource = () => number;

/** Weights of the paying symbols on a plain board: the best ones are the rarest. */
const SYMBOL_WEIGHTS: readonly (readonly [string, number])[] = [
  ['1', 1], ['2', 1.2], ['3', 1.5], ['4', 1.5], ['5', 2], ['6', 2], ['7', 2.5], ['8', 2.5], ['9', 3],
];

const MONEY_DECIMALS = 12;

export const drawInt = (min: number, max: number, random: RandomSource): number => min + Math.floor(random() * (max - min + 1));

export const pickOf = <T>(items: readonly T[], random: RandomSource): T => items[Math.floor(random() * items.length)]!;

const drawSymbol = (random: RandomSource): string => {
  let remaining = random() * SYMBOL_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [code, weight] of SYMBOL_WEIGHTS) {
    remaining -= weight;
    if (remaining < 0) return code;
  }
  return SYMBOL_WEIGHTS[SYMBOL_WEIGHTS.length - 1]![0];
};

/** A board of paying symbols; each cell is a Chicken with `chickenChance`. */
export const dealBoard = (chickenChance: number, random: RandomSource): string[] =>
  Array.from({ length: CELLS }, () => (random() < chickenChance ? CHICKEN : drawSymbol(random)));

/** The cells of a reel, top to bottom. */
export const reelCells = (reel: number): number[] => Array.from({ length: ROWS }, (_, row) => row * REELS + reel);

export const reelOf = (cell: number): number => cell % REELS;

/** Puts the Chefs on the board: each fills its whole reel. */
export const placeChefs = (board: string[], chefs: readonly ChaseSlotChef[]): void => {
  for (const { column } of chefs) for (const cell of reelCells(column)) board[cell] = CHEF;
};

/** Chickens on `count` different reels, one cell each: what starts a bonus game. */
export const placeChickens = (board: string[], count: number, random: RandomSource): number[] => {
  const reels = Array.from({ length: REELS }, (_, reel) => reel).sort(() => random() - 0.5).slice(0, count);
  return reels.map((reel) => {
    const cell = pickOf(reelCells(reel), random);
    board[cell] = CHICKEN;
    return cell;
  });
};

/** `count` cells that hold a plain symbol (no Chef, Chicken or egg yet), picked without repeats. */
export const plainCells = (board: readonly string[], count: number, random: RandomSource): number[] => {
  const free = board.flatMap((code, cell) => (code === CHEF || code === CHICKEN || code === GOLDEN_EGG ? [] : [cell]));
  const picked: number[] = [];
  while (picked.length < count && free.length > 0) picked.push(...free.splice(Math.floor(random() * free.length), 1));
  return picked;
};

/** Three in a row from the first reel on a random one of the first lines, so a spin can be forced to win. */
export const forceLine = (board: string[], random: RandomSource): void => {
  const symbol = pickOf(['1', '2', '3', '4'], random);
  for (const cell of WIN_LINES[drawInt(0, 2, random)]!.slice(0, 3)) board[cell] = symbol;
};

export const money = (amount: number): string => amount.toFixed(MONEY_DECIMALS);

const isWild = (code: string | undefined): boolean => code === CHEF || code === GOLDEN_EGG;

const isPaying = (code: string): boolean => code in PAYTABLE;

/** What a line of five codes pays: the symbol and the run from the first reel, or `null` below three. */
const payOf = (codes: readonly (string | undefined)[]): { symbol: string; count: number } | null => {
  let symbol: string | null = null;
  let count = 0;
  for (const code of codes) {
    if (code === undefined || code === CHICKEN) break;
    if (isWild(code)) {
      count += 1;
      continue;
    }
    if (!isPaying(code) || (symbol !== null && code !== symbol)) break;
    symbol = code;
    count += 1;
  }
  // A line of wilds only pays as the best symbol.
  return count >= 3 ? { symbol: symbol ?? BEST_SYMBOL, count } : null;
};

/**
 * The lines the board pays, against the base bet `unit`: `coeff × M × unit`, where `M` is the Chefs' multipliers
 * summed over the paid part of the line, at least 1. `null` when nothing pays.
 */
export const evaluateLines = (board: readonly string[], chefs: readonly ChaseSlotChef[], unit: number): ChaseSlotWinLinesAction | null => {
  const winLines: ChaseSlotWinLine[] = [];
  WIN_LINES.forEach((cells, index) => {
    const pay = payOf(cells.map((cell) => board[cell]));
    if (pay === null) return;
    const paidChefs = chefs.filter(({ column }) => column < pay.count);
    const multiplier = Math.max(1, paidChefs.reduce((sum, { multiplier: value }) => sum + value, 0));
    const amount = PAYTABLE[pay.symbol]![pay.count as 3 | 4 | 5] * multiplier * unit;
    winLines.push({ winLineNumber: index + 1, symbol: pay.symbol, count: pay.count, cells: cells.slice(0, pay.count), multiplier, amount: money(amount) });
  });
  if (winLines.length === 0) return null;
  const total = winLines.reduce((sum, line) => sum + Number(line.amount), 0);
  return { action: 'WIN_LINES', winLines, totalAmount: money(total) };
};

/** One Chef's multiplier after it grew by `growth`; it stops at the cap. */
export const grown = (multiplier: number, growth: number): number => Math.min(CHEF_MAX_MULTIPLIER, multiplier + growth);
