import { ChaseSlotBridge } from '@omega/webbridge-js';
import type { DemoMode } from '../../kit/demoBoot';
import { PALETTE } from '../../kit/palette';
import { ChaseSlotController } from './ChaseSlotController';
import { ChaseSlotView } from './ChaseSlotView';

/** Chase Slot (Chicken Chase): a 5 × 3 line slot where a Chef walks the reels as a growing wild and chases a chicken. */
export const chaseSlotMode: DemoMode<ChaseSlotBridge> = {
  title: 'Chase Slot',
  accent: PALETTE.cyan,
  createBridge: (transport) => new ChaseSlotBridge(transport),
  createScene: ({ bridge, stage }) => {
    const view: ChaseSlotView = new ChaseSlotView(stage, () => controller);
    const controller = new ChaseSlotController(bridge, view);
    return { renderer: view, destroy: () => controller.destroy() };
  },
  startSync: (bridge) => bridge.start(),
};
