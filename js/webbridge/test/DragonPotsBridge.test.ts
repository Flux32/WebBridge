import type { BetStatePayload, BonusPurchaseResultPayload, DragonPotsGameState, DragonPotsSpinResult, EngineEvent } from '@omega/webbridge-protocol';
import { describe, expect, it } from 'vitest';
import { DragonPotsBridge } from '../src/dragon-pots/DragonPotsBridge';
import { RECORDED_STATE, recorded } from './dragonPotsFixtures';
import { recordingTransport } from './recordingTransport';

describe('DragonPotsBridge', () => {
  it('hands the whole round — jackpot pick and Hold & Win included — to the scene in one reply', () => {
    const bridge = new DragonPotsBridge(recordingTransport());
    const received: DragonPotsSpinResult[] = [];
    bridge.spinResultReceived.add((spin) => received.push(spin));
    const ultimate = recorded('play-ultimate');

    bridge.receive({ type: 'ApplySpinResult', payload: JSON.stringify(ultimate) });

    expect(received).toEqual([ultimate]);
    expect(bridge.lastSpinResult?.roundResult.jackpotResult?.scenario).toEqual([5, 1, 4, 1, 4, 3, 3, 1]);
    expect(bridge.lastSpinResult?.roundResult.holdAndWinResult?.boardSize).toBe('5x5');
  });

  it('hands the config and the always empty game state over parsed', () => {
    const bridge = new DragonPotsBridge(recordingTransport());
    const configs: unknown[] = [];
    const states: DragonPotsGameState[] = [];
    bridge.gameConfigReceived.add((config) => configs.push(config));
    bridge.gameStateReceived.add((state) => states.push(state));

    bridge.receive({ type: 'ApplyGameConfig', payload: JSON.stringify({ currency: { code: 'USD' } }) });
    bridge.receive({ type: 'ApplyGameState', payload: JSON.stringify(RECORDED_STATE) });

    expect(configs).toEqual([{ currency: { code: 'USD' } }]);
    expect(states).toEqual([{}]);
    expect(bridge.lastGameState).toEqual({});
  });

  it('ignores a command of another mode, a step reply included', () => {
    const bridge = new DragonPotsBridge(recordingTransport());
    const received: unknown[] = [];
    bridge.spinResultReceived.add((spin) => received.push(spin));

    bridge.receive({ type: 'ApplyBonusStepResult', payload: '{}' });
    bridge.receive({ type: 'ApplyDropResult', payload: '{}' });

    expect(received).toEqual([]);
  });

  it('asks for the config and the state, and reports the played round', () => {
    const transport = recordingTransport();
    const bridge = new DragonPotsBridge(transport);

    bridge.requestGameConfig();
    bridge.requestGameState();
    bridge.notifySpinReady();

    expect(transport.sent).toEqual<EngineEvent[]>([{ type: 'RequestGameConfig' }, { type: 'RequestGameState' }, { type: 'SpinReady' }]);
  });

  it('buys an offer of the game\'s own shop and steps the host\'s bet', () => {
    const transport = recordingTransport();
    const bridge = new DragonPotsBridge(transport);

    bridge.requestBetState();
    bridge.stepBet('up');
    bridge.buyBonus('Super');

    expect(transport.sent).toEqual<EngineEvent[]>([
      { type: 'RequestBetState' },
      { type: 'StepBet', direction: 'up' },
      { type: 'BonusPurchaseRequest', payload: { bonusType: 'Super' } },
    ]);
  });

  it('hands over the host\'s bet state and a refused buy', () => {
    const bridge = new DragonPotsBridge(recordingTransport());
    const states: BetStatePayload[] = [];
    const refusals: BonusPurchaseResultPayload[] = [];
    bridge.betStateReceived.add((state) => states.push(state));
    bridge.bonusPurchaseRefused.add((refusal) => refusals.push(refusal));
    const state: BetStatePayload = { bet: '0.2', balance: '5.00', currency: 'USD', canStepDown: true, canStepUp: false, canBuy: true };

    bridge.receive({ type: 'ApplyBetState', payload: state });
    bridge.receive({ type: 'ApplyBonusPurchaseResult', payload: { modeId: 'Super', isPurchased: false, error: 'Insufficient balance' } });
    // A bought bonus is the spin reply itself: a purchased result is no refusal.
    bridge.receive({ type: 'ApplyBonusPurchaseResult', payload: { modeId: 'Mega', isPurchased: true } });

    expect(states).toEqual([state]);
    expect(bridge.lastBetState).toEqual(state);
    expect(refusals).toEqual([{ modeId: 'Super', isPurchased: false, error: 'Insufficient balance' }]);
  });
});
