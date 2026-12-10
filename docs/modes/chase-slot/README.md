# Chase Slot (Chicken Chase)

> Слот 5 × 3 на 20 фиксированных линий. Chef — вайлд на весь барабан с растущим множителем — идёт по барабанам
> справа налево; Chicken запускает бонусную игру, в которой Chef гонится за курицей. Раунд атомарный: хост
> присылает ответ сервера целиком, игра проигрывает все шаги по порядку и один раз отвечает `SpinReady`.

|  |  |
|---|---|
| **Id режима** | протокол `ModeProtocols['chaseSlot']` · шелл `chase-slot` · конфигуратор — пока нет · бэкенд `gameMode` — в доке не назван |
| **JS-мост** | [`ChaseSlotBridge`](js.md) · mock: `ChaseSlotMockHost` |
| **Unity-мост** | [нет — рецепт](unity.md) |
| **Демо** | `js/examples/demo-games/src/modes/chase-slot` (порт 5201, `?mock=1`) |
| **С версии** | protocol `1.26.0` · js `1.24.0` (не выпущены) |
| **Исходник контракта** | [`protocol/src/chaseSlot.ts`](../../../protocol/src/chaseSlot.ts) |

Источник — дока бэкенда «Publishing: Chicken Chase — WebSocket API» (Confluence, 2026-11-16). Stage-бэка у
игры ещё нет: формы ниже — из доки, не из записанных ответов.

## Механика

Барабаны 5 × 3, **20 линий**, выплата слева направо: 3, 4 или 5 одинаковых символов подряд с первого барабана.
Линия платит `коэффициент × M × базовая ставка`, где `M = max(1, сумма множителей всех Chef в оплаченной части
линии)`. Несколько выигрышных линий складываются.

| Код | Символ | 3 / 4 / 5 в ряд (в базовых ставках) |
|---|---|---|
| `1` | сковорода | 0.15 / 0.6 / 2 |
| `2` | перо | 0.13 / 0.5 / 1.5 |
| `3` | острый соус | 0.1 / 0.4 / 1.25 |
| `4` | скалка | 0.1 / 0.4 / 1.25 |
| `5` / `6` | A / K | 0.05 / 0.2 / 0.75 |
| `7` / `8` | Q / J | 0.04 / 0.15 / 0.5 |
| `9` | 10 | 0.03 / 0.13 / 0.4 |
| `a` | **Chef** | вайлд на все 3 клетки барабана, добавляет свой множитель; не больше ×100 |
| `b` | **Chicken** (FS) | не платит и прерывает линию; запускает бонусную игру, в бонусе +1 фриспин |
| `c` | **Golden Egg** | обычный вайлд без множителя на одно раскрытие |

**Chef.** В обычной игре входит на пятый барабан с ×2 и каждый шаг сдвигается на барабан влево, наращивая
множитель. Его проход после платного спина доигрывается тем же раундом — шаги с `included: true`.

**Бонусные игры** (`BONUS_START`): Lunch Rush — 10 фриспинов, Chef с ×2, рост +1, +3, +5, +10 по проходам;
Crazy Kitchen — 10, ×5, +5, +10; Chicken Hunt — 12, ×10, +10, курица на поле с начала. Chef гонится за курицей
(`CHICKEN`): поймал — бесплатный респин (`respin`), курица сбежала — яйцо в банк; на следующий респин банк
превращает столько обычных клеток в Golden Egg (`GOLDEN_EGGS`).

**Марш Chef** (Chef Parade, Kitchen Takeover): серия шагов Chef (`march: true`) без бонусной игры и фриспинов.

**Mystery Order:** первое поле ничего не платит; `MYSTERY_REVEAL` говорит, будет ли бонусная игра — Crazy Kitchen,
Chicken Hunt — или `empty`.

Выигрыш раунда ограничен **50 000 базовых ставок**: на лимите сервер обрывает раунд и может урезать последнюю
линию.

## Режимы раунда и цены

Режим — поле `value.bonusBuy` запроса `play`; без поля — обычная игра. `amount` — полная цена:
ставка × `priceInBets` (`CHASE_SLOT_ROUND_MODES`). Каждый раунд режима оплачивается заново, отдельной активации
нет. Те же цены отдаёт `get-game-config` в `bonusBuyMultiplier`.

| `bonusBuy` | Режим | Цена | Что это |
|---|---|---|---|
| — | Base | 1 | обычный раунд |
| `hot_order` | Hot Order | 2 | больше Chicken, может выпасть любая бонусная игра |
| `dinner_frenzy` | Dinner Frenzy | 10 | ещё больше Chicken, сильнее бонусные игры |
| `lunch_rush` | Lunch Rush | 100 | покупка Lunch Rush |
| `chef_parade` | Chef Parade | 150 | гарантированный марш Chef, до 3 Chef |
| `crazy_kitchen` | Crazy Kitchen | 200 | покупка Crazy Kitchen |
| `mystery_order` | Mystery Order | 300 | Crazy Kitchen, Chicken Hunt или ничего |
| `kitchen_takeover` | Kitchen Takeover | 1000 | сразу 1–3 Chef по ×10 или ×25 |

## Раунд по шагам

