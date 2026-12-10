/**
 * The long parts of a chase-slot round: the Chef's walk, a bonus game in which the Chef chases a chicken, and a
 * Chef march. Each returns its steps — a board with the events of its step — and what they paid in money.
 */
import type { ChaseSlotAction, ChaseSlotBonusGame, ChaseSlotChef } from '@omega/webbridge-protocol';
import {
  dealBoard,
  evaluateLines,
  grown,
  pickOf,
  placeChefs,
  plainCells,
  reelCells,
  reelOf,
  type RandomSource,
} from './chaseSlotMockBoards';
import { BONUS_GAMES, CHICKEN, GOLDEN_EGG, REELS } from './chaseSlotMockTables';

export interface MockStep {
  readonly board: string;
  readonly actions: ChaseSlotAction[];
}

export interface MockPlay {
  readonly steps: MockStep[];
  /** What the steps paid, in money. */
  readonly paid: number;
}

const LAST_REEL = REELS - 1;
/** A bonus game ends at its last free spin or, at the latest, here. */
const MAX_BONUS_STEPS = 60;
const CHICKEN_SPAWN_CHANCE = 0.2;
const CHICKEN_ESCAPE_CHANCE = 0.55;

const spinAction = (flags: { respin?: boolean; march?: boolean; included?: boolean } = {}): ChaseSlotAction => ({
  action: 'SPIN',
  respin: flags.respin ?? false,
  march: flags.march ?? false,
  included: flags.included ?? false,
});

const copyOf = (chefs: readonly ChaseSlotChef[]): ChaseSlotChef[] => chefs.map((chef) => ({ ...chef }));

/** A step's board, the Chefs on it, the events so far and the lines it pays — closed into a step and its money. */
const closeStep = (board: string[], chefs: readonly ChaseSlotChef[], events: ChaseSlotAction[], unit: number): { step: MockStep; paid: number } => {
  const lines = evaluateLines(board, chefs, unit);
  return { step: { board: board.join(''), actions: lines === null ? events : [...events, lines] }, paid: lines === null ? 0 : Number(lines.totalAmount) };
};

/**
 * The Chef's walk after a paid spin of the base game: it enters the fifth reel at ×2 and steps a reel left, a
 * multiplier more each step, then leaves. The paid spin is the first step; the rest are `included`.
 */
export const playChefWalk = (first: string[], unit: number, random: RandomSource): MockPlay => {
  const steps: MockStep[] = [];
  let paid = 0;
  const chefs: ChaseSlotChef[] = [{ id: 0, column: LAST_REEL, multiplier: 2 }];
  const open = (board: string[], events: ChaseSlotAction[]): void => {
    placeChefs(board, chefs);
    const closed = closeStep(board, chefs, [...events, { action: 'CHEF', chefs: copyOf(chefs) }], unit);
    steps.push(closed.step);
    paid += closed.paid;
  };
  open(first, [spinAction()]);
  while (chefs[0]!.column > 0) {
    chefs[0] = { ...chefs[0]!, column: chefs[0]!.column - 1, multiplier: grown(chefs[0]!.multiplier, 1) };
    open(dealBoard(0, random), [spinAction({ respin: true, included: true })]);
  }
  const exit = closeStep(dealBoard(0, random), [], [spinAction({ respin: true, included: true }), { action: 'CHEF', chefs: [] }], unit);
  steps.push(exit.step);
  return { steps, paid: paid + exit.paid };
};

interface Chase {
  chef: ChaseSlotChef;
  /** Passes of the Chef over the reels so far. */
  pass: number;
  /** The Chicken's cell, or `null` while there is none on the board. */
  chicken: number | null;
  /** Eggs the escaped chickens laid, turned into Golden Eggs by the next respin. */
  bank: number;
  spinsLeft: number;
  /** The last step caught the chicken: the next spin is free. */
  isRespin: boolean;
}

/** The chicken's step: it spawns ahead of the Chef, or is caught by it, or runs a reel left and lays an egg. */
const chickenEvents = (chase: Chase, board: string[], random: RandomSource): ChaseSlotAction[] => {
  const events: ChaseSlotAction[] = [];
  if (chase.chicken === null) {
    if (chase.chef.column === 0 || random() >= CHICKEN_SPAWN_CHANCE) return events;
    const cell = pickOf(reelCells(Math.floor(random() * chase.chef.column)), random);
    chase.chicken = cell;
    chase.spinsLeft += 1;
    board[cell] = CHICKEN;
    events.push({ action: 'CHICKEN', index: cell, caught: false, escaped: false });
    events.push({ action: 'FREE_SPINS', indices: [cell], count: 1, remaining: chase.spinsLeft });
    return events;
  }
  const reel = reelOf(chase.chicken);
  if (chase.chef.column === reel) {
    events.push({ action: 'CHICKEN', index: chase.chicken, caught: true, escaped: false });
    chase.chicken = null;
    chase.isRespin = true;
    return events;
  }
  board[chase.chicken] = CHICKEN;
  const isEscaping = random() < CHICKEN_ESCAPE_CHANCE;
  events.push({ action: 'CHICKEN', index: chase.chicken, caught: false, escaped: isEscaping });
  if (!isEscaping) return events;
  chase.bank += 1;
  chase.chicken = reel === 0 ? null : chase.chicken - 1;
  return events;
};

