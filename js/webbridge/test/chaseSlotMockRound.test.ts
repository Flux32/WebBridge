import type { ChaseSlotBonusBuy, type ChaseSlotChef, type ChaseSlotSpinResult, type ChaseSlotWinLinesAction } from '@omega/webbridge-protocol';
import { describe, expect, it } from 'vitest';
import {
  CHASE_SLOT_BONUS_GAMES,
  CHASE_SLOT_CHEF_MAX_MULTIPLIER,
  CHASE_SLOT_PAYTABLE,
  CHASE_SLOT_REELS,
  CHASE_SLOT_ROUND_MODES,
  CHASE_SLOT_SYMBOLS,
  CHASE_SLOT_WIN_LINES,
} from '../../../protocol/src/chaseSlot';
import { evaluateLines } from '../src/chase-slot/chaseSlotMockBoards';
import { dealChaseSlotRound, topWinAmount, type ChaseSlotMockOutcome } from '../src/chase-slot/chaseSlotMockRound';
import { BONUS_GAMES, CELLS, CHEF, CHEF_MAX_MULTIPLIER, CHICKEN, GOLDEN_EGG, MODE_PRICES, PAYTABLE, REELS, ROWS, WIN_LINES } from '../src/chase-slot/chaseSlotMockTables';
import { DOC_PLAYS, docPlay } from './chaseSlotFixtures';

/** A seeded generator (mulberry32): the same rounds on every run, and unlike an LCG, varied from seed to seed. */
const seeded = (seed: number) => {
  let state = seed;
  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
};

const BET = 0.5;
const SEEDS = Array.from({ length: 60 }, (_, index) => index + 1);
const MODES = Object.keys(MODE_PRICES) as ChaseSlotBonusBuy[];

const deal = (seed: number, choice: { bonusBuy?: ChaseSlotBonusBuy; outcome?: ChaseSlotMockOutcome } = {}): ChaseSlotSpinResult =>
  dealChaseSlotRound({ bet: BET, currency: 'USD', random: seeded(seed), ...choice });

const actionNames = (reply: ChaseSlotSpinResult): string[] => reply.actions.flat().map((action) => action.action);

const chefsOf = (actions: ChaseSlotSpinResult['actions'][number]): ChaseSlotChef[] =>
  actions.flatMap((action) => (action.action === 'CHEF' ? (action as { chefs: ChaseSlotChef[] }).chefs : []));

const linesOf = (actions: ChaseSlotSpinResult['actions'][number]): ChaseSlotWinLinesAction | undefined =>
  actions.find((action): action is ChaseSlotWinLinesAction => action.action === 'WIN_LINES');

/** The rules every reply keeps, as the doc's replies show them. */
const expectRules = (reply: ChaseSlotSpinResult): void => {
  const unit = Number(reply.betAmount) / reply.bonusBuyFactor;
  expect(reply.isFinished).toBe(true);
  expect(reply.rounds).toBe(reply.boards.length);
  expect(reply.actions).toHaveLength(reply.boards.length);
  expect(reply.boards.length).toBeGreaterThan(0);
  let paid = 0;
  reply.boards.forEach((board, index) => {
    const actions = reply.actions[index]!;
    expect(board).toMatch(/^[1-9abc]{15}$/);
    expect(actions.filter((action) => action.action === 'SPIN')).toHaveLength(1);
    const chefs = chefsOf(actions);
    // A Chef fills the three cells of its reel, and nowhere else is one.
    expect([...board].filter((code) => code === 'a')).toHaveLength(chefs.length * 3);
    for (const { column } of chefs) expect([column, column + 5, column + 10].map((cell) => board[cell])).toEqual(['a', 'a', 'a']);
    const lines = linesOf(actions);
    const expected = evaluateLines([...board], chefs, unit);
    expect(lines).toEqual(expected ?? undefined);
    paid += lines === undefined ? 0 : Number(lines.totalAmount);
  });
  expect(reply.winAmount).toBe(topWinAmount(paid));
  expect(Number(reply.coeff) * Number(reply.betAmount)).toBeCloseTo(paid, 6);
  expect(reply.isWin).toBe(paid > 0);
  expect(reply.status).toBe(paid > 0 ? 'win' : 'lose');
};

describe('the mock tables', () => {
  it('repeat the protocol ones, which the package cannot import on the release it pins', () => {
    expect({ REELS, ROWS, CELLS }).toEqual({ REELS: CHASE_SLOT_REELS.count, ROWS: CHASE_SLOT_REELS.rows, CELLS: 15 });
    expect([CHEF, CHICKEN, GOLDEN_EGG]).toEqual([CHASE_SLOT_SYMBOLS.chef, CHASE_SLOT_SYMBOLS.chicken, CHASE_SLOT_SYMBOLS.goldenEgg]);
    expect(PAYTABLE).toEqual(CHASE_SLOT_PAYTABLE);
    expect(WIN_LINES).toEqual(CHASE_SLOT_WIN_LINES);
    expect(CHEF_MAX_MULTIPLIER).toBe(CHASE_SLOT_CHEF_MAX_MULTIPLIER);
    expect(BONUS_GAMES).toEqual(CHASE_SLOT_BONUS_GAMES);
    expect(MODE_PRICES).toEqual(Object.fromEntries(Object.entries(CHASE_SLOT_ROUND_MODES).map(([mode, { priceInBets }]) => [mode, priceInBets])));
  });
});

