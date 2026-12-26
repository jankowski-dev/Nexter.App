# T-009 — Доменные подпапки в `packages/contracts/src`

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4d15de82fferQdntiEUQIuanq
- **Depends on:** —
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-009-contracts-domains`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-009.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разложить 36 плоских файлов `packages/contracts/src/` по доменным подпапкам (`src/<domain>/*.ts`) + `src/index.ts` с прежними экспортами. Публичный API пакета и семантика Zod-схем не меняются.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-009)
- `packages/contracts/README.md`, `packages/contracts/src/**`, `docs/reference/API.md`
- Точки импорта: `apps/api/src/**`, `apps/web/src/**` (только чтение/проверка)

## Scope (разрешённые пути)

- `packages/contracts/src/**` — новые доменные подпапки и обновлённый `src/index.ts` (re-exports)
- тесты внутри `packages/contracts/**` (при необходимости поправить пути)
- `docs/state/tasks/T-009-contracts-domains.md` (свой прогресс), `docs/state/handoffs/2026-12-26-T-009.md`
- **Docs impact:** при изменении структуры — `packages/contracts/README.md`, `docs/reference/ARCHITECTURE.md` / `docs/reference/API.md` (по факту), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять семантику Zod-схем, имена/поля/валидацию и публичные экспорты `@nexter/contracts`.
- Не менять API-контракты, поведение, схему БД и production.
- Не переписывать `apps/api` / `apps/web` импорты, кроме случаев, если публичный barrel сохранить невозможно (остановиться и эскалировать Lead).

## Acceptance criteria

- [x] Все файлы разложены по доменным подпапкам; `src/index.ts` реэкспортирует прежние публичные имена (включая типы).
- [x] Все прежние импорты `@nexter/contracts` работают без изменений в apps/packages.
- [x] `git diff` не меняет семантику полей/валидацию; тесты контрактов зелёные.
- [x] `pnpm build:packages`, `pnpm --filter @nexter/contracts test`, `pnpm typecheck` зелёные.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. (QA PASS: `docs/state/handoffs/2026-12-26-T-009-review.md`; журнал/BOARD обновлены Team Lead; Low-наблюдения: шимы/README — follow-up T-022, заметка об устаревшем пути TRADING_BOTS уже неактуальна)

> Примечание к последнему AC: handoff и карточка обновлены исполнителем; запись в `docs/journal/2026-12.md` и строку `docs/state/BOARD.md` добавляет Lead — прямой запрет на их правку в промпте исполнителя (параллельные T-005/T-010 и незакоммиченные baseline-доки T-001/T-002).

## Проверки (verification commands)

```bash
pnpm build:packages
pnpm --filter @nexter/contracts test
pnpm typecheck
pnpm test
```

Ожидается: сборка пакетов, тесты контрактов и общий typecheck/test зелёные.

## Риски / заметки

- Циклы/неоднозначные имена — сохранять единый публичный barrel `src/index.ts`; использовать type-only импорты.
- `pnpm build:packages` обязателен перед typecheck API/web после правок контрактов.
- Не менять семантику полей — только перемещение и реэкспорт.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                |
| ---------- | ----------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                    |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена владельцем; волна 2                                                                                                                                                         |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4d15de82fferQdntiEUQIuanq`)                                                                                                                     |
| 2026-12-26 | in_review   | backend-engineer | разложено 35 файлов по доменным подпапкам + barrel `src/index.ts`; проверки — см. handoff `docs/state/handoffs/2026-12-26-T-009.md`                                                                 |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-009-review.md`); 35/35 файлов идентичны по телу, 421 runtime / 793 total экспортов без missing; Low-наблюдения — follow-up T-022; журнал/BOARD обновлены |
