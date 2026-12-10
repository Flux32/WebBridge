/**
 * Chase Slot plays the whole round — paid spin, Chef steps, bonus game or Chef march — from one ApplySpinResult
 * and answers it with one SpinReady; no step crosses its channel. A shop of the game's own buys a paid mode
 * through BonusPurchaseRequest (refused: ApplyBonusPurchaseResult) and steps the host's bet (BetControlEvent →
 * ApplyBetState), as dragon-pots' does.
 */
import type { ChaseSlotAction, ChaseSlotBonusBuy, ChaseSlotGameState, ChaseSlotRoundMode, ChaseSlotSpinResult, ModeProtocols } from '../src';
import {
  CHASE_SLOT_ACTIONS,
  CHASE_SLOT_BONUS_GAMES,
  CHASE_SLOT_PAYTABLE,
  CHASE_SLOT_REELS,
  CHASE_SLOT_ROUND_MODES,
  CHASE_SLOT_SYMBOLS,
  CHASE_SLOT_WIN_LINES,
} from '../src';
import type { Equal, Expect } from './typeEqual';

type Channel = ModeProtocols['chaseSlot'];

const _spin: Channel['commands'] = { type: 'ApplySpinResult', payload: '' };
const _ready: Channel['events'] = { type: 'SpinReady' };
const _buy: Channel['events'] = { type: 'BonusPurchaseRequest', payload: { bonusType: 'lunch_rush' } };
const _refused: Channel['commands'] = { type: 'ApplyBonusPurchaseResult', payload: { modeId: 'lunch_rush', isPurchased: false } };
const _askBet: Channel['events'] = { type: 'RequestBetState' };

type _sameChannelAsDragonPots = Expect<Equal<Channel, ModeProtocols['dragonPots']>>;

// @ts-expect-error The round is atomic: the engine never asks for a step.
const _noRequestStep: Channel['events'] = { type: 'RequestStep' };

// @ts-expect-error A bought bonus game comes back in the play reply, not as StartBonus.
const _noStartBonus: Channel['commands'] = { type: 'StartBonus', payload: {} };

type _buys = Expect<
  Equal<ChaseSlotBonusBuy, 'hot_order' | 'dinner_frenzy' | 'chef_parade' | 'kitchen_takeover' | 'lunch_rush' | 'crazy_kitchen' | 'mystery_order'>
>;
type _mode = Expect<Equal<ChaseSlotSpinResult['mode'], ChaseSlotRoundMode>>;
type _lenientCoeff = Expect<Equal<ChaseSlotSpinResult['coeff'], number | string>>;
type _openActions = Expect<Equal<ChaseSlotSpinResult['actions'][number][number], ChaseSlotAction>>;

const _state: ChaseSlotGameState = { status: 'none' };
// @ts-expect-error get-game-state never carries a round to restore.
const _noRoundState: ChaseSlotGameState = { status: 'in-game' };

const _unknownAction: ChaseSlotAction = { action: 'SOMETHING_NEW', extra: 1 };

const _grid: 15 = (CHASE_SLOT_REELS.count * CHASE_SLOT_REELS.rows) as 15;
const _chef: 'a' = CHASE_SLOT_SYMBOLS.chef;
const _kitchenPrice: 1000 = CHASE_SLOT_ROUND_MODES.kitchen_takeover.priceInBets;
const _huntSpins: 12 = CHASE_SLOT_BONUS_GAMES.chicken_hunt.spins;
const _fivePans: 2 = CHASE_SLOT_PAYTABLE['1'][5];
const _lastLine: readonly [0, 11, 7, 13, 4] = CHASE_SLOT_WIN_LINES[19];
const _reveal: 'MYSTERY_REVEAL' = CHASE_SLOT_ACTIONS.mysteryReveal;
