/** What Chase Slot draws over its reels: the Chefs' reels with their multipliers, the lines that paid, the chicken's ring, floating labels. */
import { easeOutBack, clamp01 } from '../../kit/easing';
import { drawGlow, drawText, fillRoundRect, strokeRoundRect, withAlpha } from '../../kit/paint';
import { PALETTE } from '../../kit/palette';
import { cellCenter, cellRectAt, reelRect, type ChaseLayout } from './chaseSlotLayout';
import { drawMultiplierBadge } from './chaseSlotGlyphs';
import type { ChefPlan, LinePlan } from './chaseSlotRound';
import type { ChickenOutcome } from './ChaseSlotController';

export interface ChickenFx {
  readonly index: number;
  readonly outcome: ChickenOutcome;
  /** 0…1 through the ring's life. */
  progress: number;
}

export interface Floater {
  readonly cells: readonly number[];
  readonly label: string;
  progress: number;
}

const OUTCOME_TONES: Readonly<Record<ChickenOutcome, string>> = { seen: PALETTE.amber, caught: PALETTE.mint, escaped: PALETTE.coral };
const OUTCOME_LABELS: Readonly<Record<ChickenOutcome, string>> = { seen: 'CHICKEN!', caught: 'CAUGHT!', escaped: 'ESCAPED!' };

/** Each Chef's reel in a frame with its multiplier; `pop` is 0…1 as the frame lands. */
export const drawChefs = (context: CanvasRenderingContext2D, layout: ChaseLayout, chefs: readonly ChefPlan[], pop: number): void => {
  const scale = easeOutBack(clamp01(pop));
  for (const { column, multiplier } of chefs) {
    const rect = reelRect(layout, column);
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const grown = { x: center.x - (rect.width / 2) * scale, y: center.y - (rect.height / 2) * scale, width: rect.width * scale, height: rect.height * scale };
    drawGlow(context, center.x, center.y, rect.height * 0.7, withAlpha(PALETTE.amber, 0.35 * scale));
    fillRoundRect(context, grown, withAlpha(PALETTE.amber, 0.16), 12);
    strokeRoundRect(context, grown, PALETTE.amber, 3, 12);
    drawMultiplierBadge(context, multiplier, center.x, rect.y + layout.cell * 0.12, layout.cell * scale);
  }
};

/** The lines that paid: the cells lit and a path through each combination. */
export const drawLines = (context: CanvasRenderingContext2D, layout: ChaseLayout, lines: readonly LinePlan[], progress: number): void => {
  if (lines.length === 0) return;
  const reveal = clamp01(progress * 3);
  const pulse = 0.65 + 0.35 * Math.sin(progress * Math.PI * 4);
  context.globalAlpha = reveal;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const { cells } of lines) {
    context.beginPath();
    cells.forEach((cell, step) => {
      const { x, y } = cellCenter(layout, cell);
      if (step === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = withAlpha(PALETTE.amber, 0.55 * pulse);
    context.lineWidth = Math.max(3, layout.cell * 0.07);
    context.stroke();
  }
  const lit = new Set(lines.flatMap(({ cells }) => cells));
  for (const cell of lit) strokeRoundRect(context, cellRectAt(layout, cellCenter(layout, cell)), PALETTE.amber, 3, 12);
  context.globalAlpha = 1;
};

/** The ring on the chicken's cell: green when caught, red when it ran, amber when it was only seen. */
export const drawChickenRing = (context: CanvasRenderingContext2D, layout: ChaseLayout, fx: ChickenFx): void => {
  const { x, y } = cellCenter(layout, fx.index);
  const tone = OUTCOME_TONES[fx.outcome];
  const fade = 1 - clamp01((fx.progress - 0.6) / 0.4);
  context.globalAlpha = fade;
  context.beginPath();
  context.arc(x, y, layout.cell * (0.4 + 0.35 * fx.progress), 0, Math.PI * 2);
  context.strokeStyle = tone;
  context.lineWidth = 4;
  context.stroke();
  drawText(context, OUTCOME_LABELS[fx.outcome], x, y - layout.cell * (0.55 + 0.25 * fx.progress), { size: Math.max(12, layout.cell * 0.2), weight: 900, color: tone });
  context.globalAlpha = 1;
};

/** A label rising over each of its cells: a free spin awarded, a Golden Egg laid. */
export const drawFloater = (context: CanvasRenderingContext2D, layout: ChaseLayout, floater: Floater, tone: string): void => {
  const fade = 1 - clamp01((floater.progress - 0.6) / 0.4);
  context.globalAlpha = fade;
  for (const cell of floater.cells) {
    const { x, y } = cellCenter(layout, cell);
    drawGlow(context, x, y, layout.cell * 0.6, withAlpha(tone, 0.4 * fade));
    drawText(context, floater.label, x, y - layout.cell * (0.3 + 0.35 * floater.progress), { size: Math.max(11, layout.cell * 0.18), weight: 900, color: tone });
  }
  context.globalAlpha = 1;
};
