/**
 * Формы данных, которыми обмениваются React и игра. Поля нативные
 * (число/булево/объект) — сериализация под конкретный движок делается
 * на стороне транспорта, не здесь.
 */

import type { JumperStartBonusPayload } from './jumper.js';

export type Orientation = 'portrait' | 'landscape';

/** Результат шага, который движок проигрывает (падение блока / проигрыш / выигрыш). */
export interface StepResultPayload {
  isWinMain: boolean;
  coinsTriggered: boolean;
  coinsCollected: number[];
  bonusGame?: unknown;
}

/** Игровая конфигурация раунда (коэффициенты, бонус-режимы, лимиты ставок). */
export interface GameConfigPayload {
  coefficients: number[];
  bonusCounts: Record<string, number>;
  bonusModes: Record<string, { price: string; count: number }>;
  currency?: string;
  minBetAmount?: number;
  maxBetAmount?: number;
  balance?: number;
}

/** Бонус road: лесенка по позициям (покупка / сбор в игре / restore). */
export interface RoadStartBonusPayload {
  modeId: string;
  difficulty: string;
  positions: number[];
  bonusCoefficients?: string;
  betAmount: number;
  currency: string;
  /**
   * Ставка в ВАЛЮТЕ ОТОБРАЖЕНИЯ строкой («$0.05»), как строка кэшаута. Движок
   * считает по ней бонусный TOTAL WIN, чтобы окно бонуса показывало те же
   * доллары, что и кэшаут (betAmount/currency остаются в валюте кошелька —
   * в них движок возвращает прогресс). Пусто → движок берёт betAmount.
   */
  displayBet?: string;
  bonusTotalCoefficient: number;
  bonusTotalWin: string;
  completedIterations: number;
  accumulatedCoefficient: number;
  accumulatedWin: number;
  currentStep: number;
}

/**
 * Бонус twist: купленная серия фри-спинов. Сервер считает её целиком в ответе
 * на покупку, поэтому хост отдаёт игре всю серию одним сообщением — дальше игра
 * крутит спины сама, в своём темпе, и стримит прогресс бонусными событиями.
 *
 * `spins` — раунды в виде обычных спин-ответов (сырой GameState-JSON, как у
 * `ApplySpinResult`): игре не нужно знать формат bonusGameResult, она проигрывает
 * их тем же путём, что и спин живой сессии.
 */
export interface TwistStartBonusPayload {
  /** Сколько фри-спинов объявил сервер; счётчик «Free games left» стартует с него. */
  totalRounds: number;
  spins: string[];
}

export type StartBonusPayload = RoadStartBonusPayload | TwistStartBonusPayload | JumperStartBonusPayload;

/** Ответ на запрос покупки бонуса от движка. */
export interface BonusPurchaseResultPayload {
  modeId: string;
  isPurchased: boolean;
  error?: string;
}

/**
 * Ставка и баланс хоста для собственных контролов игры — своего магазина бонусов со своим степпером ставки
 * (команда `ApplyBetState`). Хост шлёт его в ответ на `RequestBetState` и на каждый `StepBet`. Деньги —
 * десятичные строки в валюте кошелька, как `betPerBall`: через number они не идут.
 */
export interface BetStatePayload {
  /** Ставка бет-бара, например "0.2". */
  bet: string;
  /** Баланс кошелька, например "1000.50". */
  balance: string;
  /** Код валюты кошелька ("USD"). */
  currency: string;
  /** Ставку можно уменьшить на шаг: она не на нижнем пределе и контролы не заблокированы. */
  canStepDown: boolean;
  /** Ставку можно увеличить на шаг. */
  canStepUp: boolean;
  /**
   * Хост сейчас примет покупку бонуса (`BonusPurchaseRequest`): магазин включён, раунд не идёт, бонусная игра
   * не идёт, автоплей выключен и контролы не заблокированы. Баланс игра сверяет с ценой сама.
   */
  canBuy: boolean;
}