describe('evaluateLines on the doc replies', () => {
  it.each(DOC_PLAYS)('pays the board of every step of %s as the backend did', (name) => {
    const reply = docPlay(name);
    const unit = Number(reply.betAmount) / reply.bonusBuyFactor;
    reply.boards.forEach((board, index) => {
      const actions = reply.actions[index]!;
      const recorded = linesOf(actions);
      if (name === 'play-chef-parade' && recorded === undefined) return;
      const lines = evaluateLines([...board], chefsOf(actions), unit);
      expect(lines?.winLines.map(({ winLineNumber, symbol, count, cells, multiplier, amount }) => ({ winLineNumber, symbol, count, cells, multiplier, amount }))).toEqual(
        recorded?.winLines.map(({ winLineNumber, symbol, count, cells, multiplier, amount }) => ({ winLineNumber, symbol, count, cells, multiplier, amount })),
      );
    });
  });
});

describe('dealChaseSlotRound', () => {
  it.each(SEEDS)('deals spins that keep the round rules (seed %i)', (seed) => {
    expectRules(deal(seed));
  });

  it.each(['lose', 'win', 'chef', 'bonus'] as const)('deals a forced %s that keeps the rules', (outcome) => {
    for (const seed of SEEDS) expectRules(deal(seed, { outcome }));
  });

  it('loses on a forced loss and wins on a forced win', () => {
    for (const seed of SEEDS) {
      expect(deal(seed, { outcome: 'lose' }).isWin).toBe(false);
      expect(deal(seed, { outcome: 'win' }).isWin).toBe(true);
    }
  });

  it('walks the Chef from the fifth reel to the first and out, its multiplier growing by one a step', () => {
    const reply = deal(3, { outcome: 'chef' });
    const walk = reply.actions.map((actions) => chefsOf(actions));

    expect(walk.map((chefs) => chefs[0]?.column)).toEqual([4, 3, 2, 1, 0, undefined]);
    expect(walk.slice(0, 5).map((chefs) => chefs[0]!.multiplier)).toEqual([2, 3, 4, 5, 6]);
    expect(reply.actions.slice(1).every((actions) => actions[0]!.action === 'SPIN' && (actions[0] as { included: boolean }).included)).toBe(true);
  });

  it('starts a landed bonus game with three chickens and runs it to the end', () => {
    const reply = deal(5, { outcome: 'bonus' });

    expect([...reply.boards[0]!].filter((code) => code === 'b')).toHaveLength(3);
    expect(actionNames(reply)).toContain('BONUS_START');
    expect(reply.rounds).toBeGreaterThan(5);
  });

  it.each(MODES)('sells %s at its full price and keeps the rules', (bonusBuy) => {
    const priceInBets = MODE_PRICES[bonusBuy];
    for (const seed of SEEDS) {
      const reply = deal(seed, { bonusBuy });
      expect(reply.betAmount).toBe((BET * priceInBets).toFixed(2));
      expect(reply.bonusBuy).toBe(bonusBuy);
      expect(reply.mode).toBe(bonusBuy);
      expect(reply.bonusBuyFactor).toBe(priceInBets);
      expectRules(reply);
    }
  });

  it.each([
    ['lunch_rush', 'lunch_rush', 10],
    ['crazy_kitchen', 'crazy_kitchen', 10],
  ] as const)('opens a bought %s with its BONUS_START and the Chef at its start', (bonusBuy, bonus, spins) => {
    const reply = deal(2, { bonusBuy });
    const [first] = reply.actions;

    expect(first![0]).toEqual({ action: 'BONUS_START', bonus, spins });
    expect(chefsOf(first!)[0]).toMatchObject({ column: 4, multiplier: bonus === 'lunch_rush' ? 2 : 5 });
  });

  it('marches the Chef Parade with march steps and ends on an empty field', () => {
    for (const seed of SEEDS) {
      const reply = deal(seed, { bonusBuy: 'chef_parade' });
      const spins = reply.actions.map((actions) => actions[0] as { action: string; march: boolean });

      expect(spins.slice(0, -1).every((spin) => spin.march)).toBe(true);
      expect(chefsOf(reply.actions.at(-1)!)).toEqual([]);
    }
  });

  it('puts one to three Chefs of x10 or x25 on the field at once in Kitchen Takeover', () => {
    for (const seed of SEEDS) {
      const chefs = chefsOf(deal(seed, { bonusBuy: 'kitchen_takeover' }).actions[0]!);

      expect(chefs.length).toBeGreaterThanOrEqual(1);
      expect(chefs.length).toBeLessThanOrEqual(3);
      expect(chefs.every(({ multiplier }) => multiplier === 10 || multiplier === 25)).toBe(true);
    }
  });

  it('reveals Mystery Order on a first board that pays nothing and either follows it or stops', () => {
    const reveals = SEEDS.map((seed) => {
      const reply = deal(seed, { bonusBuy: 'mystery_order' });
      const reveal = reply.actions[0]!.find((action) => action.action === 'MYSTERY_REVEAL') as { bonus: string };
      expect(linesOf(reply.actions[0]!)).toBeUndefined();
      expect(reply.rounds === 1).toBe(reveal.bonus === 'empty');
      return reveal.bonus;
    });

    expect(new Set(reveals)).toEqual(new Set(['crazy_kitchen', 'chicken_hunt', 'empty']));
  });

  it('chases the chicken in a bonus game: a caught one is a free respin, an escaped one lays Golden Eggs', () => {
    const all = SEEDS.map((seed) => deal(seed, { bonusBuy: 'mystery_order' })).filter((reply) => reply.rounds > 1);
    const respins = all.flatMap((reply) => reply.actions.map((actions) => (actions[0] as { respin?: boolean }).respin));

    expect(actionNames(all[0]!)).toContain('CHICKEN');
    expect(respins).toContain(true);
    expect(all.flatMap(actionNames)).toContain('GOLDEN_EGGS');
  });
});
