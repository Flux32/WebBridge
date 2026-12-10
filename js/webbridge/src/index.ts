export { BridgeAnalytics } from './core/BridgeAnalytics';
export type {
  LevelCompleteParams,
  LevelFailParams,
  LevelStartParams,
  ResourceSinkParams,
  ResourceSourceParams,
} from './core/BridgeAnalytics';
export { BridgeBase } from './core/BridgeBase';
export { BridgeLogger } from './core/BridgeLogger';
export { BridgeStorage } from './core/BridgeStorage';
export { Signal } from './core/Signal';
export type { SignalHandler } from './core/Signal';
export type { BridgeTransport } from './core/BridgeTransport';
export { isCheatsEnabled, isMockEnabled } from './core/mockMode';

export { CrushBridge } from './crush/CrushBridge';
export type { RestartRequest } from './crush/CrushBridge';

export { PlinkoBridge } from './plinko/PlinkoBridge';
export { PlinkoMockHost } from './plinko/PlinkoMockHost';
export type { PlinkoMockHostOptions, PlinkoMockScenario, PlinkoRisk } from './plinko/PlinkoMockHost';

export { PlinkoAztecBridge } from './plinko-aztec/PlinkoAztecBridge';
export type {
  BallsAmountChange,
  BetPerBallChange,
  SelectionDirection,
} from './plinko-aztec/PlinkoAztecBridge';
export { PlinkoAztecMockHost } from './plinko-aztec/PlinkoAztecMockHost';
export type {
  PlinkoAztecMockHostOptions,
  PlinkoAztecMockScenario,
  PlinkoAztecOptionStep,
} from './plinko-aztec/PlinkoAztecMockHost';

export { JumperBridge } from './jumper/JumperBridge';
export { JumperMockHost } from './jumper/JumperMockHost';
export type { JumperMockHostOptions, JumperMockRange, JumperSlotContent } from './jumper/JumperMockHost';

export { TwistBridge } from './twist/TwistBridge';
export type { TwistBonusSeries } from './twist/TwistBridge';

export { WheelBridge } from './wheel/WheelBridge';

export { MineSlotBridge } from './mine-slot/MineSlotBridge';
export { MineSlotMockHost } from './mine-slot/MineSlotMockHost';
export type { MineSlotMockHostOptions } from './mine-slot/MineSlotMockHost';

export { FruitLoveFeverBridge } from './fruit-love-fever/FruitLoveFeverBridge';
export { FruitLoveFeverMockHost } from './fruit-love-fever/FruitLoveFeverMockHost';
export type { FruitLoveFeverMockHostOptions } from './fruit-love-fever/FruitLoveFeverMockHost';

export { DragonPotsBridge } from './dragon-pots/DragonPotsBridge';
export { DragonPotsMockHost } from './dragon-pots/DragonPotsMockHost';
export type { DragonPotsMockHostOptions } from './dragon-pots/DragonPotsMockHost';
export type { DragonPotsMockOutcome } from './dragon-pots/dragonPotsMockRound';

export { JokerSlotBridge } from './joker-slot/JokerSlotBridge';
export { JokerSlotMockHost } from './joker-slot/JokerSlotMockHost';
export type { JokerSlotMockHostOptions } from './joker-slot/JokerSlotMockHost';
export type { JokerSlotMockOutcome } from './joker-slot/jokerSlotMockRound';

export { ChaseSlotBridge } from './chase-slot/ChaseSlotBridge';
export { ChaseSlotMockHost } from './chase-slot/ChaseSlotMockHost';
export type { ChaseSlotMockHostOptions } from './chase-slot/ChaseSlotMockHost';
export type { ChaseSlotMockOutcome } from './chase-slot/chaseSlotMockRound';

export { SlotCoinBridge } from './slot-coin/SlotCoinBridge';
export { SlotCoinMockHost } from './slot-coin/SlotCoinMockHost';
export type { SlotCoinMockHostOptions } from './slot-coin/SlotCoinMockHost';
export { SlotBridge, SlotMockHost } from './slot-coin/legacySlotNames';
export type { SlotMockHostOptions } from './slot-coin/legacySlotNames';

export { MockHost } from './mock/MockHost';
export { MockPanel } from './mock/MockPanel';
export type { MockPanelAction } from './mock/MockPanel';
export type { MockHostOptions } from './mock/MockHost';

export { createWebBoot, registerWebBoot } from './web/createWebBoot';
export type { WebBootConfig } from './web/createWebBoot';
export { createPhaserBoot } from './web/legacyPhaserNames';
export type { PhaserBootConfig } from './web/legacyPhaserNames';

// Форма JSON, что приходит строкой в `*BetBarViewportMetricsReceived`: игре — чтобы
// разбирать её по контракту, а не по памяти.
export type {
  BetBarViewportMetricsPayload,
  ViewportPoint,
  ViewportRect,
} from '@omega/webbridge-protocol';