/** Видимость UI-элементов, которой управляет движок. */
export interface UiVisibilityPayload {
  hideDesktopBetBar?: boolean;
  hideMobileBetBar?: boolean;
  hideMobileLastWin?: boolean;
  hideSettingsMenuButton?: boolean;
  hideLogo?: boolean;
  hideBottomBalancePanel?: boolean;
  /**
   * Прячет экранную кнопку магазина бонусов (Buy Bonus у режимов с `shopEntry: 'screenButton'`), например
   * на стартовом экране игры или в её вступительном ролике. С 1.24.0.
   */
  hideShopButton?: boolean;
  desktopBetBarInteractable?: boolean;
  mobileBetBarInteractable?: boolean;
}

/** Точка в долях холста движка (0..1); `y` отсчитан от нижнего края, как у Unity viewport. */
export interface ViewportPoint {
  x: number;
  y: number;
}

/** Четыре угла прямоугольника в долях холста движка. */
export interface ViewportRect {
  topLeft: ViewportPoint;
  topRight: ViewportPoint;
  bottomLeft: ViewportPoint;
  bottomRight: ViewportPoint;
}

/**
 * JSON-строка команд `SetDesktopBetBarViewportMetrics` / `SetMobileBetBarViewportMetrics`:
 * сколько холста движка закрывает интерфейс хоста. Все величины — доли холста 0..1, так
 * что игра раскладывается под них в своих координатах, не зная ни DOM, ни CSS-пикселей.
 */
export interface BetBarViewportMetricsPayload {
  widthViewport: number;
  /** Снизу: от нижнего края холста до верхней кромки бет-бара (вместе с кнопкой бонуса). */
  heightEndViewport: number;
  /**
   * Сверху: от верхнего края холста до нижней кромки того, что хост держит у верхнего
   * края экрана поверх игры (полоса Live wins на мобильной раскладке). 0 — сверху ничего.
   * Хост, который поля ещё не знает, его не шлёт — тогда сверху тоже ничего.
   */
  heightStartViewport?: number;
  /** Снизу, но без кнопки бонуса: до верхней кромки самих панелей бара. */
  heightEndWithoutBonusViewport?: number;
  bonusButtonRight?: ViewportPoint;
  betBarRight?: ViewportPoint;
  bonusProgressIndicator?: ViewportRect;
}

/**
 * JSON-строка команды `SetCanvasSize`: размер холста движка в CSS-пикселях страницы — в тех же
 * единицах, что и интерфейс хоста. Через него игра переводит размеры интерфейса хоста
 * (например, масштаб бет-бара) в свои координаты.
 */
export interface CanvasSizePayload {
  widthPx: number;
  heightPx: number;
}

/**
 * JSON-строка команды `SetWheelBetBarMetrics`: где бет-бар колеса закрывает холст движка.
 * Высоты — доли холста 0..1 от его нижнего края, как у Unity viewport.
 */
export interface WheelBetBarMetricsPayload {
  /** Ширина колонки бара (полоса отсчёта, панель ставок, доска) в долях ширины холста. */
  widthViewport: number;
  /** До верхней кромки бара: надпись «PLACE YOUR BETS» над полосой отсчёта раунда. */
  betBarTopViewport: number;
  /** До верхней кромки ленты истории (шарики прошлых раундов) под полосой отсчёта. */
  historyTopViewport: number;
  /** Масштаб бара относительно его макета 1920×1080: 1 — дизайн-размер, 0.5 — вдвое меньше. */
  betBarScale: number;
}

/** Запрос движком покупки бонуса (bet-action). */
export interface BonusPurchaseRequestPayload {
  betAmount?: unknown;
  currency?: unknown;
  difficulty?: unknown;
  bonusType?: unknown;
}

/** Телеметрия кадров: только Unity-сборка, веб-игра её не шлёт. */
export interface UnityFrameSamplePayload {
  startTimeSeconds: number;
  sampleDurationMs: number;
  frameCount: number;
  averageFps: number;
  frameTimeP95Ms: number;
  maximumFrameMs: number;
  jankedFrameCount: number;
  longFrameCount: number;
  estimatedDroppedFrames: number;
  foregroundSequence: number;
}

