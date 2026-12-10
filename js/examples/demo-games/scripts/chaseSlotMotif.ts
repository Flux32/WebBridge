/** The chase-slot cover motif: the 5 × 3 reels the game draws, a Chef's reel in its frame with a multiplier, a chicken ahead of him. */
import { PALETTE } from '../src/kit/palette.ts';

const CELL = 74;
const PITCH = 84;
const CHEF_REEL = 3;

const cell = (x: number, y: number, fill: string, stroke: string): string =>
  `<rect x="${x - CELL / 2}" y="${y - CELL / 2}" width="${CELL}" height="${CELL}" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="4"/>`;

const disc = (x: number, y: number, radius: number, fill: string): string => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;

/** The Chef's toque and face. */
const chef = (x: number, y: number): string =>
  [disc(x - 12, y - 14, 12, PALETTE.ink), disc(x + 12, y - 14, 12, PALETTE.ink), disc(x, y - 22, 14, PALETTE.ink)].join('') +
  `<rect x="${x - 18}" y="${y - 16}" width="36" height="12" rx="3" fill="${PALETTE.ink}"/>` +
  disc(x, y + 8, 16, PALETTE.copper) +
  disc(x - 6, y + 5, 2.5, PALETTE.night) +
  disc(x + 6, y + 5, 2.5, PALETTE.night);

const chicken = (x: number, y: number): string =>
  `<ellipse cx="${x}" cy="${y + 6}" rx="22" ry="18" fill="${PALETTE.ink}"/>` +
  disc(x + 10, y - 8, 14, PALETTE.ink) +
  [-4, 4, 12].map((dx) => disc(x + dx, y - 22, 4.5, PALETTE.coral)).join('') +
  `<polygon points="${x + 22},${y - 10} ${x + 34},${y - 6} ${x + 22},${y - 2}" fill="${PALETTE.amber}"/>` +
  disc(x + 14, y - 11, 2.2, PALETTE.night);

const badge = (x: number, y: number, label: string): string =>
  `<rect x="${x - 26}" y="${y - 13}" width="52" height="26" rx="13" fill="${PALETTE.amber}"/>` +
  `<text x="${x}" y="${y + 7}" text-anchor="middle" font-size="19" font-weight="900" fill="${PALETTE.night}" font-family="system-ui">${label}</text>`;

export const chaseSlotMotif = (accent: string): string => {
  const parts: string[] = [];
  for (let reel = 0; reel < 5; reel += 1) {
    for (let row = 0; row < 3; row += 1) {
      parts.push(cell((reel - 2) * PITCH, (row - 1) * PITCH - 20, reel === CHEF_REEL ? `${PALETTE.amber}24` : PALETTE.panel, 'none'));
    }
  }
  const frameX = (CHEF_REEL - 2) * PITCH;
  parts.push(`<rect x="${frameX - CELL / 2 - 4}" y="${-PITCH - 20 - CELL / 2 - 4}" width="${CELL + 8}" height="${PITCH * 2 + CELL + 8}" rx="18" fill="none" stroke="${PALETTE.amber}" stroke-width="5"/>`);
  parts.push(chef(frameX, -20), badge(frameX, -PITCH - 20 - CELL / 2 + 2, '×5'));
  parts.push(`<ellipse cx="${-PITCH}" cy="${-20}" rx="${CELL * 0.8}" ry="${CELL * 0.8}" fill="${accent}" fill-opacity="0.18"/>`, chicken(-PITCH, -20));
  parts.push(`<path d="M ${frameX - CELL / 2 - 10} -20 Q ${frameX / 2 - PITCH / 2} -110 ${-PITCH + 36} -52" fill="none" stroke="${accent}" stroke-width="5" stroke-dasharray="4 12" stroke-linecap="round"/>`);
  return parts.join('');
};
