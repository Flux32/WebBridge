/** Where the 5 × 3 reels sit in the playfield; cells are addressed as the backend does, `row * 5 + reel`. */
import type { Rect } from '../../kit/paint';
import { REEL_COUNT, REEL_ROWS } from './chaseSlotRound';

const GAP = 6;
const MAX_CELL = 104;
const MIN_CELL = 26;

export interface ChaseLayout {
  readonly cell: number;
  readonly gap: number;
  readonly board: Rect;
}

export const layoutOf = (area: Rect): ChaseLayout => {
  const byWidth = (area.width - GAP * (REEL_COUNT + 1)) / REEL_COUNT;
  const byHeight = (area.height - GAP * (REEL_ROWS + 1)) / REEL_ROWS;
  const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, byWidth, byHeight));
  const width = cell * REEL_COUNT + GAP * (REEL_COUNT + 1);
  const height = cell * REEL_ROWS + GAP * (REEL_ROWS + 1);
  return { cell, gap: GAP, board: { x: area.x + (area.width - width) / 2, y: area.y + Math.max(0, (area.height - height) / 3), width, height } };
};

/** The centre of a cell by its backend index. */
export const cellCenter = (layout: ChaseLayout, index: number): { x: number; y: number } => reelCenter(layout, index % REEL_COUNT, Math.floor(index / REEL_COUNT));

/** The centre of the cell of a reel and a row. */
export const reelCenter = (layout: ChaseLayout, reel: number, row: number): { x: number; y: number } => {
  const pitch = layout.cell + layout.gap;
  return { x: layout.board.x + layout.gap + reel * pitch + layout.cell / 2, y: layout.board.y + layout.gap + row * pitch + layout.cell / 2 };
};

export const cellRectAt = (layout: ChaseLayout, center: { x: number; y: number }): Rect => ({
  x: center.x - layout.cell / 2,
  y: center.y - layout.cell / 2,
  width: layout.cell,
  height: layout.cell,
});

/** The three cells of a reel as one column. */
export const reelRect = (layout: ChaseLayout, reel: number): Rect => {
  const top = reelCenter(layout, reel, 0);
  return { x: top.x - layout.cell / 2, y: top.y - layout.cell / 2, width: layout.cell, height: layout.cell * REEL_ROWS + layout.gap * (REEL_ROWS - 1) };
};
