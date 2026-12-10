/**
 * Mock host of Chase Slot (Chicken Chase): stands in for the shell and answers the game with replies in the
 * backend's shape (`dealChaseSlotRound`). Every play — a spin or a bought mode, charged at its full price — comes
 * back whole as one `ApplySpinResult`; `RequestGameState` answers `{ status: 'none' }`, as `get-game-state` does.
 * A rare feature can be forced for the next spin instead of waited for. The round stays busy until the game sends
 * `SpinReady`, as the shell's bet bar does.
 *
 * It keeps a wallet as the shell does: each play is charged and its win paid on `SpinReady`. A shop of the game's
 * own is served too: `BonusPurchaseRequest` buys the mode it names (or is refused with `ApplyBonusPurchaseResult`),
 * and `RequestBetState` / `StepBet` are answered with `ApplyBetState`.
 */
import type {
  BetStatePayload,
  BetStepDirection,
  ChaseSlotBonusBuy,
  EngineCommand,
  EngineEvent,
  WebGameBridge,
  WebHostBridge,
} from '@omega/webbridge-protocol';
import { BridgeLogger } from '../core/BridgeLogger';
import { logTrackEvent } from '../mock/logTrackEvent';
import { MODE_PRICES } from './chaseSlotMockTables';
import { dealChaseSlotRound, priceOf, type ChaseSlotMockOutcome } from './chaseSlotMockRound';

export interface ChaseSlotMockHostOptions {
  currency: string;
  /** The bet at the start, in currency units; the stepper moves it along `betSteps`. */
  bet: number;
  /** The bets the stepper goes through, lowest first. */
  betSteps: readonly number[];
  /** The wallet at the start. */
  balance: number;
  random: () => number;
}

const DEFAULTS: ChaseSlotMockHostOptions = {
  currency: 'USD',
  bet: 1,
  betSteps: [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100],
  balance: 100_000,
  random: Math.random,
};

/** As the stage server words its refusals. */
const REFUSALS = { busy: 'Active round already exist', short: 'Insufficient balance', unknown: 'Unknown bonus buy' } as const;

const money = (amount: number): string => amount.toFixed(2);

const isBonusBuy = (value: unknown): value is ChaseSlotBonusBuy => typeof value === 'string' && Object.prototype.hasOwnProperty.call(MODE_PRICES, value);

/** Digit keys force a base spin's feature. */
const FORCED_BY_KEY: Readonly<Record<string, ChaseSlotMockOutcome>> = { Digit1: 'win', Digit2: 'chef', Digit3: 'bonus', Digit4: 'lose' };

/** Letter keys buy a mode: its first letter, the two Chef modes by Parade and Takeover. */
const BOUGHT_BY_KEY: Readonly<Record<string, ChaseSlotBonusBuy>> = {
  KeyH: 'hot_order',
  KeyD: 'dinner_frenzy',
  KeyL: 'lunch_rush',
  KeyP: 'chef_parade',
  KeyC: 'crazy_kitchen',
  KeyM: 'mystery_order',
  KeyK: 'kitchen_takeover',
};

export class ChaseSlotMockHost implements WebHostBridge {
  private readonly options: ChaseSlotMockHostOptions;
  private game: WebGameBridge | null = null;
  /** Busy from the play until the game's `SpinReady`. */
  private isBusy = false;
  private isFastGame = false;
  private bet: number;
  private balance: number;
  /** The win of the round in play, paid once the game reports it played. */
  private pendingWin = 0;

  public constructor(options: Partial<ChaseSlotMockHostOptions> = {}) {
    this.options = { ...DEFAULTS, ...options };
    this.bet = this.options.bet;
    this.balance = this.options.balance;
  }

  /** The wallet as the host's bar shows it now. */
  public get betState(): BetStatePayload {
    const steps = this.options.betSteps;
    const isFree = !this.isBusy;
    return {
      bet: money(this.bet),
      balance: money(this.balance),
      currency: this.options.currency,
      canStepDown: isFree && steps.some((step) => step < this.bet),
      canStepUp: isFree && steps.some((step) => step > this.bet),
      canBuy: isFree,
    };
  }

  public attach(game: WebGameBridge): void {
    this.game = game;
  }

  public emit(event: EngineEvent): void {
    switch (event.type) {
      case 'TrackEvent':
        logTrackEvent(event);
        return;
      case 'RequestGameConfig':
        this.send({ type: 'ApplyGameConfig', payload: JSON.stringify(this.gameConfig()) });
        return;
      case 'RequestGameState':
        this.resync();
        return;
      case 'RequestFastGame':
        this.send({ type: 'SetFastGame', payload: this.isFastGame });
        return;
      case 'SpinReady':
        this.finishRound();
        return;
      case 'RequestPlay':
        if (this.isBusy || this.balance < this.bet) this.send({ type: 'DisabledPlayPressed' });
        else this.spin();
        return;
      case 'BonusPurchaseRequest':
        this.buyForGame(event.payload.bonusType);
        return;
      case 'RequestBetState':
        this.send({ type: 'ApplyBetState', payload: this.betState });
        return;
      case 'StepBet':
        this.stepBet(event.direction);
        this.send({ type: 'ApplyBetState', payload: this.betState });
        return;
      default:
        return;
    }
  }

