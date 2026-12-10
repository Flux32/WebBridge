/**
 * A Chase Slot round as the scene plays it. One `ApplySpinResult` carries the whole round: `boards[i]` is a board
 * of 15 codes, row-major (`row * 5 + reel`), `actions[i]` its events in the backend's order. The scene draws the
 * board, the Chefs on it, the chicken and the free spins of a bonus game, the Golden Eggs and the lines that paid;
 * the event list is open, so an event the scene does not know is passed over, not rejected. Only the top-level
 * `winAmount` is the round's win: the amounts inside the events are money against the base bet.
 */
import { CHASE_SLOT_ACTIONS, CHASE_SLOT_BONUS_GAMES, CHASE_SLOT_REELS, type ChaseSlotBonusGame, type ChaseSlotSpinResult } from '@omega/webbridge-protocol';
import { ChaseSlotRoundError, readBoolean, readKey, readList, readNumber, readRecord, readString, readWhole } from './chaseSlotRead';
import { symbolKindOf, type SymbolKind } from './chaseSlotSymbols';

export const REEL_COUNT = CHASE_SLOT_REELS.count;
export const REEL_ROWS = CHASE_SLOT_REELS.rows;
export const CELL_COUNT = REEL_COUNT * REEL_ROWS;

const BONUS_GAMES = Object.keys(CHASE_SLOT_BONUS_GAMES) as ChaseSlotBonusGame[];
const LAST_CELL = CELL_COUNT - 1;

export interface ChefPlan {
  readonly id: number;
  /** The reel it stands on, 0 the first. */
  readonly column: number;
  readonly multiplier: number;
}

export interface LinePlan {
  readonly number: number;
  /** The cells of the combination, reel 1 first. */
  readonly cells: readonly number[];
  readonly multiplier: number;
  /** Money, against the base bet. */
  readonly amount: number;
}

export type StepEvent =
  | { readonly kind: 'bonusStart'; readonly bonus: ChaseSlotBonusGame; readonly spins: number }
  | { readonly kind: 'mystery'; readonly bonus: ChaseSlotBonusGame | 'empty' }
  | { readonly kind: 'chef'; readonly chefs: readonly ChefPlan[] }
  | { readonly kind: 'chicken'; readonly index: number; readonly caught: boolean; readonly escaped: boolean }
  | { readonly kind: 'freeSpins'; readonly indices: readonly number[]; readonly remaining: number }
  | { readonly kind: 'goldenEggs'; readonly wilds: readonly number[]; readonly bank: number }
  | { readonly kind: 'lines'; readonly lines: readonly LinePlan[]; readonly total: number };

export interface SpinFlags {
  /** A free repeat: after a caught chicken, or a Chef step after the paid spin. */
  readonly respin: boolean;
  /** A step of Chef Parade or Kitchen Takeover. */
  readonly march: boolean;
  /** A Chef step finishing the Chef's walk after a paid spin. */
  readonly included: boolean;
}

export interface StepPlan {
  readonly board: readonly SymbolKind[];
  readonly spin: SpinFlags;
  readonly events: readonly StepEvent[];
}

export interface ChaseSlotRoundPlan {
  readonly steps: readonly StepPlan[];
  /** The round's win, rounded down by the server: the one to show. */
  readonly winAmount: number;
  readonly currency: string;
  readonly mode: string;
}

const readCell = (value: unknown, field: string): number => readWhole(value, field, 0, LAST_CELL);

const readCells = (value: unknown, field: string): number[] => readList(value, field).map((cell) => readCell(cell, field));

const readBoard = (board: unknown, step: number): SymbolKind[] => {
  const codes = typeof board === 'string' ? [...board] : null;
  if (codes === null || codes.length !== CELL_COUNT) throw new ChaseSlotRoundError(`board ${step} is not ${CELL_COUNT} cells: ${JSON.stringify(board)}`);
  return codes.map((code) => {
    const kind = symbolKindOf(code);
    if (kind === null) throw new ChaseSlotRoundError(`board ${step} holds unknown symbol ${JSON.stringify(code)}`);
    return kind;
  });
};

