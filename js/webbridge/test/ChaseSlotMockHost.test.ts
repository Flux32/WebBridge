import type { BetStatePayload, BonusPurchaseResultPayload, ChaseSlotSpinResult, EngineCommand } from '@omega/webbridge-protocol';
import { describe, expect, it } from 'vitest';
import { ChaseSlotMockHost } from '../src/chase-slot/ChaseSlotMockHost';
import { lastPayload, recordingGame } from './recordingGame';

const createHost = (options: ConstructorParameters<typeof ChaseSlotMockHost>[0] = { bet: 0.1 }) => {
  const host = new ChaseSlotMockHost(options);
  const game = recordingGame();
  host.attach(game);
  return { host, game };
};

type Game = ReturnType<typeof recordingGame>;

const countOf = (game: Game, type: string): number => game.received.filter((command) => command.type === type).length;

const lastSpin = (game: Game): ChaseSlotSpinResult => lastPayload(game, 'ApplySpinResult') as ChaseSlotSpinResult;

const lastBetState = (game: Game): BetStatePayload | undefined =>
  game.received.filter((command): command is Extract<EngineCommand, { type: 'ApplyBetState' }> => command.type === 'ApplyBetState').at(-1)?.payload;

const refusalsOf = (game: Game): BonusPurchaseResultPayload[] =>
  game.received
    .filter((command): command is Extract<EngineCommand, { type: 'ApplyBonusPurchaseResult' }> => command.type === 'ApplyBonusPurchaseResult')
    .map((command) => command.payload);

/** Presses a key on a fresh target the host listens to. */
const press = (host: ChaseSlotMockHost, code: string): void => {
  const target = new EventTarget();
  host.bindKeys(target);
  target.dispatchEvent(Object.assign(new Event('keydown'), { code }));
};

describe('ChaseSlotMockHost', () => {
  it('answers a play with the whole round in one reply on a 5 x 3 board', () => {
    const { host, game } = createHost();

    host.emit({ type: 'RequestPlay' });

    const spin = lastSpin(game);
    expect(spin.isFinished).toBe(true);
    expect(spin.mode).toBe('base');
    expect(spin.boards[0]).toHaveLength(15);
  });

  it('refuses the next play until the game reports the round played', () => {
    const { host, game } = createHost();

    host.emit({ type: 'RequestPlay' });
    host.emit({ type: 'RequestPlay' });
    host.buyMode('lunch_rush');
    expect(countOf(game, 'ApplySpinResult')).toBe(1);
    expect(game.received.at(-1)?.type).toBe('DisabledPlayPressed');

    host.emit({ type: 'SpinReady' });
    host.emit({ type: 'RequestPlay' });
    expect(countOf(game, 'ApplySpinResult')).toBe(2);
  });

  it('sells a mode at its full price and plays its round in the same reply', () => {
    const { host, game } = createHost();

    host.buyMode('lunch_rush');

    const spin = lastSpin(game);
    expect(spin.betAmount).toBe('10.00');
    expect(spin.bonusBuy).toBe('lunch_rush');
    expect(spin.rounds).toBe(spin.boards.length);
    expect(spin.rounds).toBeGreaterThan(1);
  });

  it('answers the state with an idle round and the config with the mode prices', () => {
    const { host, game } = createHost();

    host.emit({ type: 'RequestGameState' });
    host.emit({ type: 'RequestGameConfig' });

    expect(lastPayload(game, 'ApplyGameState')).toEqual({ status: 'none' });
    expect(lastPayload(game, 'ApplyGameConfig')).toMatchObject({
      bonusBuyMultiplier: { hot_order: 2, dinner_frenzy: 10, chef_parade: 150, kitchen_takeover: 1000, lunch_rush: 100, crazy_kitchen: 200, mystery_order: 300 },
      currency: { code: 'USD' },
    });
  });

  it('forces features by the digit keys and buys by the letter keys', () => {
    const { host, game } = createHost();

    press(host, 'Digit2');
    expect(lastSpin(game).actions.flat().filter((action) => action.action === 'CHEF').length).toBeGreaterThan(1);
    host.emit({ type: 'SpinReady' });

    press(host, 'KeyK');
    expect(lastSpin(game)).toMatchObject({ mode: 'kitchen_takeover', betAmount: '100.00' });
    host.emit({ type: 'SpinReady' });

    press(host, 'KeyF');
    expect(game.received.at(-1)).toEqual({ type: 'SetFastGame', payload: true });
  });

  it('sells an offer of the game\'s own shop, charged at its price, and pays the win once the round is played', () => {
    const { host, game } = createHost({ bet: 0.1, balance: 1000 });

    host.emit({ type: 'BonusPurchaseRequest', payload: { bonusType: 'chef_parade' } });
    const spin = lastSpin(game);
    host.emit({ type: 'RequestBetState' });
    const during = lastBetState(game);
    host.emit({ type: 'SpinReady' });
    host.emit({ type: 'RequestBetState' });

    expect(spin.betAmount).toBe('15.00');
    expect(during).toMatchObject({ balance: '985.00', canBuy: false });
    expect(lastBetState(game)).toMatchObject({ balance: (985 + Number(spin.winAmount)).toFixed(2), canBuy: true });
  });

  it('refuses a buy of the game\'s shop while a round is on, short of the price, or of an offer it does not sell', () => {
    const { host, game } = createHost({ bet: 1, balance: 60 });

    host.emit({ type: 'BonusPurchaseRequest', payload: { bonusType: 'lunch_rush' } });
    host.emit({ type: 'BonusPurchaseRequest', payload: { bonusType: 'golden_egg' } });
    host.emit({ type: 'BonusPurchaseRequest', payload: { bonusType: 'hot_order' } });
    host.emit({ type: 'BonusPurchaseRequest', payload: { bonusType: 'dinner_frenzy' } });

    expect(refusalsOf(game)).toEqual([
      { modeId: 'lunch_rush', isPurchased: false, error: 'Insufficient balance' },
      { modeId: 'golden_egg', isPurchased: false, error: 'Unknown bonus buy' },
      { modeId: 'dinner_frenzy', isPurchased: false, error: 'Active round already exist' },
    ]);
    expect(countOf(game, 'ApplySpinResult')).toBe(1);
  });

  it('steps the bet along its steps and answers each step with the bet state', () => {
    const { host, game } = createHost({ bet: 0.1, betSteps: [0.1, 0.2, 0.5] });

    host.emit({ type: 'StepBet', direction: 'down' });
    expect(lastBetState(game)).toMatchObject({ bet: '0.10', canStepDown: false, canStepUp: true });
    host.emit({ type: 'StepBet', direction: 'up' });
    host.emit({ type: 'StepBet', direction: 'up' });
    expect(lastBetState(game)).toMatchObject({ bet: '0.50', canStepDown: true, canStepUp: false });

    host.emit({ type: 'RequestPlay' });
    expect(lastSpin(game).betAmount).toBe('0.50');
  });
});
