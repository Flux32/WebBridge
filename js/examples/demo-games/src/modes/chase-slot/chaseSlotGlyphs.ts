/**
 * Chase Slot drawn with shapes in the shared palette: a frying pan, a feather, a hot sauce bottle, a rolling pin,
 * the card ranks as type, the Chef in his toque, the Chicken and the Golden Egg. No textures: the bundle stays
 * one file.
 */
import { drawGlow, drawText, fillRoundRect, withAlpha } from '../../kit/paint';
import { PALETTE } from '../../kit/palette';
import type { SymbolKind } from './chaseSlotSymbols';

type Glyph = (context: CanvasRenderingContext2D, x: number, y: number, size: number) => void;

const fillPath = (context: CanvasRenderingContext2D, color: string, path: () => void): void => {
  context.beginPath();
  path();
  context.fillStyle = color;
  context.fill();
};

const disc = (context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void =>
  fillPath(context, color, () => context.arc(x, y, radius, 0, Math.PI * 2));

const ellipse = (context: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, rotation = 0): void =>
  fillPath(context, color, () => context.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2));

const fryingPan: Glyph = (context, x, y, size) => {
  fillRoundRect(context, { x: x + size * 0.12, y: y - size * 0.05, width: size * 0.34, height: size * 0.1 }, PALETTE.copper, size * 0.05);
  disc(context, x - size * 0.08, y, size * 0.3, PALETTE.night);
  disc(context, x - size * 0.08, y, size * 0.25, PALETTE.panel);
  ellipse(context, x - size * 0.08, y + size * 0.02, size * 0.13, size * 0.09, PALETTE.amber);
  disc(context, x - size * 0.08, y + size * 0.01, size * 0.05, PALETTE.coral);
};

const feather: Glyph = (context, x, y, size) => {
  ellipse(context, x, y, size * 0.13, size * 0.34, PALETTE.sky, Math.PI / 5);
  context.strokeStyle = PALETTE.ink;
  context.lineCap = 'round';
  context.lineWidth = Math.max(1.5, size * 0.03);
  context.beginPath();
  context.moveTo(x - size * 0.24, y + size * 0.3);
  context.lineTo(x + size * 0.2, y - size * 0.3);
  context.stroke();
};

const hotSauce: Glyph = (context, x, y, size) => {
  fillRoundRect(context, { x: x - size * 0.16, y: y - size * 0.08, width: size * 0.32, height: size * 0.42 }, PALETTE.coral, size * 0.08);
  fillRoundRect(context, { x: x - size * 0.07, y: y - size * 0.26, width: size * 0.14, height: size * 0.2 }, PALETTE.coral, size * 0.04);
  fillRoundRect(context, { x: x - size * 0.09, y: y - size * 0.36, width: size * 0.18, height: size * 0.1 }, PALETTE.ink, size * 0.03);
  fillRoundRect(context, { x: x - size * 0.16, y: y + size * 0.06, width: size * 0.32, height: size * 0.16 }, PALETTE.amber, size * 0.02);
};

const rollingPin: Glyph = (context, x, y, size) => {
  context.save();
  context.translate(x, y);
  context.rotate(-Math.PI / 7);
  fillRoundRect(context, { x: -size * 0.46, y: -size * 0.035, width: size * 0.92, height: size * 0.07 }, PALETTE.copper, size * 0.03);
  fillRoundRect(context, { x: -size * 0.3, y: -size * 0.12, width: size * 0.6, height: size * 0.24 }, PALETTE.amber, size * 0.08);
  context.restore();
};

const chef: Glyph = (context, x, y, size) => {
  for (const [dx, dy, radius] of [[-0.14, -0.2, 0.15], [0.14, -0.2, 0.15], [0, -0.3, 0.17]] as const) disc(context, x + dx * size, y + dy * size, radius * size, PALETTE.ink);
  fillRoundRect(context, { x: x - size * 0.22, y: y - size * 0.22, width: size * 0.44, height: size * 0.16 }, PALETTE.ink, size * 0.03);
  disc(context, x, y + size * 0.1, size * 0.2, PALETTE.copper);
  for (const side of [-1, 1]) disc(context, x + side * size * 0.07, y + size * 0.06, size * 0.03, PALETTE.night);
  context.strokeStyle = PALETTE.night;
  context.lineCap = 'round';
  context.lineWidth = Math.max(1.5, size * 0.035);
  context.beginPath();
  context.moveTo(x - size * 0.1, y + size * 0.15);
  context.quadraticCurveTo(x, y + size * 0.1, x + size * 0.1, y + size * 0.15);
  context.stroke();
};

const chicken: Glyph = (context, x, y, size) => {
  ellipse(context, x, y + size * 0.06, size * 0.27, size * 0.23, PALETTE.ink);
  for (const dx of [-0.05, 0.03, 0.11]) disc(context, x + dx * size, y - size * 0.2, size * 0.055, PALETTE.coral);
  disc(context, x + size * 0.12, y - size * 0.08, size * 0.19, PALETTE.ink);
  fillPath(context, PALETTE.amber, () => {
    context.moveTo(x + size * 0.28, y - size * 0.1);
    context.lineTo(x + size * 0.4, y - size * 0.06);
    context.lineTo(x + size * 0.28, y - size * 0.02);
    context.closePath();
  });
  disc(context, x + size * 0.17, y - size * 0.12, size * 0.025, PALETTE.night);
  ellipse(context, x - size * 0.08, y + size * 0.1, size * 0.12, size * 0.08, withAlpha(PALETTE.sky, 0.45));
};

const goldenEgg: Glyph = (context, x, y, size) => {
  drawGlow(context, x, y, size * 0.6, withAlpha(PALETTE.amber, 0.5));
  ellipse(context, x, y + size * 0.02, size * 0.22, size * 0.29, PALETTE.amber);
  ellipse(context, x - size * 0.07, y - size * 0.08, size * 0.05, size * 0.09, withAlpha(PALETTE.ink, 0.7), Math.PI / 8);
  drawText(context, 'WILD', x, y + size * 0.1, { size: size * 0.14, weight: 900, color: PALETTE.night });
};

const rank =
  (label: string, color: string): Glyph =>
  (context, x, y, size) =>
    drawText(context, label, x, y, { size: size * (label.length > 1 ? 0.48 : 0.58), weight: 900, color });

const GLYPHS: Readonly<Record<SymbolKind, Glyph>> = {
  fryingPan,
  feather,
  hotSauce,
  rollingPin,
  ace: rank('A', PALETTE.amber),
  king: rank('K', PALETTE.pink),
  queen: rank('Q', PALETTE.violet),
  jack: rank('J', PALETTE.mint),
  ten: rank('10', PALETTE.lime),
  chef,
  chicken,
  goldenEgg,
};

export const drawSymbol = (context: CanvasRenderingContext2D, kind: SymbolKind, x: number, y: number, size: number): void => GLYPHS[kind](context, x, y, size);

/** A Chef's multiplier badge, in the corner of his reel. */
export const drawMultiplierBadge = (context: CanvasRenderingContext2D, multiplier: number, x: number, y: number, size: number): void => {
  fillRoundRect(context, { x: x - size * 0.3, y: y - size * 0.14, width: size * 0.6, height: size * 0.28 }, PALETTE.amber, size * 0.14);
  drawText(context, `×${multiplier}`, x, y + size * 0.01, { size: size * 0.2, weight: 900, color: PALETTE.night });
};
