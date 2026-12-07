/**
 * Guards the 1.7.0 shape of the engine unions. `RoundEvent` (1.8.0) is an
 * alias for the same `{ type: 'SpinReady' }` shape `CrushEvent` carried
 * inline before, so it must stay structurally invisible here. 1.9.0 only
 * adds the plinko-aztec bet-per-ball pair, 1.10.0 only crush's difficulty
 * command, 1.15.0 only the game's own play request and 1.16.0 only jumper's
 * two commands and its `StartBonus` payload, 1.17.0 only renames slot's types to
 * slot-coin (same shapes, old names kept as aliases), 1.22.0 only the game's
 * request to open the host's bonus shop, 1.23.0 only its custom analytics event and 1.25.0 only
 * the game's own bet stepper (RequestBetState / StepBet → ApplyBetState): every older member keeps its shape.
 */
import type {
  BetStatePayload,
  BonusPurchaseRequestPayload,
  BonusPurchaseResultPayload,
  GameEventParams,
  Orientation,
  StartBonusPayload,
  StepResultPayload,
  UiVisibilityPayload,
  UnityFrameSamplePayload,
  WinWindowSignalPayload,
} from '../src';
import type { CrushEvent, EngineCommand, EngineEvent, JumperDifficulty, JumperMovePayload } from '../src';
import type { Equal, Expect } from './typeEqual';

type CrushEvent170 =
  | { type: 'BonusProgressSave'; raw: string }
  | { type: 'BonusProgressClear' }
  | { type: 'BonusActive' }
  | { type: 'BonusEnded' }
  | { type: 'BonusCleared' }
  | { type: 'SpinReady' }
  | { type: 'BonusPurchaseRequest'; payload: BonusPurchaseRequestPayload };

type _crushEventUnchanged = Expect<Equal<CrushEvent, CrushEvent170>>;

type EngineCommand170 =
  | { type: 'ApplyWhiteLabel'; payload: boolean }
  | { type: 'SetFastGame'; payload: boolean }
  | { type: 'SetLoggingEnabled'; payload: boolean }
  | { type: 'ChangeOrientation'; payload: Orientation }
  | { type: 'SetAssetsBasePath'; payload: string }
  | { type: 'ApplyTranslations'; payload: string }
  | { type: 'ApplyGameConfig'; payload: string }
  | { type: 'ApplyGameState'; payload: string }
  | { type: 'SetDesktopBetBarViewportMetrics'; payload: string }
  | { type: 'SetMobileBetBarViewportMetrics'; payload: string }
  | { type: 'SyncUiVisibility' }
  | { type: 'DisabledPlayPressed' }
  | { type: 'CashoutPressed' }
  | { type: 'WinWindowOpened' }
  | { type: 'WinWindowClosed' }
  | { type: 'WinWindowSignal'; payload: WinWindowSignalPayload }
  | { type: 'TransitionScreenOpenStarted' }
  | { type: 'TransitionScreenOpenFinished' }
  | { type: 'TransitionScreenCloseStarted' }
  | { type: 'TransitionScreenCloseFinished' }
  | { type: 'SetAutoplay'; payload: boolean }
  | { type: 'RestartRound'; payload: string }
  | { type: 'UpdateCoeffs'; payload: number[] }
  | { type: 'ApplyStepResult'; payload: StepResultPayload }
  | { type: 'StartBonus'; payload: StartBonusPayload }
  | { type: 'ApplyBonusPurchaseResult'; payload: BonusPurchaseResultPayload }
  | { type: 'SetBallsAmount'; payload: number }
  | { type: 'ApplyDropResult'; payload: string }
  | { type: 'ApplyRound'; payload: string }
  | { type: 'ApplySpinResult'; payload: string }
  | { type: 'ApplyBonusStepResult'; payload: string }
  | { type: 'FreeGamesIntroFinished' };

type BetPerBallCommand190 = { type: 'SetBetPerBall'; payload: string };

type DifficultyCommand1100 = { type: 'SetDifficulty'; payload: 'EASY' | 'MEDIUM' | 'HARD' | 'DAREDEVIL' };

type WheelBetBarMetricsCommand1130 = { type: 'SetWheelBetBarMetrics'; payload: string };

type CanvasSizeCommand1140 = { type: 'SetCanvasSize'; payload: string };

type JumperCommand1160 =
  | { type: 'SetJumperDifficulty'; payload: JumperDifficulty }
  | { type: 'ApplyJumperMove'; payload: JumperMovePayload };

type BetStateCommand1250 = { type: 'ApplyBetState'; payload: BetStatePayload };

type _engineCommandUnchanged = Expect<
  Equal<
    EngineCommand,
    | EngineCommand170
    | BetPerBallCommand190
    | DifficultyCommand1100
    | WheelBetBarMetricsCommand1130
    | CanvasSizeCommand1140
    | JumperCommand1160
    | BetStateCommand1250
  >
>;

type EngineEvent170 =
  | { type: 'PlaySound'; key: string; volume?: number }
  | { type: 'PlayMusic'; key: string; volume?: number }
  | { type: 'PlayLoop'; key: string; volume?: number }
  | { type: 'StopLoop'; key: string }
  | { type: 'SetVolume'; key: string; volume: number }
  | { type: 'UiVisibility'; payload: UiVisibilityPayload }
  | { type: 'RequestGameConfig' }
  | { type: 'RequestGameState' }
  | { type: 'RequestWhiteLabel' }
  | { type: 'RequestFastGame' }
  | { type: 'FastGameChanged'; enabled: boolean }
  | { type: 'RequestTranslations' }
  | { type: 'RequestBetBarViewportMetrics' }
  | { type: 'OpenTransitionScreen' }
  | { type: 'CloseTransitionScreen' }
  | CrushEvent170
  | { type: 'DropFinished' }
  | { type: 'RequestBallsAmount' }
  | { type: 'RequestStep' }
  | { type: 'RoundShown' }
  | { type: 'UnityFrameSample'; payload: UnityFrameSamplePayload };

type BetPerBallEvent190 = { type: 'RequestBetPerBall' };

type PlayRequestEvent1150 = { type: 'RequestPlay' };

type OpenBonusShopEvent1220 = { type: 'OpenBonusShop' };

type TrackEventEvent1230 = { type: 'TrackEvent'; name: string; params?: GameEventParams };

type BetControlEvent1250 = { type: 'RequestBetState' } | { type: 'StepBet'; direction: 'up' | 'down' };

type _engineEventUnchanged = Expect<
  Equal<
    EngineEvent,
    | EngineEvent170
    | BetPerBallEvent190
    | PlayRequestEvent1150
    | OpenBonusShopEvent1220
    | TrackEventEvent1230
    | BetControlEvent1250
  >
>;