/**
 * Одно действие внутри раунда slot-coin: сервер описывает ими всё, что происходит
 * поверх выпавшей доски — залипшие монеты, респины, выдачу джекпота. Форма
 * действия зависит от его `action`, поэтому остальные поля открыты.
 */
export interface SlotCoinAction {
  action: string;
  [key: string]: unknown;
}

/**
 * Известные значения `SlotCoinAction.action`. Восстановлены из эталонного клиента
 * hold-and-win; список открыт — сервер может прислать и то, чего здесь нет,
 * поэтому `SlotCoinAction.action` остаётся строкой.
 */
export const SLOT_COIN_ACTIONS = {
  winLines: 'WIN_LINES',
  strikeCoinsCollection: 'STRIKE_COINS_COLLECTION',
  superStrikeCoinsAdded: 'SUPER_STRIKE_COINS_ADDED',
  superStrikeMultiplierAdded: 'SUPER_STRIKE_MULTIPLIER_ADDED',
  superStrikeJackpotAdded: 'SUPER_STRIKE_JACKPOT_ADDED',
  superStrikeMultiplierCollected: 'SUPER_STRIKE_MULTIPLIER_COLLECTED',
  enhancedSuperStrike: 'ENHANCED_SUPER_STRIKE',
  pileOfGold: 'PILE_OF_GOLD',
  bonusRun: 'BONUS_RUN',
  bonusBuy: 'BONUS_BUY',
  bonusSpinsCount: 'BONUS_SPINS_COUNT',
} as const;

/**
 * Монета в действии сбора. `index` — плоский индекс ячейки доски в том же
 * column-major порядке, что и строка доски (`reel * rows + row`); `symbol` —
 * символ доски. Денежные поля приходят строками, как их отдаёт платформа.
 */
export interface SlotCoinBoardCoin {
  index: number;
  symbol?: string;
  payout?: string;
  coeff?: string;
}

/**
 * Сбор монет: они летят из своих ячеек в ячейку `triggerIndex` — ту, где стоит
 * монета-триггер.
 */
export interface SlotCoinCollectionAction extends SlotCoinAction {
  action: typeof SLOT_COIN_ACTIONS.strikeCoinsCollection;
  triggerIndex: number;
  coins: SlotCoinBoardCoin[];
}

/**
 * Результат спина slot-coin целиком: сервер считает раунд одним ответом, игра его
 * только проигрывает. Зеркало `SlotCoinSpinResult` во фронтенде (`src/modes/slot-coin/types.ts`),
 * который нормализует сырой ответ бэка перед отправкой в игру.
 *
 * `boards` — доски раунда по порядку (базовый спин, затем бонусные, если есть);
 * `actions` — по массиву действий на каждую доску. Денежные значения приходят
 * строками, как их отдаёт платформа: приводить их к number — дело игры.
 */
export interface SlotCoinSpinResult {
  betAmount: string;
  coeff: string;
  currency: string;
  isFinished: boolean;
  isWin: boolean;
  winAmount: string;
  rounds: number;
  boards: string[];
  actions: SlotCoinAction[][];
}

/**
 * Значение отметки. Тип назван явно, а не выведен из самого значения: игра
 * читает его типизированно (в C# `int` и `float` — разные типы), а по числу 2
 * не понять, целое оно или дробное.
 */
export type WinWindowSignalValue =
  | { readonly type: 'int'; readonly value: number }
  | { readonly type: 'float'; readonly value: number }
  | { readonly type: 'bool'; readonly value: boolean }
  | { readonly type: 'string'; readonly value: string };

/**
 * Именованная отметка сценария окна результата. Сценарий собирают в
 * games-configurator: он расставляет по времени анимации, звуки и такие вот
 * отметки. Что значит имя, знает только игра — хост его не толкует.
 */
export interface WinWindowSignalPayload {
  /** Ключ окна: `cashout`, `bigWin`, … — одно имя могут слать разные окна. */
  readonly window: string;
  readonly name: string;
  /** Не задано — отметка без значения: игре важен сам факт и его момент. */
  readonly value?: WinWindowSignalValue;
}
