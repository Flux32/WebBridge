/**
 * Chase Slot drawn: the win readout over the 5 × 3 reels. A step's board spins in; the Chefs stand on their reels
 * in a frame with their multiplier; the chicken they chase gets a ring, a caught one green, an escaped one red;
 * free spins and Golden Eggs pop where they land; the lines that paid light their cells. Every move is a motion the
 * controller awaits; a fast game plays each in less time.
 */
import { PALETTE } from '../../kit/palette';
import { fillRoundRect, roundRectPath, strokeRoundRect, withAlpha, type Rect } from '../../kit/paint';
import type { Frame, SceneRenderer, Stage } from '../../kit/Stage';
import { drawBanner, type Banner } from '../dragon-pots/dragonPotsOverlays';
import type { ChaseSlotMotions, ChickenOutcome } from './ChaseSlotController';
import { drawSymbol } from './chaseSlotGlyphs';
import { cellRectAt, layoutOf, type ChaseLayout } from './chaseSlotLayout';
import { drawChefs, drawChickenRing, drawFloater, drawLines, type ChickenFx, type Floater } from './chaseSlotOverlays';
import { drawReadout, READOUT_HEIGHT, type ChaseSlotViewModel } from './chaseSlotReadout';
import { ChaseSlotReels, spinMsOf, type ReelCell, type SpinPace } from './chaseSlotReels';
import type { ChefPlan, LinePlan } from './chaseSlotRound';
import type { SymbolKind } from './chaseSlotSymbols';

const BANNER_MS = 900;
const CHEF_MS = 380;
const CHICKEN_MS = 560;
const SPINS_MS = 480;
const EGGS_MS = 480;
const LINES_MS = 760;
const TOTAL_MS = 1000;
/** A fast game plays every motion in this share of its time. */
const FAST_PACE = 0.4;
const EGG_TONE = PALETTE.amber;
const SPINS_TONE = PALETTE.mint;

export class ChaseSlotView implements SceneRenderer, ChaseSlotMotions {
  private readonly reels = new ChaseSlotReels();
  private layout: ChaseLayout = layoutOf({ x: 0, y: 0, width: 0, height: 0 });
  private chefs: readonly ChefPlan[] = [];
  private chefPop = 1;
  private lines: readonly LinePlan[] = [];
  private linesProgress = 0;
  private chicken: ChickenFx | null = null;
  private floater: { readonly floater: Floater; readonly tone: string } | null = null;
  private banner: Banner | null = null;

  public constructor(
    private readonly stage: Stage,
    private readonly model: () => ChaseSlotViewModel,
  ) {}

  public async spin(board: readonly SymbolKind[], pace: SpinPace): Promise<boolean> {
    this.chefs = [];
    this.lines = [];
    this.chicken = null;
    this.reels.prepare(board, pace);
    const spinMs = spinMsOf(pace);
    const isPlayed = await this.play(spinMs, (progress) => this.reels.advance(progress * spinMs));
    if (isPlayed) this.reels.settle();
    return isPlayed;
  }

  public announce(title: string, value: string): Promise<boolean> {
    return this.showBanner({ title, value, progress: 0 }, BANNER_MS);
  }

  public showChefs(chefs: readonly ChefPlan[]): Promise<boolean> {
    this.chefs = chefs;
    this.chefPop = 0;
    return this.play(CHEF_MS, (progress) => (this.chefPop = progress));
  }

  public chase(index: number, outcome: ChickenOutcome): Promise<boolean> {
    const fx: ChickenFx = { index, outcome, progress: 0 };
    this.chicken = fx;
    return this.play(CHICKEN_MS, (progress) => (fx.progress = progress)).finally(() => (this.chicken = null));
  }

  public awardSpins(indices: readonly number[]): Promise<boolean> {
    return this.float({ cells: indices, label: '+1 SPIN', progress: 0 }, SPINS_MS, SPINS_TONE);
  }

  public layEggs(wilds: readonly number[]): Promise<boolean> {
    return this.float({ cells: wilds, label: 'EGG', progress: 0 }, EGGS_MS, EGG_TONE);
  }

  public showLines(lines: readonly LinePlan[]): Promise<boolean> {
    this.lines = lines;
    return this.play(LINES_MS, (progress) => (this.linesProgress = progress));
  }

  public showTotal(winAmount: number): Promise<boolean> {
    const { currency } = this.model();
    return this.showBanner({ title: 'TOTAL WIN', value: `${winAmount.toFixed(2)} ${currency}`, progress: 0 }, TOTAL_MS);
  }

  public celebrate(): void {
    const { board } = this.layout;
    this.stage.celebrate(board.x + board.width / 2, board.y + board.height * 0.4, [PALETTE.cyan, PALETTE.amber, PALETTE.coral]);
  }

  public isAnimating(): boolean {
    return this.model().phase === 'idle';
  }

  public draw(context: CanvasRenderingContext2D, frame: Frame): void {
    const view = this.model();
    const { playfield } = frame;
    const area: Rect = { ...playfield, y: playfield.y + READOUT_HEIGHT, height: playfield.height - READOUT_HEIGHT };
    this.layout = layoutOf(area);
    drawReadout(context, frame, view);
    this.drawReels(context);
    drawChefs(context, this.layout, this.chefs, this.chefPop);
    drawLines(context, this.layout, this.lines, this.linesProgress);
    if (this.chicken !== null) drawChickenRing(context, this.layout, this.chicken);
    if (this.floater !== null) drawFloater(context, this.layout, this.floater.floater, this.floater.tone);
    drawBanner(context, this.layout.board, this.banner);
  }

  private drawReels(context: CanvasRenderingContext2D): void {
    const { board } = this.layout;
    fillRoundRect(context, board, PALETTE.dusk, 16);
    strokeRoundRect(context, board, withAlpha(PALETTE.cyan, 0.4), 1.5, 16);
    context.save();
    roundRectPath(context, board, 16);
    context.clip();
    this.reels.draw(this.layout, (kind, cell) => this.drawCell(context, kind, cell));
    context.restore();
  }

  private drawCell(context: CanvasRenderingContext2D, kind: SymbolKind, { x, y, isBlurred }: ReelCell): void {
    const { cell } = this.layout;
    fillRoundRect(context, cellRectAt(this.layout, { x, y }), PALETTE.panel, 12);
    context.globalAlpha = isBlurred ? 0.55 : 1;
    drawSymbol(context, kind, x, y, cell * 0.86);
    context.globalAlpha = 1;
  }

  private float(floater: Floater, durationMs: number, tone: string): Promise<boolean> {
    this.floater = { floater, tone };
    return this.play(durationMs, (progress) => (floater.progress = progress)).finally(() => (this.floater = null));
  }

  private showBanner(banner: Banner, durationMs: number): Promise<boolean> {
    this.banner = banner;
    return this.play(durationMs, (progress) => (banner.progress = progress)).finally(() => (this.banner = null));
  }

  private play(durationMs: number, onFrame: (progress: number) => void): Promise<boolean> {
    return this.stage.animator.play(durationMs * (this.model().isFastGame ? FAST_PACE : 1), onFrame);
  }
}