const readChef = (value: unknown): ChefPlan => {
  const chef = readRecord(value, 'chef');
  return {
    id: readNumber(chef.id, 'chef id'),
    column: readWhole(chef.column, 'chef column', 0, REEL_COUNT - 1),
    multiplier: readNumber(chef.multiplier, 'chef multiplier'),
  };
};

const readLine = (value: unknown): LinePlan => {
  const line = readRecord(value, 'win line');
  return {
    number: readWhole(line.winLineNumber, 'winLineNumber', 1, 20),
    cells: readCells(line.cells, 'line cells'),
    multiplier: readNumber(line.multiplier, 'line multiplier'),
    amount: readNumber(line.amount, 'line amount'),
  };
};

/** The event of one action; `null` for one the scene does not know. */
const readEvent = (raw: unknown): StepEvent | null => {
  const action = readRecord(raw, 'action');
  switch (action.action) {
    case CHASE_SLOT_ACTIONS.bonusStart:
      return { kind: 'bonusStart', bonus: readKey(action.bonus, 'bonus', BONUS_GAMES), spins: readWhole(action.spins, 'bonus spins', 0, 1000) };
    case CHASE_SLOT_ACTIONS.mysteryReveal:
      return { kind: 'mystery', bonus: readKey(action.bonus, 'mystery bonus', [...BONUS_GAMES, 'empty'] as const) };
    case CHASE_SLOT_ACTIONS.chef:
      return { kind: 'chef', chefs: readList(action.chefs, 'chefs').map(readChef) };
    case CHASE_SLOT_ACTIONS.chicken:
      return { kind: 'chicken', index: readCell(action.index, 'chicken index'), caught: readBoolean(action.caught, 'chicken caught'), escaped: readBoolean(action.escaped, 'chicken escaped') };
    case CHASE_SLOT_ACTIONS.freeSpins:
      return { kind: 'freeSpins', indices: readCells(action.indices, 'free spin indices'), remaining: readWhole(action.remaining, 'free spins remaining', 0, 1000) };
    case CHASE_SLOT_ACTIONS.goldenEggs:
      return { kind: 'goldenEggs', wilds: readCells(action.wilds, 'golden egg wilds'), bank: readWhole(action.bank, 'golden egg bank', 0, 1000) };
    case CHASE_SLOT_ACTIONS.winLines:
      return { kind: 'lines', lines: readList(action.winLines, 'winLines').map(readLine), total: readNumber(action.totalAmount, 'totalAmount') };
    default:
      return null;
  }
};

const readSpin = (actions: readonly unknown[]): SpinFlags => {
  const spin = actions.map((raw) => readRecord(raw, 'action')).find((action) => action.action === CHASE_SLOT_ACTIONS.spin);
  if (spin === undefined) return { respin: false, march: false, included: false };
  return { respin: readBoolean(spin.respin, 'spin respin'), march: readBoolean(spin.march, 'spin march'), included: readBoolean(spin.included, 'spin included') };
};

const readStep = (board: unknown, rawActions: unknown, step: number): StepPlan => {
  const actions = readList(rawActions, `actions ${step}`);
  const events = actions.flatMap((raw) => {
    const event = readEvent(raw);
    return event === null ? [] : [event];
  });
  return { board: readBoard(board, step), spin: readSpin(actions), events };
};

/** Throws `ChaseSlotRoundError` on a round the scene cannot show truthfully. */
export const planChaseSlotRound = (reply: unknown): ChaseSlotRoundPlan => {
  const result = readRecord(reply, 'reply') as Partial<ChaseSlotSpinResult>;
  const boards = readList(result.boards, 'boards');
  const actions = readList(result.actions, 'actions');
  if (boards.length === 0) throw new ChaseSlotRoundError('round without boards');
  if (actions.length !== boards.length) throw new ChaseSlotRoundError(`${boards.length} boards but ${actions.length} action lists`);
  return {
    steps: boards.map((board, index) => readStep(board, actions[index], index + 1)),
    winAmount: readNumber(result.winAmount, 'winAmount'),
    currency: readString(result.currency, 'currency'),
    mode: readString(result.mode, 'mode'),
  };
};
