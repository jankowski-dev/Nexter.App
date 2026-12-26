# @nexter/sandbox-core

Независимый **paper-движок** исторических прогонов Песочницы (без реальных денег, кошельков, ключей и подписи).

- Изоляция обязательна: **никаких импортов** из `apps/*`, `@nexter/ai-trading`, `trading-bots` или старого AI-кода.
- Исходники: `src/{decision,paper,data,events,fixtures,util,diagnostics}` + `clock.ts`, `timeframes.ts`, `types.ts`; движок исполняет одну provider-стратегию на прогон.
- Детерминизм: прогон замораживает стратегию/конфиг/seed и gzip-снимок свечей; отчёт (PDF/JSON) и хеши должны воспроизводиться; `chart`/`decisions` — read-only проекции, не мутируют replay/report.
- Live-режим и Stage 3 удалены (ADR 0098) — не воссоздавать. Правила — в `AGENTS.md` (Sandbox rules) и `docs/runbooks/sandbox.md`.
- Тесты: `src/**/*.test.ts` (Vitest).
