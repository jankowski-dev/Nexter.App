# T-018 — `auth.service.ts` → подмодули

- **State:** done
- **Priority:** P2
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Reviewer (обязательно):** platform-security
- **Session ID:** ses_d4c4d294bffenWpzV3uJb90nZd
- **Depends on:** — (рекомендуемый порядок Phase 3: последний, после T-017)
- **SLA / deadline:** оценка 3–4 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-018-split-auth-service`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-018.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/auth/auth.service.ts` (~1037 строк) на подмодули `registration/setup`, `login/2fa`, `sessions`, `recovery/password` с сохранением публичного API, DI, security-гейтов (TOTP/replay, rate limits, cookie, step-up) и поведения.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`, `agents/roles/platform-security.md` (ревью)
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-018), §8
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/SECURITY.md`, `docs/reference/ARCHITECTURE.md` §3
- `docs/runbooks/auth-recovery.md`
- `apps/api/src/modules/auth/**`

## Scope (разрешённые пути)

- `apps/api/src/modules/auth/auth.service.ts` → новые файлы в `apps/api/src/modules/auth/` (auth-зона)
- связанные spec-файлы модуля `auth/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-018-split-auth-service.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-018.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять правила входа/TOTP/сессий/recovery/rate-limit, cookie/CSRF и контракты.
- Не менять схему БД, миграции и production; никаких секретов в коде/логах/отчётах.
- Не ослаблять security-гейты.

## Acceptance criteria

- [x] Публичные методы/DI/контракты `AuthService` сохранены; поведение не изменено.
- [x] Подмодули registration/setup, login/2fa, sessions, recovery/password выделены; циклов импортов нет.
- [x] Unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса. (DB e2e пропущены без `NEXTER_TEST_DB=1`; см. handoff)
- [x] Security review `platform-security` обязателен и подтверждает неизменность auth-гейтов/аудита; замечания закрыты. — PASS (`docs/state/handoffs/2026-12-26-T-018-security-review.md`); AST 15/15 методов + 9/9 хелперов, TOTP/replay/rate limits/сессии/cookie/CSRF/recovery/step-up/strict-аудит 1:1, замечаний нет.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-018-review.md`) + security PASS; журнал/BOARD обновлены Team Lead; Low по baseline `auth.service.ts` — follow-up T-024.

## Проверки (verification commands)

```bash
pnpm build:packages
pnpm --filter @nexter/api typecheck
pnpm --filter @nexter/api test
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

Ожидается: все команды зелёные; security review зафиксирован в handoff.

## Риски / заметки

- Самая чувствительная зона после swap: только механический перенос; security review обязателен.
- Запускать последним в рекомендуемом порядке Phase 3 (после T-017); формально файлы не пересекаются.
- При любом сомнении в безопасности — остановиться и эскалировать Lead.
- Факт: `auth.service.ts` (1037 строк) разбит на фасад (220) + подмодули `auth.shared.ts` (128), `auth.setup.ts` (135), `auth.login.ts` (427), `auth.sessions.ts` (100), `auth.recovery.ts` (361); все файлы <600 строк.
- Характеризующие тесты добавлены до переноса: `auth.service.spec.ts` (564), `auth.service.recovery.spec.ts` (513) — 16 тестов (публичная поверхность 15 методов, setup, login/троттлинг, TOTP setup/enable/verify + replay, recovery verify, sessions, step-up, password/reset/recovery-codes); зелёные до и после переноса без изменений.
- Проверки: targeted auth 28 passed (6 files); API typecheck PASS; root typecheck PASS (первый прогон — транзиентный TS7016 из-за параллельной пересборки `@nexter/contracts`, повтор зелёный); root lint PASS (0 errors, 1 pre-existing warning `scripts/team/sync-agents.mjs`); root build PASS; `team:check` PASS; `docs:check` — см. handoff. Полный `--filter @nexter/api test` и skipped DB e2e — см. handoff.
- Граф импортов: 0 циклов (20 файлов модуля `auth`); строковые/числовые литералы сверены с `HEAD` (отличий в runtime-литералах нет, кроме типовых ссылок `'meta'`).

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                           |
| ---------- | ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                               |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена; Phase 3 (последняя); волна 9                                                                                                                                                                          |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4c4d294bffenWpzV3uJb90nZd`)                                                                                                                                                |
| 2026-12-26 | in_review   | backend-engineer | разбит на подмодули; см. `docs/state/handoffs/2026-12-26-T-018.md`; ожидает `platform-security` + QA                                                                                                                           |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-018-review.md`) + security PASS (`docs/state/handoffs/2026-12-26-T-018-security-review.md`); 15/15 методов, 9/9 хелперов, 22/22 audit actions, 12/12 strict; журнал/BOARD обновлены |
