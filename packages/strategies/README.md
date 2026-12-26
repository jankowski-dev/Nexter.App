# @nexter/strategies

Реестр **14 торговых стратегий** для бумажных роботов и исторических прогонов Песочницы.

- Код стратегий: `src/strategies/*.ts` (`momentum_breakout`, `mean_reversion`, `grid_range`, `dca_dip`, `adaptive_regime`, `trailing_stop` и др.).
- `src/define-strategy.ts`, `src/registry.ts`, `src/types.ts` — контракт стратегии; параметры валидируются Zod; `src/indicators.ts` — индикаторы.
- Новая стратегия: `npx pnpm@10.20.0 strategy:new` (+ ADR/тесты); проверка — `npx pnpm@10.20.0 strategy:check`.
- Стратегии — **read-only код-реестр**: боты хранят `strategyKey`/`strategyParams`; пользовательские скрипты не исполняются; live-исполнение отсутствует (paper-only).
- Справочник в UI — `Настройки → Стратегии`; документация — `docs/reference/TRADING_BOTS.md`, `docs/runbooks/sandbox.md`.
- Импорт из `apps/*`, AI-модулей и trading-bots недопустим.
