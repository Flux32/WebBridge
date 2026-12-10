/** The readout over the reels: the round's win so far, the caps label above it, the status lines under it. */
import { CHASE_SLOT_BONUS_GAMES } from '@omega/webbridge-protocol';
import { clamp01, easeOutBack } from '../../kit/easing';
import { drawText } from '../../kit/paint';
import { PALETTE } from '../../kit/palette';
import type { Frame } from '../../kit/Stage';
import type { ChaseSlotPhase } from './ChaseSlotController';
import type { ChefPlan } from './chaseSlotRound';

export interface BonusView {
  readonly name: string;
  readonly spinsLeft: number;
  /** Golden Eggs the escaped chickens laid, waiting for the next respin. */
  readonly bank: number;
}

export interface ChaseSlotViewModel {
  readonly phase: ChaseSlotPhase;
  readonly lastResult: string;
  readonly win: number;
  readonly currency: string;
  readonly chefs: readonly ChefPlan[];
  readonly bonus: BonusView | null;
  readonly isFastGame: boolean;
}

/** The readout's share of the playfield's top: label, number and the two status lines. */
export const READOUT_HEIGHT = 110;

/** A bonus game's name as the shell's shop words it. */
export const BONUS_NAMES: Readonly<Record<keyof typeof CHASE_SLOT_BONUS_GAMES, string>> = {
  lunch_rush: 'Lunch Rush',
  crazy_kitchen: 'Crazy Kitchen',
  chicken_hunt: 'Chicken Hunt',
};

const captionOf = (view: ChaseSlotViewModel): string => {
  switch (view.phase) {
    case 'idle':
      return view.lastResult === '' ? 'Tap to spin' : `${view.lastResult} · tap to spin`;
    case 'spinning':
      return 'Spinning…';
    case 'chef':
      return view.chefs.length === 0 ? 'The Chef leaves the kitchen' : `Chef ×${view.chefs.reduce((sum, { multiplier }) => sum + multiplier, 0)} on the reels`;
    case 'chase':
      return 'The Chef chases the chicken';
    case 'paying':
      return 'Lines pay';
    case 'announcing':
      return 'Round event';
    case 'total':
      return 'Round total';
    case 'broken':
      return `Broken round: ${view.lastResult}`;
  }
};

const bonusLine = ({ bonus }: ChaseSlotViewModel): string => {
  if (bonus === null) return '';
  const eggs = bonus.bank > 0 ? ` · ${bonus.bank} ${bonus.bank === 1 ? 'egg' : 'eggs'} in the bank` : '';
  return `${bonus.name} · ${bonus.spinsLeft} ${bonus.spinsLeft === 1 ? 'spin' : 'spins'} left${eggs}`;
};

export const drawReadout = (context: CanvasRenderingContext2D, frame: Frame, view: ChaseSlotViewModel): void => {
  const { playfield, now } = frame;
  const centerX = playfield.x + playfield.width / 2;
  const top = playfield.y + 12;
  const valueSize = Math.max(26, Math.min(44, playfield.width * 0.1));
  const isBroken = view.phase === 'broken';
  drawText(context, 'WIN', centerX, top, { size: 12, weight: 700, color: PALETTE.inkFaint });
  drawText(context, `${view.win.toFixed(2)} ${view.currency}`.trim(), centerX, top + valueSize * 0.82, {
    size: valueSize,
    weight: 800,
    color: isBroken ? PALETTE.coral : view.win > 0 ? PALETTE.amber : PALETTE.ink,
  });
  const pulse = view.phase === 'idle' ? 0.55 + 0.45 * Math.sin(now / 320) : 1;
  context.globalAlpha = easeOutBack(clamp01(pulse));
  drawText(context, captionOf(view), centerX, top + valueSize * 1.62, { size: 14, weight: 600, color: isBroken ? PALETTE.coral : PALETTE.inkSoft });
  context.globalAlpha = 1;
  drawText(context, bonusLine(view), centerX, top + valueSize * 1.62 + 20, { size: 13, weight: 700, color: PALETTE.amber });
};
