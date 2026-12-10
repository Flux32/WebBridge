import { ChaseSlotBridge, ChaseSlotMockHost, type ChaseSlotMockOutcome } from '@omega/webbridge-js';
import type { ChaseSlotBonusBuy } from '@omega/webbridge-protocol';
import { describe, expect, it } from 'vitest';
import { ChaseSlotController, type ChaseSlotMotions } from '../src/modes/chase-slot/ChaseSlotController';
import { recorded, recordedWith } from './chaseSlotFixtures';
import { eventTypes, manualMotions, recordingTransport, settle } from './recording';

const setup = (overrides: Partial<ChaseSlotMotions> = {}) => {
  const transport = recordingTransport();
  const bridge = new ChaseSlotBridge(transport);
  const motions = manualMotions();
  let celebrations = 0;
  const controller: ChaseSlotController = new ChaseSlotController(bridge, {
    spin: (_board, pace) => motions.play(`spin:${pace}`),
    announce: (title, value) => motions.play(`announce:${title}|${value}`),
    showChefs: (chefs) => motions.play(`chefs:${chefs.map(({ column, multiplier }) => `${column}x${multiplier}`).join('+')}`),
    chase: (index, outcome) => motions.play(`chase:${index}:${outcome}`),
    awardSpins: (indices) => motions.play(`spins:${indices.join(',')}`),
    layEggs: (wilds) => motions.play(`eggs:${wilds.join(',')}`),
    showLines: (lines) => motions.play(`lines:${lines.length}`),
    showTotal: (winAmount) => motions.play(`total:${winAmount}`),
    celebrate: () => void (celebrations += 1),
    ...overrides,
  });
  return { transport, bridge, motions, controller, celebrations: () => celebrations };
};

type Setup = ReturnType<typeof setup>;

const play = (bridge: ChaseSlotBridge, reply: unknown): void => bridge.receive({ type: 'ApplySpinResult', payload: JSON.stringify(reply) });

/** Finishes motions one at a time, recording each with the events the host had heard before it finished. */
const playOneByOne = async ({ motions, transport }: Setup): Promise<string[]> => {
  const played: string[] = [];
  await settle();
  while (motions.pending.length > 0) {
    const [motion] = motions.pending.splice(0);
    played.push(`${motion?.name}${transport.sent.length > 0 ? ` [${eventTypes(transport).join(',')}]` : ''}`);
    motion?.finish();
    await settle();
  }
  return played;
};