  public ready(): void {}

  public setProgress(): void {}

  /** A spin at the bet; `outcome` forces a base-game feature (a dev key), else the draw decides. */
  public spin(outcome?: ChaseSlotMockOutcome): void {
    this.play(outcome === undefined ? {} : { outcome });
  }

  /** A bought mode: the play's amount is the full price, `bet × priceInBets`. */
  public buyMode(bonusBuy: ChaseSlotBonusBuy): void {
    this.play({ bonusBuy });
  }

  /** The bar's −/+: the next bet along `betSteps`; nothing moves while a round is in play. */
  public stepBet(direction: BetStepDirection): void {
    if (this.isBusy) return;
    const steps = this.options.betSteps;
    const next = direction === 'up' ? steps.find((step) => step > this.bet) : [...steps].reverse().find((step) => step < this.bet);
    if (next !== undefined) this.bet = next;
  }

  /** `ApplyGameState` as `get-game-state` reports it — always `{ status: 'none' }`: a round never outlives its reply. */
  public resync(): void {
    this.send({ type: 'ApplyGameState', payload: JSON.stringify({ status: 'none' }) });
  }

  /** The bet bar's fast-game switch. */
  public toggleFastGame(): void {
    this.isFastGame = !this.isFastGame;
    this.send({ type: 'SetFastGame', payload: this.isFastGame });
  }

  /**
   * Space — spin; 1…4 — a spin with a win, a Chef's walk, a bonus game, a loss; H / D — buy Hot Order / Dinner
   * Frenzy; L / C — Lunch Rush / Crazy Kitchen; P / K — Chef Parade / Kitchen Takeover; M — Mystery Order;
   * G — re-send the game state; F — fast game.
   */
  public bindKeys(target: EventTarget = window): () => void {
    const onKey = (event: Event): void => {
      const { code } = event as KeyboardEvent;
      const forced = FORCED_BY_KEY[code];
      const bought = BOUGHT_BY_KEY[code];
      if (forced !== undefined) this.spin(forced);
      else if (bought !== undefined) this.buyMode(bought);
      else if (code === 'Space') this.emit({ type: 'RequestPlay' });
      else if (code === 'KeyG') this.resync();
      else if (code === 'KeyF') this.toggleFastGame();
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }

  private play(choice: { outcome?: ChaseSlotMockOutcome; bonusBuy?: ChaseSlotBonusBuy }): void {
    if (this.isBusy) {
      // The stage server refuses a second play while one is in flight.
      BridgeLogger.warn('[ChaseSlotMockHost] play while a round is in play: Active round already exist');
      return;
    }
    const { currency, random } = this.options;
    const reply = dealChaseSlotRound({ bet: this.bet, currency, random, ...choice });
    this.isBusy = true;
    this.balance -= Number(reply.betAmount);
    this.pendingWin = Number(reply.winAmount);
    this.send({ type: 'ApplySpinResult', payload: JSON.stringify(reply) });
  }

  /** The game's own shop bought `offer`: played as a buy, or refused as the shell refuses it. */
  private buyForGame(offer: unknown): void {
    const modeId = typeof offer === 'string' ? offer : '';
    const refusal = !isBonusBuy(offer) ? REFUSALS.unknown : this.isBusy ? REFUSALS.busy : this.balance < this.bet * priceOf(offer) ? REFUSALS.short : null;
    if (refusal !== null || !isBonusBuy(offer)) {
      this.send({ type: 'ApplyBonusPurchaseResult', payload: { modeId, isPurchased: false, error: refusal ?? REFUSALS.unknown } });
      return;
    }
    this.buyMode(offer);
  }

  private finishRound(): void {
    if (!this.isBusy) BridgeLogger.warn('[ChaseSlotMockHost] SpinReady without a round in play');
    else this.balance += this.pendingWin;
    this.pendingWin = 0;
    this.isBusy = false;
  }

  /** As the backend's `get-game-config`: limits, currency and the mode prices. */
  private gameConfig(): unknown {
    const { currency } = this.options;
    return {
      bonusBuyMultiplier: Object.fromEntries(Object.entries(MODE_PRICES)),
      betConfig: { minBetAmount: '0.10', maxBetAmount: '10000.00', maxWinAmount: '100000.00', defaultBetAmount: '1.00', betPresets: [], currency },
      currency: { code: currency, type: 'FIAT', displayName: '$', decimalPlaces: 2 },
    };
  }

  private send(command: EngineCommand): void {
    this.game?.receive(command);
  }
}
