/**
 * The five reels as strips scrolling down, as the other slot demos spin them: a spin builds each reel a strip — the
 * new board on top, fillers, then the board it showed — slides the window from the old board to the new one, and
 * lands with a short overshoot; reels stop one after another. A free spin of a bonus game or a Chef's step is a
 * quick pace of the same motion. Times are nominal: a fast game plays the same strip in less real time.
 */
import { easeOutBack, lerp } from '../../kit/easing';
import { reelCenter, type ChaseLayout } from './chaseSlotLayout';
import { REEL_COUNT, REEL_ROWS } from './chaseSlotRound';
import { FILLER_KINDS, type SymbolKind } from './chaseSlotSymbols';

export type SpinPace = 'full' | 'quick';

interface Timing {
  readonly firstStopMs: number;
  readonly staggerMs: number;
  readonly landMs: number;
}

const TIMINGS: Readonly<Record<SpinPace, Timing>> = {
  full: { firstStopMs: 620, staggerMs: 120, landMs: 220 },
  quick: { firstStopMs: 300, staggerMs: 55, landMs: 130 },
};

/** Cells a reel scrolls per millisecond before it lands. */
const SPIN_SPEED = 0.028;

export const spinMsOf = (pace: SpinPace): number => TIMINGS[pace].firstStopMs + TIMINGS[pace].staggerMs * (REEL_COUNT - 1);

interface Reel {
  strip: SymbolKind[];
  /** The strip index at the window's top row; it falls to 0 as the reel spins. */
  offset: number;
  start: number;
  isBlurred: boolean;
}

/** A symbol's place on screen; `boardIndex` is -1 for a filler passing by. */
export interface ReelCell {
  readonly x: number;
  readonly y: number;
  readonly boardIndex: number;
  readonly isBlurred: boolean;
}

const fillers = (count: number): SymbolKind[] => Array.from({ length: count }, () => FILLER_KINDS[Math.floor(Math.random() * FILLER_KINDS.length)]!);

/** The three symbols a reel shows on a row-major board. */
const reelOf = (board: readonly SymbolKind[], reel: number): SymbolKind[] => Array.from({ length: REEL_ROWS }, (_, row) => board[row * REEL_COUNT + reel]!);

export class ChaseSlotReels {
  private readonly reels: Reel[] = Array.from({ length: REEL_COUNT }, () => ({ strip: fillers(REEL_ROWS), offset: 0, start: 0, isBlurred: false }));
  private pace: SpinPace = 'full';

  /** Sets every reel up to land on `board`, row-major. */
  public prepare(board: readonly SymbolKind[], pace: SpinPace): void {
    this.pace = pace;
    const { firstStopMs, staggerMs, landMs } = TIMINGS[pace];
    this.reels.forEach((reel, index) => {
      const shown = reel.strip.slice(0, REEL_ROWS);
      const travelMs = firstStopMs + staggerMs * index - landMs;
      const fillerCount = Math.max(REEL_ROWS, Math.round(travelMs * SPIN_SPEED) - REEL_ROWS);
      reel.strip = [...reelOf(board, index), ...fillers(fillerCount), ...shown];
      reel.start = REEL_ROWS + fillerCount;
      reel.offset = reel.start;
    });
  }

  /** Puts `board` on the reels at once, without a spin. */
  public show(board: readonly SymbolKind[]): void {
    this.reels.forEach((reel, index) => {
      reel.strip = reelOf(board, index);
      reel.offset = 0;
      reel.isBlurred = false;
    });
  }

  public advance(elapsedMs: number): void {
    const { firstStopMs, staggerMs, landMs } = TIMINGS[this.pace];
    this.reels.forEach((reel, index) => {
      const stopAt = firstStopMs + staggerMs * index;
      const landAt = stopAt - landMs;
      reel.isBlurred = elapsedMs < landAt;
      if (elapsedMs >= stopAt) reel.offset = 0;
      else if (elapsedMs >= landAt) reel.offset = lerp(1, 0, easeOutBack((elapsedMs - landAt) / landMs));
      else reel.offset = lerp(reel.start, 1, elapsedMs / landAt);
    });
  }

  /** Drops the travelled part of the strips once landed: the window shows only the board. */
  public settle(): void {
    for (const reel of this.reels) {
      reel.strip = reel.strip.slice(0, REEL_ROWS);
      reel.offset = 0;
      reel.isBlurred = false;
    }
  }

  public draw(layout: ChaseLayout, drawCell: (kind: SymbolKind, cell: ReelCell) => void): void {
    const pitch = layout.cell + layout.gap;
    this.reels.forEach((reel, index) => {
      const top = reelCenter(layout, index, 0);
      const first = Math.floor(reel.offset) - 1;
      for (let stripIndex = Math.max(0, first); stripIndex <= first + REEL_ROWS + 1; stripIndex += 1) {
        const kind = reel.strip[stripIndex];
        if (kind === undefined) continue;
        const boardIndex = stripIndex < REEL_ROWS ? stripIndex * REEL_COUNT + index : -1;
        drawCell(kind, { x: top.x, y: top.y + (stripIndex - reel.offset) * pitch, boardIndex, isBlurred: reel.isBlurred });
      }
    });
  }
}
