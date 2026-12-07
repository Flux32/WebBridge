/**
 * Mock host of Dragon Pots: stands in for the shell and answers the game with replies in the stage
 * backend's shape (`dealDragonPotsRound`). Every play — a spin or a Mighty / Mega / Super buy, charged at its
 * full price — comes back whole as one `ApplySpinResult`; `RequestGameState` answers `{}`, as
 * `get-game-state` does. A rare feature can be forced for the next spin instead of waited for. The round
 * stays busy until the game sends `SpinReady`, as the shell's bet bar does.
 *
 * It keeps a wallet as the shell does: each play is charged and its win paid on `SpinReady`. A shop of the
 * game's own is served too: `BonusPurchaseRequest` buys the offer it names (or is refused with
 * `ApplyBonusPurchaseResult`), and `RequestBetState` / `StepBet` are answered with `ApplyBetState`.
 */
import {
  DRAGON_POTS_BONUS_BUYS,
  type BetStatePayload,
  type BetStepDirection,
  type DragonPotsBonusBuy,
  type EngineCommand,
  type EngineEvent,
  type WebGameBridge,
  type WebHostBridge,
} from '@omega/webbridge-protocol';
import { BridgeLogger } from '../core/BridgeLogger';
import { dealDragonPotsRound, type DragonPotsMockOutcome } from './dragonPotsMockRound';
import { logTrackEvent } from '../mock/logTrackEvent';

export interface DragonPotsMockHostOptions {
  currency: string;
  /** The bet at the start, in currency units; the stepper moves it along `betSteps`. */
  bet: number;
  /** The bets the stepper goes through, lowest first. */
  betSteps: readonly number[];
  /** The wallet at the start. */
  balance: number;
  random: () => number;
}

const DEFAULTS: DragonPotsMockHostOptions = {
  currency: 'USD',
  bet: 1,
  betSteps: [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100],
  balance: 1000,
  random: Math.random,
};

/** As the stage server words its refusals. */
const REFUSALS = { busy: 'Active round already exist', short: 'Insufficient balance', unknown: 'Unknown bonus buy' } as const;

const money = (amount: number): string => amount.toFixed(2);

const isBonusBuy = (value: unknown): value is DragonPotsBonusBuy => typeof value === 'string' && Object.prototype.hasOwnProperty.call(DRAGON_POTS_BONUS_BUYS, value);

/** Digit keys force what the pots trigger: the key is the server's `bonusTypeIndex` + 1. */
const FORCED_BY_KEY: Readonly<Record<string, DragonPotsMockOutcome>> = {
  Digit1: 'Mighty',
  Digit2: 'Mega',
  Digit3: 'Super',
  Digit4: 'Jackpot',
  Digit5: 'Ultra',
  Digit6: 'Supreme',
  Digit7: 'Ultimate',
  Digit8: 'Lose',
};

export class DragonPotsMockHost implements WebHostBridge {
  private readonly options: DragonPotsMockHostOptions;
  private game: WebGameBridge | null = null;
  /** Busy from the play until the game's `SpinReady`. */
  private isBusy = false;
  private isFastGame = false;
  private bet: number;
  private balance: number;
  /** The win of the round in play, paid once the game reports it played. */
  private pendingWin = 0;

