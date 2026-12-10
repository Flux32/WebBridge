import type { BetStatePayload, BonusPurchaseResultPayload, ChaseSlotGameState, ChaseSlotSpinResult, EngineEvent } from '@omega/webbridge-protocol';
import { describe, expect, it } from 'vitest';
import { ChaseSlotBridge } from '../src/chase-slot/ChaseSlotBridge';
import { DOC_CONFIG, DOC_PLAYS, DOC_STATE, docPlay } from './chaseSlotFixtures';
import { recordingTransport } from './recordingTransport';

describe('ChaseSlotBridge', () => {
  it('hands the whole round — a mystery reveal and its bonus game included — to the scene in one reply', () => {
    const bridge = new ChaseSlotBridge(recordingTransport());
    const received: ChaseSlotSpinResult[] = [];
    bridge.spinResultReceived.add((spin) => received.push(spin));
    const hunt = docPlay('play-mystery-chicken-hunt');

    bridge.receive({ type: 'ApplySpinResult', payload: JSON.stringify(hunt) });

    expect(received).toEqual([hunt]);
    expect(bridge.lastSpinResult?.actions[0]?.[1]).toEqual({ action: 'MYSTERY_REVEAL', bonus: 'chicken_hunt' });
    expect(bridge.lastSpinResult?.actions[1]?.[0]).toEqual({ action: 'BONUS_START', bonus: 'chicken_hunt', spins: 12 });
  });

  it('hands the config and the idle game state over parsed', () => {
    const bridge = new ChaseSlotBridge(recordingTransport());
    const configs: unknown[] = [];
    const states: ChaseSlotGameState[] = [];
    bridge.gameConfigReceived.add((config) => configs.push(config));
    bridge.gameStateReceived.add((state) => states.push(state));

    bridge.receive({ type: 'ApplyGameConfig', payload: JSON.stringify(DOC_CONFIG) });
    bridge.receive({ type: 'ApplyGameState', payload: JSON.stringify(DOC_STATE) });

    expect(configs).toEqual([DOC_CONFIG]);
    expect(states).toEqual([{ status: 'none' }]);
  });

  it('ignores a command of another mode, a step reply included', () => {
    const bridge = new ChaseSlotBridge(recordingTransport());
    const received: unknown[] = [];
    bridge.spinResultReceived.add((spin) => received.push(spin));

    bridge.receive({ type: 'ApplyBonusStepResult', payload: '{}' });
    bridge.receive({ type: 'ApplyDropResult', payload: '{}' });

    expect(received).toEqual([]);
  });

  it('asks for the config and the state, and reports the played round', () => {
    const transport = recordingTransport();
    const bridge = new ChaseSlotBridge(transport);

    bridge.requestGameConfig();
    bridge.requestGameState();
    bridge.notifySpinReady();

    expect(transport.sent).toEqual<EngineEvent[]>([{ type: 'RequestGameConfig' }, { type: 'RequestGameState' }, { type: 'SpinReady' }]);
  });

  it("buys a round mode in the game's own shop and steps the host's bet", () => {
    const transport = recordingTransport();
    const bridge = new ChaseSlotBridge(transport);

    bridge.requestBetState();
    bridge.stepBet('down');
    bridge.buyRoundMode('chef_parade');

    expect(transport.sent).toEqual<EngineEvent[]>([
      { type: 'RequestBetState' },
      { type: 'StepBet', direction: 'down' },
      { type: 'BonusPurchaseRequest', payload: { bonusType: 'chef_parade' } },
    ]);
  });

  it("hands over the host's bet state and a refused buy", () => {
    const bridge = new ChaseSlotBridge(recordingTransport());
    const states: BetStatePayload[] = [];
    const refusals: BonusPurchaseResultPayload[] = [];
    bridge.betStateReceived.add((state) => states.push(state));
    bridge.bonusPurchaseRefused.add((refusal) => refusals.push(refusal));
    const state: BetStatePayload = { bet: '1.00', balance: '50.00', currency: 'USD', canStepDown: true, canStepUp: true, canBuy: false };

    bridge.receive({ type: 'ApplyBetState', payload: state });
    bridge.receive({ type: 'ApplyBonusPurchaseResult', payload: { modeId: 'kitchen_takeover', isPurchased: false, error: 'Insufficient balance' } });
    bridge.receive({ type: 'ApplyBonusPurchaseResult', payload: { modeId: 'lunch_rush', isPurchased: true } });

    expect(states).toEqual([state]);
    expect(refusals).toEqual([{ modeId: 'kitchen_takeover', isPurchased: false, error: 'Insufficient balance' }]);
  });
});

// The bridge imports only types from a protocol not released yet (docs/guides/releasing.md), so the board size is
// spelled out here.
const BOARD = /^[1-9a-c]{15}$/;

describe('chase-slot doc replies', () => {
  it.each(DOC_PLAYS)('%s has one 15-cell board and one list of events with a SPIN per step', (name) => {
    const play = docPlay(name);

    expect(play.boards).toHaveLength(play.rounds);
    expect(play.actions).toHaveLength(play.rounds);
    for (const board of play.boards) expect(board).toMatch(BOARD);
    for (const step of play.actions) expect(step.some((event) => event.action === 'SPIN')).toBe(true);
  });
});
