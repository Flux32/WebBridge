# Chase Slot — Unity

> Как подключить Chicken Chase к игре на Unity (WebGL). Контракт режима — в [обзоре](README.md).

## Статус

**Unity-моста у chase-slot пока нет.** Режим ведёт веб-игра на `ChaseSlotBridge` ([JS](js.md)). Раунд
атомарный, канал — как у dragon-pots, поэтому образец — `MineSlotWebBridge` (спин) плюс методы своего магазина
dragon-pots.

## Провод

| React → Unity | Метод `SendMessage` | Параметр |
|---|---|---|
| `ApplySpinResult` | `ApplySpinResult` | `string` — ответ на `play`, JSON как есть |
| `ApplyGameState` | `ApplyGameState` | `string` — всегда `{"status":"none"}` |
| `ApplyGameConfig` | `ApplyGameConfig` | `string` — ответ `get-game-config` как есть |
| `ApplyBetState` | `ApplyBetState` | `string` — JSON `BetStatePayload` |
| `ApplyBonusPurchaseResult` | `ApplyBonusPurchaseResult` | `string` — JSON отказа |

| Unity → React | Когда |
|---|---|
| `SpinReady` | один раз на ответ, после последнего шага и итога |
| `RequestGameConfig`, `RequestGameState` | на старте сцены |
| `BonusPurchaseRequest`, `RequestBetState`, `StepBet` | только если у игры свой магазин режимов |

## Как собрать мост

1. `Runtime/ChaseSlotWebBridge.cs` — `WebBridgeBase<ChaseSlotWebBridge>` в `Modules.ChaseSlot`:
   `ApplySpinResult` → событие `SpinResultReceived`; `NotifySpinReady()` → `WebBridgeUtils.Send("SpinReady")`.
2. `Runtime/WebChaseSlotPayloads.cs` по [данным режима](README.md#данные): `boards` — `string[]` по 15 символов
   (по рядам, `row * 5 + reel`), символ — ключ (`1`…`9`, `a`…`c`), не число; `actions` —
   `List<List<Action>>`, где `Action` несёт поля всех известных событий, шаг распознаётся по `action`, неизвестный
   пропускается. Деньги — `string`, верхний `coeff` читать и числом, и строкой.
3. Mock, префаб и пункт меню — по [новому режиму](../../guides/adding-a-mode.md#3-unity-мост--unityassetswebbridge).

## Смотрите также

- [Обзор режима](README.md) · [JS-версия](js.md)
- Образцы в пакете: `unity/Assets/WebBridge/Runtime/MineSlotWebBridge.cs`
