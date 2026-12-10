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

`ChaseSlotBridge` — в `@omega/webbridge-js` **1.24.0** на протоколе **1.26.0** (оба ещё не выпущены). Mock-хоста и
демо у режима пока нет.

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

## Частые ошибки

| Симптом | Причина | Как исправить |
|---|---|---|
| Бар ожил посреди бонуса | `SpinReady` после первого шага | один вызов после последнего шага и итога |
| Итог на копейку больше баланса | показан `totalAmount` шагов | верхний `winAmount` |
| Линия подсвечена не там | номер линии взят как индекс | `CHASE_SLOT_WIN_LINES[winLineNumber - 1]` |
| Chef в одной клетке | доска прочитана по барабанам | строка — по рядам: `row * 5 + reel` |

## Смотрите также

- [Обзор режима](README.md) · [Unity — рецепт](unity.md) · [dragon-pots JS](../dragon-pots/js.md) — тот же магазин