  public constructor(options: Partial<DragonPotsMockHostOptions> = {}) {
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

  /** A spin at the bet; `outcome` makes the pots trigger it (a dev key), else the draw decides. */
  public spin(outcome?: DragonPotsMockOutcome): void {
    this.play(outcome === undefined ? {} : { outcome });
  }

  /** A bought Hold & Win: the play's amount is the full price, `bet × price`. */
  public buyBonus(bonusBuy: DragonPotsBonusBuy): void {
    this.play({ bonusBuy });
  }

  /** The bar's −/+: the next bet along `betSteps`; nothing moves while a round is in play. */
  public stepBet(direction: BetStepDirection): void {
    if (this.isBusy) return;
    const steps = this.options.betSteps;
    const next = direction === 'up' ? steps.find((step) => step > this.bet) : [...steps].reverse().find((step) => step < this.bet);
    if (next !== undefined) this.bet = next;
  }

  /** `ApplyGameState` as `get-game-state` reports it — always `{}`: a round never outlives its reply. */
  public resync(): void {
    this.send({ type: 'ApplyGameState', payload: JSON.stringify({}) });
  }

  /** The bet bar's fast-game switch. */
  public toggleFastGame(): void {
    this.isFastGame = !this.isFastGame;
    this.send({ type: 'SetFastGame', payload: this.isFastGame });
  }

  /**
   * Space — spin; 1…7 — a spin that triggers Mighty, Mega, Super, Jackpot, Ultra, Supreme, Ultimate; 8 — coins
   * that trigger nothing; B / N / M — buy Mighty / Mega / Super; G — re-send the game state; F — fast game.
   */
  public bindKeys(target: EventTarget = window): () => void {
    const actions: Record<string, () => void> = {
      Space: () => this.emit({ type: 'RequestPlay' }),
      KeyB: () => this.buyBonus('Mighty'),
      KeyN: () => this.buyBonus('Mega'),
      KeyM: () => this.buyBonus('Super'),
      KeyG: () => this.resync(),
      KeyF: () => this.toggleFastGame(),
    };
    const onKey = (event: Event): void => {
      const { code } = event as KeyboardEvent;
      const forced = FORCED_BY_KEY[code];
      if (forced !== undefined) this.spin(forced);
      else actions[code]?.();
    };
    target.addEventListener('keydown', onKey);
    return () => target.removeEventListener('keydown', onKey);
  }

  private play(choice: { outcome?: DragonPotsMockOutcome; bonusBuy?: DragonPotsBonusBuy }): void {
    if (this.isBusy) {
      // The stage server refuses a second play while one is in flight.
      BridgeLogger.warn('[DragonPotsMockHost] play while a round is in play: Active round already exist');
      return;
    }
    const { currency, random } = this.options;
    const reply = dealDragonPotsRound({ bet: this.bet, currency, random, ...choice });
    this.isBusy = true;
    this.balance -= Number(reply.betAmount);
    this.pendingWin = Number(reply.roundResult.totalWinAmount);
    this.send({ type: 'ApplySpinResult', payload: JSON.stringify(reply) });
  }

  /** The game's own shop bought `offer`: played as a buy, or refused as the shell refuses it. */
  private buyForGame(offer: unknown): void {
    const modeId = typeof offer === 'string' ? offer : '';
    const refusal = !isBonusBuy(offer)
      ? REFUSALS.unknown
      : this.isBusy
        ? REFUSALS.busy
        : this.balance < this.bet * DRAGON_POTS_BONUS_BUYS[offer].priceInBets
          ? REFUSALS.short
          : null;
    if (refusal !== null || !isBonusBuy(offer)) {
      this.send({ type: 'ApplyBonusPurchaseResult', payload: { modeId, isPurchased: false, error: refusal ?? REFUSALS.unknown } });
      return;
    }
    this.buyBonus(offer);
  }

  private finishRound(): void {
    if (!this.isBusy) BridgeLogger.warn('[DragonPotsMockHost] SpinReady without a round in play');
    else this.balance += this.pendingWin;
    this.pendingWin = 0;
    this.isBusy = false;
  }

  /** As the stage backend's `get-game-config`: limits and currency, no bonus prices. */
  private gameConfig(): unknown {
    const { currency } = this.options;
    return {
      betConfig: { minBetAmount: '0.10', maxBetAmount: '10000.00', maxWinAmount: '100000.00', defaultBetAmount: '1.00', betPresets: [], currency },
      currency: { code: currency, type: 'FIAT', displayName: '$', decimalPlaces: 2 },
    };
  }

  private send(command: EngineCommand): void {
    this.game?.receive(command);
  }
}
