/**
 * Per-mode channels: what the host sends a mode's game bridge beyond the core
 * command set, and what that bridge sends back beyond the core event set.
 * `CoreCommand`/`CoreEvent` are not repeated here — a mode's port adds them
 * on top (`CoreCommand | ModeProtocols[id]['commands']`).
 */
import type {
  BetStateCommand,
  CrushCommand,
  JumperCommand,
  PlinkoCommand,
  SpinCommand,
  TwistCommand,
  WheelCommand,
} from './commands.js';
import type { BetControlEvent, CrushEvent, PlinkoEvent, RoundEvent, WheelEvent } from './events.js';

export interface ModeChannel<TCommand extends { type: string }, TEvent extends { type: string }> {
  readonly commands: TCommand;
  readonly events: TEvent;
}

/**
 * Autoplay/restart/bonus-start commands twist and jumper share with crush's
 * round flow: the host sends the same three regardless of which mode runs.
 */
type SharedRoundCommand = Extract<CrushCommand, { type: 'RestartRound' | 'SetAutoplay' | 'StartBonus' }>;

type TwistCommandChannel =
  | SpinCommand
  | SharedRoundCommand
  | Extract<TwistCommand, { type: 'FreeGamesIntroFinished' }>;

type PlinkoAztecCommand = Extract<
  PlinkoCommand,
  { type: 'SetBallsAmount' | 'SetBetPerBall' | 'ApplyDropResult' | 'ApplyBonusStepResult' }
>;

/**
 * A bonus bought on the host's bar and settled by the server in one reply:
 * the engine plays the series and reports crush's three lifecycle events, but
 * never BonusProgressClear, BonusCleared or BonusPurchaseRequest — the host
 * drives the purchase itself via StartBonus, not an engine event, and clears
 * the progress without a dedicated signal. Twist's bridge (TwistReact:
 * SlotScene.ts / bridgeEntry.ts) and jumper's emit exactly these.
 */
type SeriesBonusEventChannel =
  | RoundEvent
  | Extract<CrushEvent, { type: 'BonusActive' | 'BonusProgressSave' | 'BonusEnded' }>;

export interface ModeProtocols {
  readonly crush: ModeChannel<CrushCommand, CrushEvent>;
  readonly twist: ModeChannel<TwistCommandChannel, SeriesBonusEventChannel>;
  readonly slotCoin: ModeChannel<SpinCommand, RoundEvent>;
  /** @deprecated Используйте `slotCoin`: режим переименован в 1.17.0, канал тот же. */
  readonly slot: ModeProtocols['slotCoin'];
  readonly wheel: ModeChannel<WheelCommand, WheelEvent>;
  readonly plinko: ModeChannel<
    Extract<PlinkoCommand, { type: 'ApplyDropResult' }>,
    Extract<PlinkoEvent, { type: 'DropFinished' }>
  >;
  readonly plinkoAztec: ModeChannel<PlinkoAztecCommand, PlinkoEvent>;
  readonly jumper: ModeChannel<JumperCommand | SharedRoundCommand, SeriesBonusEventChannel>;
  /** One spin reply plays the whole round, free spins included, and is answered with one SpinReady. */
  readonly mineSlot: ModeChannel<SpinCommand, RoundEvent>;
  /**
   * The play reply plays the base spin; a bonus game then goes free spin by free spin — RequestStep from the
   * engine, ApplyBonusStepResult from the host — and the round ends with one SpinReady after the last one.
   */
  readonly fruitLoveFever: ModeChannel<
    SpinCommand | Extract<PlinkoCommand, { type: 'ApplyBonusStepResult' }>,
    RoundEvent | Extract<PlinkoEvent, { type: 'RequestStep' }>
  >;
  /**
   * One spin reply plays the whole round — base spin, pots, jackpot pick, Hold & Win — and is answered with
   * one SpinReady; there are no steps. The game may sell the bonus in a shop of its own: it asks for a buy
   * (BonusPurchaseRequest with the offer as `bonusType`), which comes back as the usual spin reply or, refused,
   * as ApplyBonusPurchaseResult; its bet stepper asks for the host's bet and balance (BetControlEvent →
   * ApplyBetState).
   */
  readonly dragonPots: ModeChannel<
    SpinCommand | BetStateCommand | Extract<CrushCommand, { type: 'ApplyBonusPurchaseResult' }>,
    RoundEvent | BetControlEvent | Extract<CrushEvent, { type: 'BonusPurchaseRequest' }>
  >;
  /**
   * One spin reply plays the whole round — the base board and every bonus board, landed or bought — and is
   * answered with one SpinReady; there are no steps.
   */
  readonly jokerSlot: ModeChannel<SpinCommand, RoundEvent>;
  /**
   * One spin reply plays the whole round — the paid spin, the Chef's steps, a bonus game or a Chef march — and is
   * answered with one SpinReady; there are no steps. Like dragon-pots, the game may sell the paid modes in a shop
   * of its own: BonusPurchaseRequest with the mode as `bonusType` (refused: ApplyBonusPurchaseResult), and its bet
   * stepper asks for the host's bet and balance (BetControlEvent → ApplyBetState).
   */
  readonly chaseSlot: ModeProtocols['dragonPots'];
}

export type ModeProtocolId = keyof ModeProtocols;
