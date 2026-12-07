/**
 * События игра → React. Сырой формат движка (префиксы `PlaySound_`, JSON-строки
 * у Unity) разбирается транспортом — бизнес-логика видит только `event.type`.
 */
import type { GameEventParams } from './gameEvents.js';
import type {
  BonusPurchaseRequestPayload,
  UiVisibilityPayload,
  UnityFrameSamplePayload,
} from './payloads.js';

/** События, которые шлёт любой мост независимо от игры. */
export type CoreEvent =
  | { type: 'PlaySound'; key: string; volume?: number }
  | { type: 'PlayMusic'; key: string; volume?: number }
  | { type: 'PlayLoop'; key: string; volume?: number }
  | { type: 'StopLoop'; key: string }
  // Громкость уже играющего звука, включая музыку.
  | { type: 'SetVolume'; key: string; volume: number }
  | { type: 'UiVisibility'; payload: UiVisibilityPayload }
  | { type: 'RequestGameConfig' }
  | { type: 'RequestGameState' }
  | { type: 'RequestWhiteLabel' }
  | { type: 'RequestFastGame' }
  // Поля событий лежат на верхнем уровне, без обёртки payload — как key/volume
  // у звуковых и raw у прогресса бонуса.
  | { type: 'FastGameChanged'; enabled: boolean }
  | { type: 'RequestTranslations' }
  | { type: 'RequestBetBarViewportMetrics' }
  // Игрок сделал ход в самой сцене (тап по полю, своя кнопка игры), а не кнопкой Play бет-бара.
  // Ставку игра не делает и не решает, можно ли её делать: ставка, лимиты, баланс и блокировка
  // кнопки живут в хосте. Хост отвечает так же, как на нажатие Play бет-бара: ход идёт обычным
  // путём (результат приходит командой своего режима), а если Play сейчас неактивна — приходит
  // `DisabledPlayPressed`. Автоплей этим событием не переключается: пока он идёт, ответ тот же отказ.
  | { type: 'RequestPlay' }
  // Игрок нажал в самой сцене свою кнопку бонусного магазина (BUY BONUS). Хост открывает свой
  // магазин бонусов так же, как по кнопке шелла. Магазина у режима нет, он выключен или сейчас
  // заблокирован (раунд, автоплей, бонус) — хост событие молча игнорирует. Ответа нет: покупку
  // игра узнаёт обычными командами своего режима, как при покупке из шелла. Это не
  // `BonusPurchaseRequest`: бонус выбирает и покупает игрок в магазине хоста, а не игра.
  | { type: 'OpenBonusShop' }
  // Собственное событие игры для аналитики (ADR-0011): имя и плоские параметры. Игра называет только
  // событие — игру, сессию, релиз и устройство добавляет шелл. Ответа нет; шелл проверяет событие по
  // правилам `gameEvents.ts` и при нарушении молча отбрасывает его. Без персональных данных и денег.
  | { type: 'TrackEvent'; name: string; params?: GameEventParams }
  | { type: 'OpenTransitionScreen' }
  | { type: 'CloseTransitionScreen' };

/**
 * Движок доиграл анимацию шага/спина и готов принять следующий ход: этим
 * React разблокирует бет-бар. Общее для всех server-driven раундовых
 * режимов (crush, twist, slot-coin), не только Crush.
 */
export type RoundEvent = { type: 'SpinReady' };

/** Куда игра двигает ставку своим степпером: на шаг вверх или вниз, как кнопки −/+ бет-бара. */
export type BetStepDirection = 'up' | 'down';

/**
 * Собственные контролы ставки в игре (её магазин бонусов со степпером), когда бет-бар хоста убран. Ставка,
 * лимиты и баланс остаются у хоста: игра только просит. `RequestBetState` — хост отвечает `ApplyBetState`;
 * `StepBet` — хост двигает ставку на шаг так же, как его −/+ (заблокированные контролы и пределы
 * ставки он проверяет сам), и отвечает `ApplyBetState` с тем, что вышло, даже если ставка не сдвинулась.
 */
export type BetControlEvent =
  | { type: 'RequestBetState' }
  | { type: 'StepBet'; direction: BetStepDirection };

/** События режима Crush. */
export type CrushEvent =
  | { type: 'BonusProgressSave'; raw: string }
  | { type: 'BonusProgressClear' }
  | { type: 'BonusActive' }
  | { type: 'BonusEnded' }
  | { type: 'BonusCleared' }
  | RoundEvent
  | { type: 'BonusPurchaseRequest'; payload: BonusPurchaseRequestPayload };

/** События Plinko. */
export type PlinkoEvent =
  | { type: 'DropFinished' }
  | { type: 'RequestBallsAmount' }
  | { type: 'RequestBetPerBall' }
  | { type: 'RequestStep' };

/** События колеса: раунд показан игроку. */
export type WheelEvent = { type: 'RoundShown' };

/** Телеметрия, которую умеет только Unity-сборка. */
export type UnityOnlyEvent = { type: 'UnityFrameSample'; payload: UnityFrameSamplePayload };

export type EngineEvent =
  | CoreEvent
  | CrushEvent
  | BetControlEvent
  | PlinkoEvent
  | WheelEvent
  | UnityOnlyEvent;

export type EngineEventType = EngineEvent['type'];

/** События бонуса — их хост маршрутизирует отдельно от остальных. */
export type BonusEngineEvent = Extract<
  EngineEvent,
  { type: 'BonusProgressSave' | 'BonusProgressClear' | 'BonusActive' | 'BonusEnded' | 'BonusCleared' }
>;

const BONUS_EVENT_TYPES = new Set<EngineEventType>([
  'BonusProgressSave',
  'BonusProgressClear',
  'BonusActive',
  'BonusEnded',
  'BonusCleared',
]);

export const isBonusEngineEvent = (event: EngineEvent): event is BonusEngineEvent =>
  BONUS_EVENT_TYPES.has(event.type);
