import { readFileSync } from 'node:fs';
import type { ChaseSlotSpinResult } from '@omega/webbridge-protocol';

/**
 * The example replies of the backend doc (Chicken Chase WebSocket API, 2026-11-16). The doc cuts its long rounds
 * to their first steps: these keep the steps it shows (`rounds` counts them) and the top-level win of the whole
 * round, and fill in what the page cut off at its edge (a line's `multiplier` and `amount`, the rest of a board)
 * by the doc's own rules.
 */
export const DOC_PLAYS = [
  'play-lose',
  'play-win',
  'play-chef-walk',
  'play-buy-lunch-rush',
  'play-mystery-empty',
  'play-mystery-chicken-hunt',
  'play-chef-parade',
] as const;

export type DocPlay = (typeof DOC_PLAYS)[number];

const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/chase-slot/${name}.json`, import.meta.url), 'utf8'));

// The doc's replies: the shape is the server's, which the protocol types describe.
export const docPlay = (name: DocPlay): ChaseSlotSpinResult => read(name) as ChaseSlotSpinResult;

export const DOC_STATE: unknown = read('state-none');

export const DOC_CONFIG: unknown = read('config');