```mermaid
sequenceDiagram
    autonumber
    participant S as Сервер
    participant H as Хост (React-шелл)
    participant G as Игра
    Note over H: игрок жмёт Play или покупает режим
    H->>S: play {amount, currency, value: {} | {bonusBuy}}
    S-->>H: GameState: boards[] + actions[][] всего раунда
    Note over H: выигрыш паркуется, бар залочен
    H->>G: ApplySpinResult (ответ сервера как есть, JSON)
    G->>G: шаг за шагом: boards[i] + actions[i]
    G-->>H: SpinReady (ровно один)
    Note over H: выигрыш показан, бар ожил
```

1. Ставку, баланс, лимиты и цену режима решает хост: лимиты ставки — по ставке, баланс — по цене.
2. Сервер отвечает на `play` **всем раундом сразу**: `rounds` шагов, по доске и списку событий на шаг.
3. Хост пересылает ответ **без изменений** командой `ApplySpinResult` и держит выигрыш у себя.
4. Игра проигрывает `boards[i]` с `actions[i]` по порядку, затем итог — верхний `winAmount`.
5. После итога — **одно** `SpinReady`, в том числе для купленного режима.

## Команды и события

Канал — тот же, что у dragon-pots: `ApplySpinResult` / `SpinReady`, плюс свой магазин игры.

| Команда хоста | Payload | Что делает игра |
|---|---|---|
| `ApplySpinResult` | JSON-строка [`ChaseSlotSpinResult`](#chaseslotspinresult) | проигрывает раунд целиком и шлёт `SpinReady` |
| `ApplyGameConfig` | JSON-строка конфига платформы (с `bonusBuyMultiplier`) | берёт валюту, лимиты и цены, если показывает их сама |
| `ApplyGameState` | всегда `{"status":"none"}` | ничего: восстанавливать нечего |
| `ApplyBetState` | `BetStatePayload` | показывает ставку и баланс в своём магазине |
| `ApplyBonusPurchaseResult` | `{ modeId, isPurchased: false, error? }` | раунда не будет, деньги не списаны |

| Событие игры | Когда | Что делает хост |
|---|---|---|
| `SpinReady` | один раз после последнего шага и итога | показывает выигрыш, снимает лок бара, следующий автоспин |
| `RequestGameConfig`, `RequestGameState` | на старте сцены | отвечает `ApplyGameConfig` / `ApplyGameState` |
| `BonusPurchaseRequest` | игрок купил режим в магазине игры; `bonusType` — значение `bonusBuy` | играет раунд режима, как из своего магазина |
| `RequestBetState`, `StepBet` | магазин игры открылся / игрок нажал −/+ | отвечает `ApplyBetState` |

Своего магазина у игры может и не быть: тогда режимы продаёт магазин хоста. Как устроен свой магазин —
[dragon-pots](../dragon-pots/README.md#свой-магазин-бонусов-игры), здесь всё так же.

## Данные

### `ChaseSlotSpinResult`

```ts
interface ChaseSlotSpinResult {
  status: 'win' | 'lose';
  bet: { amount: string; currency: string; decimalPlaces: number };
  betAmount: string;          // что списано: полная цена режима
  coeff: number | string;     // выигрыш / betAmount
  currency: string;
  isFinished: boolean;        // всегда true
  isWin: boolean;
  winAmount: string;          // ВЫИГРЫШ РАУНДА, округлён вниз — единственный для показа
  mode: 'base' | ChaseSlotBonusBuy;
  bonusBuy?: ChaseSlotBonusBuy; // только если режим передан в запросе
  bonusBuyFactor: number;     // цена режима в базовых ставках, у base — 1
  rounds: number;             // число шагов = длина boards и actions
  boards: string[];           // 15 символов на шаг, по рядам: ячейка row * 5 + reel
  actions: ChaseSlotAction[][]; // события шага в фиксированном порядке
}
```

События шага (поле `action`), в порядке внутри шага: `BONUS_START { bonus, spins }` · `SPIN { respin, march,
included }` (в каждом шаге) · `MYSTERY_REVEAL { bonus }` · `CHEF { chefs: { id, column, multiplier }[] }` (пустой
массив — Chef ушли с поля) · `CHICKEN { index, caught, escaped }` · `FREE_SPINS { indices, count, remaining }` ·
`GOLDEN_EGGS { wilds, bank }` · `WIN_LINES { winLines: { winLineNumber, symbol, count, cells, multiplier, amount
}[], totalAmount }`. Неизвестное событие пропускать.

Суммы внутри событий — деньги с 12 знаками, против базовой ставки `betAmount / bonusBuyFactor`. Показывать как
итог только верхний `winAmount`. Линии по номеру — `CHASE_SLOT_WIN_LINES[winLineNumber - 1]` (клетки 5 барабанов).

## Открытые вопросы к бэкенду

- `gameMode` игры в доке не назван.
- `amount` в таблице доки — `string`, в примерах — число.
- Примеры длинных раундов в доке обрезаны («первые N шагов из M»): полного ответа нет.

## Смотрите также

- [JS-мост](js.md) · [Unity — рецепт](unity.md) · [dragon-pots](../dragon-pots/README.md) — тот же канал