describe('ChaseSlotController', () => {
  it('reports a lost spin once the reels stopped', async () => {
    const context = setup();
    play(context.bridge, recorded('play-lose'));

    expect(await playOneByOne(context)).toEqual(['spin:full']);
    expect(eventTypes(context.transport)).toEqual(['SpinReady']);
    expect(context.controller.lastResult).toBe('No win');
    expect(context.celebrations()).toBe(0);
  });

  it('lights the lines of a win and counts them into the readout, then shows the server’s win', async () => {
    const context = setup();
    play(context.bridge, recorded('play-win'));

    expect(await playOneByOne(context)).toEqual(['spin:full', 'lines:2']);
    expect(context.controller.win).toBe(30);
    expect(context.controller.lastResult).toBe('Won 30.00 USD');
    expect(context.celebrations()).toBe(1);
  });

  it('walks the Chef step by step — a full spin for the paid one, quick ones for the included steps — and shows the total once', async () => {
    const context = setup();
    play(context.bridge, recorded('play-chef-walk'));

    const played = await playOneByOne(context);

    expect(played.map((name) => name.replace(/ \[.*\]$/, ''))).toEqual([
      'spin:full', 'chefs:4x2',
      'spin:quick', 'chefs:3x3',
      'spin:quick', 'chefs:2x4',
      'spin:quick', 'chefs:1x5', 'lines:5',
      'total:275',
    ]);
    expect(played.slice(0, -1).every((name) => !name.includes('SpinReady'))).toBe(true);
    expect(eventTypes(context.transport)).toEqual(['SpinReady']);
  });

  it('announces a bought bonus game before its first spin and counts its free spins down', async () => {
    const spinsLeft: (number | null)[] = [];
    const context: Setup = setup({
      spin: () => {
        spinsLeft.push(context.controller.bonus?.spinsLeft ?? null);
        return context.motions.play('spin');
      },
    });
    play(context.bridge, recorded('play-buy-lunch-rush'));

    const played = (await playOneByOne(context)).map((name) => name.replace(/ \[.*\]$/, ''));

    expect(played.slice(0, 3)).toEqual(['announce:LUNCH RUSH|10 free spins', 'spin', 'chefs:4x2']);
    expect(spinsLeft).toEqual([9, 8, 7]);
    expect(context.controller.bonus).toBeNull();
  });

  it('follows Mystery Order into its bonus game and takes the chicken’s free spin as the server counts it', async () => {
    const left: (number | undefined)[] = [];
    const context: Setup = setup({
      showChefs: () => {
        left.push(context.controller.bonus?.spinsLeft);
        return context.motions.play('chefs');
      },
    });
    play(context.bridge, recorded('play-mystery-chicken-hunt'));

    const played = (await playOneByOne(context)).map((name) => name.replace(/ \[.*\]$/, ''));

    expect(played.slice(0, 4)).toEqual(['spin:full', 'announce:MYSTERY ORDER|Chicken Hunt', 'announce:CHICKEN HUNT|12 free spins', 'spin:quick']);
    expect(played).toContain('chase:10:seen');
    expect(played).toContain('spins:10');
    expect(left).toEqual([11, 11]);
  });

  it('banks an egg for an escaped chicken and empties the bank when the eggs are laid', async () => {
    const banks: (number | undefined)[] = [];
    const context: Setup = setup({
      spin: () => {
        banks.push(context.controller.bonus?.bank);
        return context.motions.play('spin');
      },
      layEggs: () => {
        banks.push(context.controller.bonus?.bank);
        return context.motions.play('eggs');
      },
    });
    const start = (recorded('play-buy-lunch-rush').actions as unknown[][])[0];
    const spin = (respin: boolean) => ({ action: 'SPIN', respin, march: false, included: false });
    const actions = [start, [spin(false), { action: 'CHICKEN', index: 3, caught: false, escaped: true }], [spin(true), { action: 'GOLDEN_EGGS', wilds: [1, 2], bank: 0 }]];
    play(context.bridge, recordedWith('play-buy-lunch-rush', { actions }));

    await playOneByOne(context);

    expect(banks).toEqual([0, 0, 1, 0]);
    expect(eventTypes(context.transport)).toEqual(['SpinReady']);
  });

  it('plays a second round only after the first one is reported', async () => {
    const { transport, bridge, motions } = setup();
    play(bridge, recorded('play-lose'));
    play(bridge, recorded('play-lose'));
    await settle();
    expect(motions.pending).toHaveLength(1);

    motions.pending.splice(0).forEach((motion) => motion.finish());
    await settle();
    expect(eventTypes(transport)).toEqual(['SpinReady']);

    await motions.finishAll();
    expect(eventTypes(transport)).toEqual(['SpinReady', 'SpinReady']);
  });

  it('sends nothing once a motion was cut short', async () => {
    const { transport, bridge } = setup({ spin: () => Promise.resolve(false) });
    play(bridge, recorded('play-win'));
    await settle();
    expect(eventTypes(transport)).toEqual([]);
  });

  it('shows a broken round instead of playing it, and keeps the bar locked', async () => {
    const { transport, bridge, motions, controller } = setup();
    play(bridge, recordedWith('play-lose', { boards: ['12z'] }));
    await motions.finishAll();

    expect(controller.phase).toBe('broken');
    expect(controller.lastResult).toContain('board');
    expect(eventTypes(transport)).toEqual([]);
  });

  const MODES: readonly ChaseSlotBonusBuy[] = ['hot_order', 'dinner_frenzy', 'lunch_rush', 'chef_parade', 'crazy_kitchen', 'mystery_order', 'kitchen_takeover'];
  const SPINS: readonly ChaseSlotMockOutcome[] = ['win', 'chef', 'bonus', 'lose'];

  it.each<ChaseSlotMockOutcome | ChaseSlotBonusBuy>([...SPINS, ...MODES])('plays the mock host’s %s round through to one SpinReady', async (choice) => {
    const { transport, bridge, motions } = setup();
    const host = new ChaseSlotMockHost({ random: seeded(7) });
    host.attach({ receive: (command) => bridge.receive(command), destroy: () => {} });

    if ((MODES as readonly string[]).includes(choice)) host.buyMode(choice as ChaseSlotBonusBuy);
    else host.spin(choice as ChaseSlotMockOutcome);
    await motions.finishAll();

    expect(eventTypes(transport)).toEqual(['SpinReady']);
  });
});

/** A seeded generator (mulberry32): the same rounds on every run. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