const stepChef = (chase: Chase, growth: readonly number[]): void => {
  if (chase.chef.column > 0) {
    chase.chef = { ...chase.chef, column: chase.chef.column - 1 };
    return;
  }
  const step = growth[Math.min(chase.pass, growth.length - 1)]!;
  chase.pass += 1;
  chase.chef = { ...chase.chef, column: LAST_REEL, multiplier: grown(chase.chef.multiplier, step) };
};

/** Chicken Hunt's chicken is on the board from the first step and is a free spin of its own. */
const huntChicken = (chase: Chase, board: string[]): ChaseSlotAction[] => {
  const cell = chase.chicken!;
  chase.spinsLeft += 1;
  board[cell] = CHICKEN;
  return [
    { action: 'CHICKEN', index: cell, caught: false, escaped: false },
    { action: 'FREE_SPINS', indices: [cell], count: 1, remaining: chase.spinsLeft },
  ];
};

/**
 * A bonus game: free spins in which the Chef walks the reels and chases a chicken. A caught chicken is a free
 * respin; an escaped one lays an egg that the next respin turns into a Golden Egg. A new chicken is a free spin;
 * in Chicken Hunt the chicken is there from the first spin.
 */
export const playBonusGame = (bonus: ChaseSlotBonusGame, unit: number, random: RandomSource): MockPlay => {
  const game = BONUS_GAMES[bonus];
  const chase: Chase = {
    chef: { id: 0, column: LAST_REEL, multiplier: game.chefStart },
    pass: 0,
    chicken: bonus === 'chicken_hunt' ? pickOf(reelCells(Math.floor(random() * LAST_REEL)), random) : null,
    bank: 0,
    spinsLeft: game.spins,
    isRespin: false,
  };
  const steps: MockStep[] = [];
  let paid = 0;
  while (chase.spinsLeft > 0 && steps.length < MAX_BONUS_STEPS) {
    const isFirst = steps.length === 0;
    const isRespin = chase.isRespin;
    chase.isRespin = false;
    if (!isRespin) chase.spinsLeft -= 1;
    const board = dealBoard(0, random);
    const chefs = [chase.chef];
    placeChefs(board, chefs);
    const events: ChaseSlotAction[] = isFirst ? [{ action: 'BONUS_START', bonus, spins: game.spins }] : [];
    events.push(spinAction({ respin: isRespin }), { action: 'CHEF', chefs: copyOf(chefs) });
    events.push(...(isFirst && chase.chicken !== null ? huntChicken(chase, board) : chickenEvents(chase, board, random)));
    if (isRespin && chase.bank > 0) {
      const wilds = plainCells(board, chase.bank, random);
      for (const cell of wilds) board[cell] = GOLDEN_EGG;
      events.push({ action: 'GOLDEN_EGGS', wilds, bank: 0 });
      chase.bank = 0;
    }
    const closed = closeStep(board, chefs, events, unit);
    steps.push(closed.step);
    paid += closed.paid;
    stepChef(chase, game.passGrowth);
  }
  return { steps, paid };
};

export interface MarchChef {
  /** The step the Chef enters on (0 — from the start). */
  readonly startsAt: number;
  readonly column: number;
  readonly multiplier: number;
  /** What its multiplier grows by each step. */
  readonly growth: number;
}

/** Chef Parade and Kitchen Takeover: the Chefs walk the reels one reel a step, no bonus game, no free spins. */
export const playChefMarch = (marchers: readonly MarchChef[], unit: number, random: RandomSource): MockPlay => {
  const steps: MockStep[] = [];
  let paid = 0;
  let alive: { id: number; chef: ChaseSlotChef; growth: number }[] = [];
  for (let step = 0; ; step += 1) {
    alive = alive.flatMap((entry) => (entry.chef.column === 0 ? [] : [{ ...entry, chef: { ...entry.chef, column: entry.chef.column - 1, multiplier: grown(entry.chef.multiplier, entry.growth) } }]));
    marchers.forEach(({ startsAt, column, multiplier, growth }, id) => {
      if (startsAt === step) alive.push({ id, chef: { id, column, multiplier }, growth });
    });
    const chefs = alive.map(({ chef }) => chef);
    const board = dealBoard(0, random);
    placeChefs(board, chefs);
    const flags = { respin: step > 0, march: chefs.length > 0 };
    const closed = closeStep(board, chefs, [spinAction(flags), { action: 'CHEF', chefs: copyOf(chefs) }], unit);
    steps.push(closed.step);
    paid += closed.paid;
    if (chefs.length === 0 && marchers.every(({ startsAt }) => startsAt <= step)) return { steps, paid };
  }
};
