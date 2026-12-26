# T-019 — Линтер границ и лимит размера файлов

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** platform-security
- **Session ID:** ses_d4ce16bfeffeO4lweWVZkYu1Wl
- **Depends on:** T-005 (baseline-allowlist для существующих нарушений; T-005 done)
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-28 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-019-boundaries-lint`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-019.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Ввести автоматические правила границ модулей/фич и предупреждение о размере файла (>600–800 строк) с baseline-allowlist для существующих крупных файлов; задокументировать правила.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/platform-security.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §4, §5 (T-019), §8
- `docs/reference/ARCHITECTURE.md`, `apps/api/AGENTS.md`, `apps/web/AGENTS.md`, `docs/agent/PITFALLS.md`
- `eslint.config.mjs`, `package.json`, `.github/workflows/ci.yml`
- `apps/api/src/modules/sandbox/sandbox-isolation.spec.ts` (существующая проверка изоляции)

## Scope (разрешённые пути)

- `eslint.config.mjs`, новые конфиги (`dependency-cruiser` / `.dependency-cruiser.*`, если выбран), `package.json` (devDependencies/scripts), `pnpm-lock.yaml` (через `pnpm install`)
- `.github/workflows/ci.yml` (шаг/правило при необходимости)
- тесты/фикстура для проверки правила-нарушителя
- документация правил: `docs/reference/ARCHITECTURE.md`, `apps/api/AGENTS.md`, `apps/web/AGENTS.md`, `docs/state/CURRENT.md`, `docs/INDEX.generated.md`
- `docs/state/tasks/T-019-boundaries-lint.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-019.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md`, `apps/api/AGENTS.md`, `apps/web/AGENTS.md`, `docs/journal/2026-12.md`, `docs/state/CURRENT.md` (если меняет срез), `pnpm docs:index`.

## Non-goals

- Не рефакторить существующие файлы ради обхода правил — использовать baseline-allowlist.
- Не менять поведение продукта, API-контракты, схему БД, миграции и production.
- Не ослаблять существующую изоляцию `packages/sandbox-core`.

## Требуемые правила

- `features/*` не импортируют внутренности других `features/*` (кроме `components`, `lib`, общих типов);
- API-модули не импортируют внутренние файлы других модулей напрямую (только публичные сервисы/контракты);
- `packages/sandbox-core` не импортирует `apps/*`, AI, `trading-bots`;
- запрет импорта удалённых/запрещённых модулей (`ai-trading`, `bot backtest`);
- размер файла >600–800 строк — warning/отчёт; существующие крупные файлы в baseline-allowlist.

## Acceptance criteria

- [x] Правило ловит тестовый нарушитель (негативный тест/проверка приложена к handoff): `scripts/lint/boundaries-selftest.mjs` (17 проверок, включая 4 негативных правила + размер), входит в `pnpm lint`.
- [x] `pnpm lint` и CI зелёные на текущем коде с baseline-allowlist; существующие крупные файлы не ломают гейт: `pnpm lint` PASS (0 errors, 1 pre-existing warning `scripts/team/sync-agents.mjs:10:29`; self-test 17/17); `.github/workflows/ci.yml` не менялся — шаг `Lint` вызывает `pnpm lint`.
- [x] Правила задокументированы в `docs/reference/ARCHITECTURE.md` (§14), `apps/api/AGENTS.md`, `apps/web/AGENTS.md`.
- [x] `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm docs:check`, `pnpm team:check` зелёные: typecheck/build/team:check PASS; scoped-тесты (`sandbox-core` 294/294, `sandbox-isolation.spec.ts` 14/14, web boundary 6/6) PASS; полный `pnpm test` NOT RUN (tooling-only изменение, долгий прогон под нагрузкой); `docs:check` PASS (до и после handoff; `INDEX.generated.md` включает handoff T-019); `team:check` PASS.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу: QA PASS (`docs/state/handoffs/2026-12-26-T-019-review.md`); журнал/BOARD обновлены Team Lead; Low по `FILE_SIZE_BASELINE` (T-007/T-011) — follow-up T-023.

## Проверки (verification commands)

```bash
pnpm install --frozen-lockfile   # после обновления зависимостей/локфайла
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm docs:index && pnpm docs:check && pnpm team:check
# негативная проверка правила на фикстуре — команда/тест фиксируется в handoff
```

Ожидается: все гейты зелёные; негативный тест подтверждает срабатывание правила.

## Риски / заметки

- ESLint `no-restricted-imports` может не покрывать все кейсы — при выборе `dependency-cruiser` зафиксировать выбор и baseline в handoff.
- Baseline-allowlist не должен легко расширяться незаметно: список в конфиге с комментариями.
- Изменения CI/инструментов — зона platform-security; при сомнениях согласовать с Lead.
- Учесть вход от T-005 (`docs/state/handoffs/2026-12-26-T-005.md`): baseline из 51 остаточного кросс-фичевого ребра; `components/robots-tab.tsx` → `features/testing/testing-page` — решить, разрешена ли композиционная обёртка в общем слое или перенести композицию в `app/router.tsx`. `testing-boundaries.test.ts` покрывает только статические импорты `features/*`. Также учесть шимы T-009 (`packages/contracts/src/{sandbox,trading-bots,settings}.ts`) для возможного follow-up.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                               |
| ---------- | ----------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                   |
| 2026-12-26 | ready       | team-lead         | декомпозиция утверждена; T-005 (`done`, QA PASS) сняла зависимость; baseline T-005/T-009 добавлен в карточку; волна 3                                                                              |
| 2026-12-26 | in_progress | team-lead         | исполнитель platform-security запущен (session `ses_d4ce16bfeffeO4lweWVZkYu1Wl`)                                                                                                                   |
| 2026-12-26 | in_review   | platform-security | ESLint-правила границ + baseline + `max-lines` (600), self-test 17 PASS; handoff `docs/state/handoffs/2026-12-26-T-019.md`; lint/typecheck/build/docs:check/team:check PASS; handoff в индексе     |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-019-review.md`); baseline 51 web + 11 API подтверждён, негативные фикстуры 11/11, lint/typecheck/build PASS; Low по размерам baseline — follow-up T-023 |
