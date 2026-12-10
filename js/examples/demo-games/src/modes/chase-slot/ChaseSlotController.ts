/**
 * Chase Slot on the bridge. One `ApplySpinResult` is the whole round, played in the server's order: each step's
 * board spins in, then its events — the Chefs that walk the reels, the chicken they chase, free spins and Golden
 * Eggs of a bonus game, the lines that pay — and only after the round's total does the host hear the single
 * `SpinReady`, a bought mode included. `ApplyGameState` is always `{ status: 'none' }`: nothing to resume.
 */
import { BridgeLogger, type ChaseSlotBridge } from '@omega/webbridge-js';
import { MoveQueue } from '../../kit/MoveQueue';
import { BONUS_NAMES, type BonusView } from './chaseSlotReadout';
import type { SpinPace } from './chaseSlotReels';
import { ChaseSlotRoundError } from './chaseSlotRead';
import { planChaseSlotRound, type ChaseSlotRoundPlan, type ChefPlan, type LinePlan, type StepEvent, type StepPlan } from './chaseSlotRound';
import type { SymbolKind } from './chaseSlotSymbols';

export type ChickenOutcome = 'seen' | 'caught' | 'escaped';

export interface ChaseSlotMotions {
  spin(board: readonly SymbolKind[], pace: SpinPace): Promise<boolean>;
  /** A banner over the reels: a bonus game starts, Mystery Order reveals. */
  announce(title: string, value: string): Promise<boolean>;
  /** The Chefs stand on the reels after the step; none — they left. */
  showChefs(chefs: readonly ChefPlan[]): Promise<boolean>;
  chase(index: number, outcome: ChickenOutcome): Promise<boolean>;
  /** New chickens landed: a free spin each. */
  awardSpins(indices: readonly number[]): Promise<boolean>;
  layEggs(wilds: readonly number[]): Promise<boolean>;
  showLines(lines: readonly LinePlan[]): Promise<boolean>;
  /** The round's win after a long round: the server's `winAmount`. */
  showTotal(winAmount: number): Promise<boolean>;
  celebrate(): void;
}

export type ChaseSlotPhase = 'idle' | 'spinning' | 'chef' | 'chase' | 'paying' | 'announcing' | 'total' | 'broken';

export class ChaseSlotController {
  public phase: ChaseSlotPhase = 'idle';
  public lastResult = '';
  /** What the round paid so far, in money: lines add up as they play, the round's win replaces it at the end. */
  public win = 0;
  public currency = '';
  public chefs: readonly ChefPlan[] = [];
  /** The bonus game in play; `null` outside it. */
  public bonus: BonusView | null = null;
  private readonly queue = new MoveQueue();
  private readonly unsubscribe: () => void;

  public constructor(
    private readonly bridge: ChaseSlotBridge,
    private readonly motions: ChaseSlotMotions,
  ) {
    this.unsubscribe = bridge.spinResultReceived.add((reply) => this.queue.enqueue(() => this.playRound(reply)));
  }

  public get isFastGame(): boolean {
    return this.bridge.isFastGameEnabled;
  }

  public destroy(): void {
    this.queue.close();
    this.unsubscribe();
  }

  private async playRound(reply: unknown): Promise<boolean> {
    const plan = this.planOf(reply);
    if (plan === null) return true;
    this.begin(plan);
    for (const [index, step] of plan.steps.entries()) {
      if (!(await this.playStep(step, index))) return false;
    }
    return this.finish(plan);
  }

  private begin(plan: ChaseSlotRoundPlan): void {
    this.win = 0;
    this.currency = plan.currency;
    this.chefs = [];
    this.bonus = null;
  }

  private async playStep(step: StepPlan, index: number): Promise<boolean> {
    const start = step.events.find((event) => event.kind === 'bonusStart');
    if (start !== undefined && !(await this.startBonus(start))) return false;
    if (this.bonus !== null && !step.spin.respin) this.bonus = { ...this.bonus, spinsLeft: Math.max(0, this.bonus.spinsLeft - 1) };
    this.phase = 'spinning';
    this.chefs = [];
    if (!(await this.motions.spin(step.board, index === 0 ? 'full' : 'quick'))) return false;
    for (const event of step.events) {
      if (!(await this.playEvent(event))) return false;
    }
    return true;
  }

  private async startBonus(start: Extract<StepEvent, { kind: 'bonusStart' }>): Promise<boolean> {
    const name = BONUS_NAMES[start.bonus];
    this.bonus = { name, spinsLeft: start.spins, bank: 0 };
    this.phase = 'announcing';
    return this.motions.announce(name.toUpperCase(), `${start.spins} free spins`);
  }

  private async playEvent(event: StepEvent): Promise<boolean> {
    switch (event.kind) {
      case 'bonusStart':
        return true;
      case 'mystery':
        this.phase = 'announcing';
        return this.motions.announce('MYSTERY ORDER', event.bonus === 'empty' ? 'Empty kitchen' : BONUS_NAMES[event.bonus]);
      case 'chef':
        this.phase = 'chef';
        this.chefs = event.chefs;
        return this.motions.showChefs(event.chefs);
      case 'chicken':
        this.phase = 'chase';
        if (event.escaped && this.bonus !== null) this.bonus = { ...this.bonus, bank: this.bonus.bank + 1 };
        return this.motions.chase(event.index, event.caught ? 'caught' : event.escaped ? 'escaped' : 'seen');
      case 'freeSpins':
        if (this.bonus !== null) this.bonus = { ...this.bonus, spinsLeft: event.remaining };
        return this.motions.awardSpins(event.indices);
      case 'goldenEggs':
        this.phase = 'chase';
        if (this.bonus !== null) this.bonus = { ...this.bonus, bank: event.bank };
        return this.motions.layEggs(event.wilds);
      case 'lines':
        this.phase = 'paying';
        this.win += event.total;
        return this.motions.showLines(event.lines);
    }
  }

  private async finish(plan: ChaseSlotRoundPlan): Promise<boolean> {
    this.win = plan.winAmount;
    if (plan.steps.length > 1 && plan.winAmount > 0) {
      this.phase = 'total';
      if (!(await this.motions.showTotal(plan.winAmount))) return false;
    }
    this.phase = 'idle';
    this.bonus = null;
    this.chefs = [];
    this.lastResult = plan.winAmount > 0 ? `Won ${plan.winAmount.toFixed(2)} ${plan.currency}` : 'No win';
    if (plan.winAmount > 0) this.motions.celebrate();
    this.bridge.notifySpinReady();
    return true;
  }

  /**
   * The boundary of a reply: one the scene cannot draw truthfully becomes a visible broken state. No `SpinReady`
   * follows — the round was not shown, so the bar stays locked and the fault stays in sight.
   */
  private planOf(reply: unknown): ChaseSlotRoundPlan | null {
    try {
      return planChaseSlotRound(reply);
    } catch (error) {
      if (!(error instanceof ChaseSlotRoundError)) throw error;
      BridgeLogger.error(`[demo chase-slot] ApplySpinResult rejected: ${error.message}`);
      this.phase = 'broken';
      this.lastResult = error.message;
      return null;
    }
  }
}
