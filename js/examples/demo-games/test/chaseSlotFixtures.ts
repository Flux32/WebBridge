import { readFileSync } from 'node:fs';

/**
 * The example replies of the backend doc (Chicken Chase WebSocket API, 2026-11-16), as the bridge package's tests
 * keep them: a loss, a win, a Chef's walk, a bought Lunch Rush, Mystery Order's two reveals and Chef Parade.
 */
export const recorded = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(`./fixtures/chase-slot/${name}.json`, import.meta.url), 'utf8'));

/** A recorded reply with some top-level fields changed. */
export const recordedWith = (name: string, changes: Record<string, unknown>): Record<string, unknown> => ({ ...recorded(name), ...changes });
