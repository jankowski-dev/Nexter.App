# T-008 — (опционально) Разбить `testing-page.tsx` и/или `import-page.tsx`

- **State:** done
- **Priority:** P3
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** frontend-engineer
- **Session ID:** ses_d4ca40d41ffePvdcaYvw8emROi
- **Depends on:** T-007 (фактические предусловия — T-004 и T-006)
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-008-split-legacy-pages`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-008.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

При подтверждённой необходимости разбить `apps/web/src/features/testing/testing-page.tsx` (~1277 строк) и/или `apps/web/src/features/import/import-page.tsx` (~808 строк) по секциям/подкомпонентам без изменения поведения, разметки и UI. Если после T-004/T-006 страницы не используются или стали небольшими — задача отменяется (`cancelled`) с обоснованием в карточке.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/frontend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-008)
- `apps/web/AGENTS.md`, `docs/agent/PITFALLS.md`
- `apps/web/src/features/testing/**`, `apps/web/src/features/import/**`
- Playwright `apps/e2e/tests/phase5.spec.ts`, `apps/e2e/tests/imports.spec.ts`

## Scope (разрешённые пути)

- `apps/web/src/features/testing/testing-page.tsx` и новые подкомпоненты в `apps/web/src/features/testing/**`
- `apps/web/src/features/import/import-page.tsx` и новые подкомпоненты в `apps/web/src/features/import/**`
- связанные тесты в этих каталогах
- `docs/state/tasks/T-008-split-legacy-pages.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-008.md`
- **Docs impact:** при изменении структуры — `docs/state/CURRENT.md` / `docs/reference/ARCHITECTURE.md` по факту, `docs/journal/2026-12.md`.

## Non-goals

- Не менять поведение, разметку, классы, тексты, данные, API-вызовы и маршруты.
- Не удалять страницы/фичи без отдельного решения (инвентаризация — T-004).
- Не трогать backend, contracts, db и production.

## Acceptance criteria

- [x] Решение о выполнении или отмене зафиксировано в карточке: если файлы уже <~600 строк или не используются — `cancelled` с причиной; иначе выполняется разбиение. (T-004/T-006 подтвердили: оба файла используются (`components/robots-tab.tsx` → `TestingPage`, `app/router.tsx` → `ImportPage`) и остаются крупными — 1277/808 строк; выполнено разбиение обоих.)
- [x] При выполнении: разметка/классы/тексты/данные/API-вызовы 1:1; состояния и поведение сохранены. (`testing-page.tsx` 1277 → 592 + 6 модулей `testing-page/*` 50–433; `import-page.tsx` 808 → 219 + 10 модулей `import-page/*` 11–173; логика/хуки/запросы/мутации/обработчики остались в контейнерах дословно; временный SSR before/after: 5/5 HTML побайтово равен; новые markup-тесты 8 тестов; `app/router.tsx`/`components/robots-tab.tsx`/`eslint.config.mjs` не менялись; T-005 baseline-ребро `testing-page.tsx → ../settings/use-settings` сохранено.)
- [x] `pnpm --filter @nexter/web typecheck`, `pnpm --filter @nexter/web test`, `pnpm --filter @nexter/web build` зелёные; Playwright `phase5` / `imports` при доступном окружении (иначе NOT RUN с причиной). (PASS: typecheck 0 ошибок; test 85 файлов / 382 теста, 123.50s; build `2145 modules transformed`, 1m 7s; targeted eslint/prettier 0 замечаний; root `pnpm lint` 0 ошибок + 1 pre-existing warning, boundaries selftest PASS 17/17, baseline 51/11/1/52. Playwright NOT RUN: `NEXTER_TEST_DB`/`DATABASE_URL`/`SETUP_TOKEN`/`AUTH_ENCRYPTION_KEY` не заданы, тестовая БД/API не поднимались; визуальных изменений нет — SSR-разметка до/после побайтово равна.)
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-008-review.md`); журнал/BOARD обновлены Team Lead; Low по baseline testing/import — follow-up T-024; PS-ревью не требовалось (frontend-перенос без security-дельты).

## Проверки (verification commands)

```bash
pnpm --filter @nexter/web typecheck
pnpm --filter @nexter/web test
pnpm --filter @nexter/web build
pnpm --filter @nexter/e2e test:e2e -- tests/phase5.spec.ts tests/imports.spec.ts   # если окружение доступно
```

Ожидается: веб-проверки зелёные; Playwright PASS или зафиксирован NOT RUN с причиной.

## Риски / заметки

- Задача опциональная: не тратить ресурс, если файлы перестали быть крупными/используемыми.
- Не параллелить с T-005/T-006/T-007: frontend lane — один writer на область.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                                                                                                                          |
| ---------- | ----------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                                                                                              |
| 2026-12-26 | ready       | team-lead         | T-007 (`done`, QA PASS) сняла зависимость; файлы остаются крупными и используются (T-004) → задача выполняется; волна 6                                                                                                                                                                       |
| 2026-12-26 | in_progress | team-lead         | исполнитель frontend-engineer запущен (session `ses_d4ca40d41ffePvdcaYvw8emROi`)                                                                                                                                                                                                              |
| 2026-12-26 | in_review   | frontend-engineer | разбиты оба файла: `testing-page.tsx` 1277 → 592 + 6 модулей `testing-page/*`; `import-page.tsx` 808 → 219 + 10 модулей `import-page/*`; markup 1:1 (SSR before/after равен), web 85/382 PASS, build PASS, root lint + selftest 17/17 PASS; handoff `docs/state/handoffs/2026-12-26-T-008.md` |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-008-review.md`); DOM 108/108 и 72/72, логика 1:1, web 85/382 PASS, root lint + selftest 18/18; журнал/BOARD обновлены                                                                                                                              |
