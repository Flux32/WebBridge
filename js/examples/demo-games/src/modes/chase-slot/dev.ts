/** The dev page's chase-slot mode: the bridge package's `ChaseSlotMockHost` plays the host. */
import { ChaseSlotMockHost } from '@omega/webbridge-js';
import type { DevMode } from '../../dev/devMode';
import { createDemoBoot } from '../../kit/demoBoot';
import { chaseSlotMode } from '.';

export const devMode: DevMode = {
  boot: createDemoBoot(chaseSlotMode),
  createMockHost: () => {
    const host = new ChaseSlotMockHost();
    return { host, bindKeys: () => void host.bindKeys() };
  },
  hint: 'Space — spin · 1…4 — win, Chef walk, bonus game, loss · H / D — buy Hot Order / Dinner Frenzy · L / C — Lunch Rush / Crazy Kitchen · P / K — Chef Parade / Kitchen Takeover · M — Mystery Order · F — fast game',
};
