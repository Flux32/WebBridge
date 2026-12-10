# Chase Slot — JS

> Как подключить Chicken Chase к веб-игре на любом JS-движке. Что значат команды и данные — в
> [обзоре режима](README.md).

## Коротко

```ts
import { createWebBoot, ChaseSlotBridge, registerWebBoot } from '@omega/webbridge-js';

registerWebBoot(
  createWebBoot({
    createBridge: (transport) => new ChaseSlotBridge(transport),
    createGame: (bridge, container, _options, host) => {
      const game = new MyChickenChase(container);                // ваш движок
      bridge.spinResultReceived.add(async (reply) => {
        for (const [index, board] of reply.boards.entries()) {
          await game.showBoard(board);                           // доска шага
          for (const event of reply.actions[index] ?? []) await game.play(event); // Chef, курица, линии…
        }
        await game.showTotal(reply.winAmount);                   // верхний winAmount — итог раунда
        bridge.notifySpinReady();                                // один раз на ответ, покупка тоже
      });
      host.ready();
      bridge.setUiVisibility({ hideDesktopBetBar: false, hideMobileBetBar: false });
      bridge.start();
      return game;
    },
    destroyGame: (game) => game.destroy(),
  }),
);
```

## Установка

`ChaseSlotBridge` и `ChaseSlotMockHost` — в `@omega/webbridge-js` **1.24.0** на протоколе **1.26.0** (оба ещё не
выпущены).

## API `ChaseSlotBridge`

`ChaseSlotBridge extends BridgeBase`; общие сигналы и методы — в [ядре JS-моста](../../reference/js-core.md).

| Сигнал | Тип | Когда |
|---|---|---|
| `spinResultReceived` | `ChaseSlotSpinResult` | пришёл `ApplySpinResult`: весь раунд, обычный или купленный |
| `gameConfigReceived` | `unknown` | пришёл `ApplyGameConfig` |
| `gameStateReceived` | `ChaseSlotGameState` | пришёл `ApplyGameState`: всегда `{ status: 'none' }` |
| `betStateReceived` | `BetStatePayload` | ставка и баланс хоста для своего магазина |
| `bonusPurchaseRefused` | `BonusPurchaseResultPayload` | хост не принял `buyRoundMode` |

| Метод | Что шлёт |
|---|---|
| `start()` | стартовая синхронизация: `RequestGameConfig`, `RequestGameState` до ответа |
| `notifySpinReady()` | `SpinReady` — раунд доигран |
| `buyRoundMode(mode)` | `BonusPurchaseRequest { bonusType: mode }` — раунд режима из своего магазина |
| `requestBetState()` | `RequestBetState` |
| `stepBet(direction)` | `StepBet` — ставка на шаг вверх или вниз |

Полная игра с анимацией на Canvas 2D — `js/examples/demo-games/src/modes/chase-slot` (`ChaseSlotController.ts` —
логика раунда, `ChaseSlotView.ts` — отрисовка, `chaseSlotRound.ts` — разбор ответа). Свои магазин и бет-степпер
демо не рисует: режимы продаёт магазин хоста, а у mock-хоста для них есть клавиши.

## Mock-хост: игра без шелла

`ChaseSlotMockHost` заменяет шелл и сервер. Он отвечает на синхронизацию, сдаёт раунды в форме бэкенда, держит
«бар» занятым до `SpinReady`, как настоящий хост, и ведёт кошелёк: ставка и покупка списываются при `play`,
выигрыш приходит на `SpinReady`. Магазин самой игры он тоже обслуживает: `BonusPurchaseRequest` покупает режим
или отвечает `ApplyBonusPurchaseResult` с отказом, `RequestBetState` / `StepBet` — `ApplyBetState`.

Раунды сдаются по правилам из доки бэкенда: доска — по рядам, Chef занимает три клетки барабана, линии платят
`коэффициент × M × базовая ставка`, где `M` — сумма множителей Chef в оплаченной части линии. Проход Chef после
платного спина идёт шагами `included`; бонусные игры — со своими стартовыми множителями и ростом по проходам,
курица убегает или попадается, яйцо из банка превращается в Golden Egg; Chef Parade и Kitchen Takeover — марш
(`march`); Mystery Order открывает бонус или ничего. Веса символов, шансы Chef и бонуса, поведение курицы —
иллюстративные: полного ответа бэкенда у нас нет. Таблицы выплат, линий и цен mock повторяет из протокола, а тест
держит их равными.

```ts
import { ChaseSlotMockHost } from '@omega/webbridge-js';

const host = new ChaseSlotMockHost({ currency: 'USD', bet: 1 });
const game = boot(host, document.getElementById('web-game-root')!);  // boot — ваша фабрика из createWebBoot
host.attach(game);
host.bindKeys();
```

| Опция | По умолчанию | Что задаёт |
|---|---|---|
| `currency` | `'USD'` | валюта в конфиге и ответах |
| `bet` | `1` | ставка; покупка стоит `bet × priceInBets` |
| `betSteps` | `[0.1 … 100]` | ставки, по которым ходит `StepBet` |
| `balance` | `100000` | кошелёк в начале |
| `random` | `Math.random` | источник случайности; подставьте сид, чтобы раунды повторялись в тестах |

| Метод / клавиша | Что делает |
|---|---|
| `attach(game)` | подключить игру, которой хост шлёт команды |
| `spin()` · Space | обычный спин (Space шлёт `RequestPlay`) |
| `spin('win')` · 1 | спин с линией |
| `spin('chef')` · 2 | проход Chef |
| `spin('bonus')` · 3 | три курицы — бонусная игра |
| `spin('lose')` · 4 | спин без выигрыша |
| `buyMode(mode)` · H / D / L / P / C / M / K | Hot Order / Dinner Frenzy / Lunch Rush / Chef Parade / Crazy Kitchen / Mystery Order / Kitchen Takeover по полной цене |
| `stepBet('up' \| 'down')` | следующая ставка из `betSteps` |
| `resync()` · G | `ApplyGameState` — всегда `{ status: 'none' }` |
| `toggleFastGame()` · F | переключает `SetFastGame`, как тумблер бет-бара |

Пока игра не прислала `SpinReady`, `spin()` и покупки ничего не делают и пишут предупреждение (сервер ответил бы
`Active round already exist`), а `RequestPlay` получает `DisabledPlayPressed`. Тип исхода для `spin()` —
`ChaseSlotMockOutcome`.

Демо-игру с mock-хостом можно запустить из корня WebBridge:

```bash
DEMO_MODE=chase-slot npm run dev -w js/examples/demo-games
```

Страница — `http://localhost:5201/?mock=1`. Подробнее о mock-хостах — в [mock-режиме](../../concepts/mock-mode.md).

## Частые ошибки

| Симптом | Причина | Как исправить |
|---|---|---|
| Бар ожил посреди бонуса | `SpinReady` после первого шага | один вызов после последнего шага и итога |
| Итог на копейку больше баланса | показан `totalAmount` шагов | верхний `winAmount` |
| Линия подсвечена не там | номер линии взят как индекс | `CHASE_SLOT_WIN_LINES[winLineNumber - 1]` |
| Chef в одной клетке | доска прочитана по барабанам | строка — по рядам: `row * 5 + reel` |

## Смотрите также

- [Обзор режима](README.md) · [Unity — рецепт](unity.md) · [dragon-pots JS](../dragon-pots/js.md) — тот же магазин
- Исходники: `js/webbridge/src/chase-slot/` · демо `js/examples/demo-games/src/modes/chase-slot/`
