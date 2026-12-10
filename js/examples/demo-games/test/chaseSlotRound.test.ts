import { describe, expect, it } from 'vitest';
import { planChaseSlotRound } from '../src/modes/chase-slot/chaseSlotRound';
import { ChaseSlotRoundError } from '../src/modes/chase-slot/chaseSlotRead';
import { recorded, recordedWith } from './chaseSlotFixtures';

const kinds = (name: string, step: number) => planChaseSlotRound(recorded(name)).steps[step]!.events.map((event) => event.kind);

describe('planChaseSlotRound', () => {
  it('reads a lost spin: one board, no events, no win', () => {
    const plan = planChaseSlotRound(recorded('play-lose'));

    expect(plan.steps).toHaveLength(1);
    expect(plan.steps[0]!.board).toHaveLength(15);
    expect(plan.steps[0]!.events).toEqual([]);
    expect(plan).toMatchObject({ winAmount: 0, currency: 'USD', mode: 'base' });
  });

  it('reads the lines of a win by the cells of their combination', () => {
    const plan = planChaseSlotRound(recorded('play-win'));
    const [lines] = plan.steps[0]!.events;

    expect(plan.winAmount).toBe(30);
    expect(lines).toMatchObject({ kind: 'lines', total: 30 });
    expect(lines?.kind === 'lines' && lines.lines.map(({ number, cells, amount }) => ({ number, cells, amount }))).toEqual([
      { number: 7, cells: [10, 11, 7], amount: 15 },
      { number: 20, cells: [0, 11, 7], amount: 15 },
    ]);
  });

  it('reads the Chef walking a reel left each step, the later steps as included respins', () => {
    const plan = planChaseSlotRound(recorded('play-chef-walk'));
    const columns = plan.steps.map(({ events }) => events.flatMap((event) => (event.kind === 'chef' ? event.chefs.map(({ column, multiplier }) => [column, multiplier]) : [])).flat());

    expect(columns).toEqual([[4, 2], [3, 3], [2, 4], [1, 5]]);
    expect(plan.steps.map(({ spin }) => spin)).toEqual([
      { respin: false, march: false, included: false },
      { respin: true, march: false, included: true },
      { respin: true, march: false, included: true },
      { respin: true, march: false, included: true },
    ]);
    expect(kinds('play-chef-walk', 3)).toEqual(['chef', 'lines']);
    expect(plan.winAmount).toBe(275);
  });

  it('reads the start of a bought bonus game before its first Chef', () => {
    const plan = planChaseSlotRound(recorded('play-buy-lunch-rush'));

    expect(plan.steps[0]!.events[0]).toEqual({ kind: 'bonusStart', bonus: 'lunch_rush', spins: 10 });
    expect(plan.mode).toBe('lunch_rush');
    expect(plan.winAmount).toBe(3.95);
  });

  it('reads Mystery Order’s reveal, empty or a bonus game, and the chicken with its free spins', () => {
    expect(kinds('play-mystery-empty', 0)).toEqual(['mystery']);
    expect(planChaseSlotRound(recorded('play-mystery-empty')).steps[0]!.events[0]).toEqual({ kind: 'mystery', bonus: 'empty' });
    expect(planChaseSlotRound(recorded('play-mystery-chicken-hunt')).steps[0]!.events[0]).toEqual({ kind: 'mystery', bonus: 'chicken_hunt' });
    expect(kinds('play-mystery-chicken-hunt', 1)).toEqual(['bonusStart', 'chef', 'chicken', 'freeSpins']);
    expect(planChaseSlotRound(recorded('play-mystery-chicken-hunt')).steps[1]!.events[3]).toEqual({ kind: 'freeSpins', indices: [10], remaining: 12 });
  });

  it('reads a Chef Parade as march steps with two Chefs on the field', () => {
    const plan = planChaseSlotRound(recorded('play-chef-parade'));
    const last = plan.steps.at(-1)!.events.find((event) => event.kind === 'chef');

    expect(plan.steps.every(({ spin }) => spin.march)).toBe(true);
    expect(last?.kind === 'chef' && last.chefs.map(({ column, multiplier }) => [column, multiplier])).toEqual([[2, 6], [4, 2]]);
  });

  it('passes over an event it does not know', () => {
    const reply = recorded('play-win');
    const actions = (reply.actions as unknown[][]).map((step) => [{ action: 'CONFETTI', size: 3 }, ...step]);

    expect(planChaseSlotRound({ ...reply, actions }).steps[0]!.events.map((event) => event.kind)).toEqual(['lines']);
  });

  it('reads money the host forwards as strings and as numbers alike', () => {
    expect(planChaseSlotRound(recordedWith('play-win', { winAmount: 30 })).winAmount).toBe(30);
    expect(planChaseSlotRound(recordedWith('play-win', { winAmount: '30.00' })).winAmount).toBe(30);
  });

  it.each<[string, Record<string, unknown>]>([
    ['no boards', { boards: [], actions: [], rounds: 0 }],
    ['a board of the wrong length', { boards: ['12345'] }],
    ['an unknown symbol on a board', { boards: ['12345123451234z'] }],
    ['a board that is not text', { boards: [15] }],
    ['fewer action lists than boards', { actions: [] }],
    ['a win that is not a number', { winAmount: 'a lot' }],
    ['no currency', { currency: undefined }],
  ])('rejects %s', (_label, changes) => {
    expect(() => planChaseSlotRound(recordedWith('play-lose', changes))).toThrow(ChaseSlotRoundError);
  });

  it('rejects a line on a cell off the board and a Chef on a reel that does not exist', () => {
    const win = recorded('play-win');
    const badLine = [[{ action: 'WIN_LINES', winLines: [{ winLineNumber: 1, symbol: '1', count: 3, cells: [5, 6, 15], multiplier: 1, amount: '1' }], totalAmount: '1' }]];
    const badChef = [[{ action: 'CHEF', chefs: [{ id: 0, column: 5, multiplier: 2 }] }]];

    expect(() => planChaseSlotRound({ ...win, actions: badLine })).toThrow(/cells/);
    expect(() => planChaseSlotRound({ ...win, actions: badChef })).toThrow(/chef column/);
  });

  it('rejects something that is not a reply', () => {
    expect(() => planChaseSlotRound(null)).toThrow(ChaseSlotRoundError);
    expect(() => planChaseSlotRound('boards')).toThrow(ChaseSlotRoundError);
  });
});
