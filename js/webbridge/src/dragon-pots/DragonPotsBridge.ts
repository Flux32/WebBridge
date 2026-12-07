/**
 * The Dragon Pots bridge. The round is atomic: the host forwards the server's play reply (`ApplySpinResult`)
 * and it carries everything — the base spin, the coins into the pots, the jackpot pick and the Hold & Win,
 * whichever the pots triggered or the player bought. The game plays them in that order and then, once per
 * round, calls `notifySpinReady()`: until then the host keeps the bet bar locked and the win parked.
 *
 * There are no steps and nothing to resume: `get-game-state` is always `{}`, so `ApplyGameState` carries
 * `{}` and a reload starts from an idle board.
 *
 * A game may sell the bonus in a shop of its own instead of the host's: `buyBonus(offer)` asks the host to buy
 * it (the round comes back as the usual `ApplySpinResult`, a refusal as `bonusPurchaseRefused`), and its bet
 * stepper asks for the host's bet and balance (`requestBetState`, `stepBet` → `betStateReceived`).
 */
import type {
  BetStatePayload,
  BetStepDirection,
  BonusPurchaseResultPayload,
  CoreCommand,
  DragonPotsBonusBuy,
  DragonPotsGameState,
  DragonPotsSpinResult,
  EngineCommand,
} from '@omega/webbridge-protocol';
import { BridgeBase } from '../core/BridgeBase';
import { BridgeLogger } from '../core/BridgeLogger';
import type { BridgeTransport } from '../core/BridgeTransport';
import { Signal } from '../core/Signal';

export class DragonPotsBridge extends BridgeBase {
  public readonly spinResultReceived = new Signal<DragonPotsSpinResult>();
  public readonly gameConfigReceived = new Signal<unknown>();
  public readonly gameStateReceived = new Signal<DragonPotsGameState>();
  /** The host's bet and balance, in answer to `requestBetState` and to each `stepBet`. */
  public readonly betStateReceived = new Signal<BetStatePayload>();
  /** The host did not take a `buyBonus`: nothing was charged and no round follows. */
  public readonly bonusPurchaseRefused = new Signal<BonusPurchaseResultPayload>();

  public lastSpinResult: DragonPotsSpinResult | null = null;
  public lastGameConfig: unknown = null;
  public lastGameState: DragonPotsGameState | null = null;
  public lastBetState: BetStatePayload | null = null;

  public constructor(transport: BridgeTransport) {
    super(transport);
  }

  /** Called by the game once the scene takes data. */
  public start(): void {
    this.beginInitialSync();
  }

  public override requestGameConfig(): void {
    this.transport.send({ type: 'RequestGameConfig' });
  }

  public override requestGameState(): void {
    this.transport.send({ type: 'RequestGameState' });
  }

  protected override applyGameConfig(payload: string): void {
    const config: unknown = JSON.parse(payload);
    this.lastGameConfig = config;
    this.hasReceivedInitialConfig = true;
    this.gameConfigReceived.invoke(config);
  }

  protected override applyGameState(payload: string): void {
    // The platform server owns the shape; the game reads every field it draws by itself.
    const state = JSON.parse(payload) as DragonPotsGameState;
    this.lastGameState = state;
    this.gameStateReceived.invoke(state);
  }

  protected override handleGameCommand(command: Exclude<EngineCommand, CoreCommand>): void {
    switch (command.type) {
      case 'ApplySpinResult': {
        // The platform server owns the shape; the game reads every field it draws by itself.
        const spin = JSON.parse(command.payload) as DragonPotsSpinResult;
        this.lastSpinResult = spin;
        this.spinResultReceived.invoke(spin);
        return;
      }
      case 'ApplyBetState':
        this.lastBetState = command.payload;
        this.betStateReceived.invoke(command.payload);
        return;
      case 'ApplyBonusPurchaseResult':
        // Only a refusal is ever sent: a bought bonus is the spin reply itself.
        if (command.payload.isPurchased) {
          BridgeLogger.warn('[DragonPotsBridge] a bought bonus comes as ApplySpinResult, not ApplyBonusPurchaseResult');
          return;
        }
        this.bonusPurchaseRefused.invoke(command.payload);
        return;
      // The host's common sync also sends road's ladder; a slot has nothing to take from it.
      case 'UpdateCoeffs':
        return;
      default:
        BridgeLogger.warn(`[DragonPotsBridge] ${command.type} does not belong to dragon-pots`);
    }
  }

  // ───────────────────────────── Game → React ─────────────────────────────

  /**
   * The round is played out — base spin, pots, jackpot pick, Hold & Win and the total: the host reveals the
   * win and unlocks the bet bar. Exactly once per `ApplySpinResult`, a bought bonus included.
   */
  public notifySpinReady(): void {
    this.transport.send({ type: 'SpinReady' });
  }

  /**
   * The player bought `offer` in the game's own shop. The host charges bet × price and plays it as a buy from
   * its own shop: the round comes as `ApplySpinResult`, or `bonusPurchaseRefused` says it was not taken (a
   * round on, autoplay, the shop off, the balance short).
   */
  public buyBonus(offer: DragonPotsBonusBuy): void {
    this.transport.send({ type: 'BonusPurchaseRequest', payload: { bonusType: offer } });
  }

  /** Asks for the host's bet and balance: the answer comes on `betStateReceived`. */
  public requestBetState(): void {
    this.transport.send({ type: 'RequestBetState' });
  }

  /** The game's own −/+: the host moves its bet a step, as its bar's arrows do, and answers on `betStateReceived`. */
  public stepBet(direction: BetStepDirection): void {
    this.transport.send({ type: 'StepBet', direction });
  }
}
