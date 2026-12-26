# T-006 — Разбить `apps/web/src/lib/api.ts` на доменные модули

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** frontend-engineer
- **Session ID:** ses_d4ce649dfffeHv1KPd51wa5wJQ
- **Depends on:** T-005
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-28 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-006-split-web-api`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-006.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/web/src/lib/api.ts` (~1404 строки) на `lib/api/core.ts` (base fetch, CSRF, ошибки, Zod-parse, общие типы) + `lib/api/<domain>.ts` (`auth`, `accounting`, `watchlist`, `swap`, `finance`, `tasks`, `notes`, `files`, `vault`, `bots`, `sandbox`, `settings`, `notifications`, `audit`, …) + `lib/api/index.ts` с прежними публичными экспортами. Поведение, валидация и ошибки не меняются.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/frontend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-006)
- `apps/web/AGENTS.md`, `docs/agent/PITFALLS.md`
- `apps/web/src/lib/api.ts`, `docs/reference/API.md`, `packages/contracts/src/index.ts`
- `docs/state/handoffs/2026-12-26-T-005.md` (новые общие `lib/sandbox-presets-api.ts`, `lib/strategy-params.ts` — не ломать)

## Scope (разрешённые пути)

- `apps/web/src/lib/api.ts` (удалить или оставить тонким re-export)
- `apps/web/src/lib/api/**` (новые `core.ts`, доменные модули, `index.ts`)
- связанные тесты в `apps/web/src/**`
- `docs/state/tasks/T-006-split-web-api.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-006.md`
- **Docs impact:** при изменении структуры — `docs/reference/ARCHITECTURE.md` / `docs/state/CURRENT.md` по факту, `docs/journal/2026-12.md`.

## Non-goals

- Не менять API-контракты, URL, методы, формат запросов/ответов, валидацию Zod и тексты ошибок.
- Не вводить `any` в API-слое фронта.
- Не трогать backend, contracts, db и production.

## Acceptance criteria

- [x] `lib/api.ts` удалён или стал тонким re-export; все существующие импорты работают без изменений; публичные сигнатуры совпадают. (`lib/api.ts` удалён; `@/lib/api` резолвится в `lib/api/index.ts`; все 71 импорт `@/lib/api` и относительные `./api` не менялись; 154 экспортируемые async-функции побайтово совпадают с HEAD, 3 внутренних хелпера и `ApiError`/`NotionImportRawPayload` идентичны, 35 публичных типов и 156 value-экспортов совпадают.)
- [x] Домены вынесены; `core.ts` не импортирует доменные файлы; циклов импортов нет. (`core.ts` + 18 доменных модулей `accounting`, `audit`, `auth`, `bots`, `dashboard`, `files`, `finance`, `habits`, `imports`, `market`, `notes`, `notifications`, `pending-orders`, `settings`, `swap`, `tasks`, `vault`, `watchlist` + `index.ts`; `core.ts` импортирует только `@nexter/contracts` и `../auth-events`, домены — только `./core`; регрессионный тест `lib/api/boundaries.test.ts` (3 теста). Sandbox-эндпоинтов в `api.ts` не было — `fetchSandboxPresets` живёт в `lib/sandbox-presets-api.ts` (T-005).)
- [x] Нет `any` в изменённых файлах; CSRF/ошибки/Zod-parse не изменены. (`grep` по `any`/`@ts-ignore`/`@ts-expect-error` пуст; `apiFetch`/`apiPost`/`apiPut`/`apiPatch`/`apiDelete`, `readCookie`, `queryString`, `readBlobAsDataUrl` и все доменные функции перенесены byte-identical; порядок/тексты ошибок, URL, методы и Zod-схемы не менялись.)
- [x] `pnpm --filter @nexter/web typecheck`, `pnpm --filter @nexter/web test`, `pnpm --filter @nexter/web build`, `pnpm lint` зелёные. (typecheck PASS 0 ошибок; test PASS 82 файла / 372 теста; build PASS `tsc --noEmit && vite build`; eslint/prettier по 21 изменённому/новому файлу PASS. Root `pnpm lint` — см. раздел «Проверки» handoff: единственные 4 ошибки в чужих untracked `scripts/__tmp_analyze_t019*.mjs`, вне scope T-006.)
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-006-review.md`); журнал/BOARD обновлены Team Lead; Low по `boundaries.test.ts` (только `./`-фильтр) — не блокер, покроется правилами T-019.

## Проверки (verification commands)

```bash
pnpm --filter @nexter/web typecheck
pnpm --filter @nexter/web test
pnpm --filter @nexter/web build
pnpm lint
```

Ожидается: все команды зелёные; `git diff` не меняет сигнатуры/пути запросов.

## Риски / заметки

- Циклы импортов — решать через `core.ts` и type-only импорты.
- Не менять порядок/тексты ошибок и обработку 401/CSRF — это поведение.
- Не параллелить с T-005/T-007/T-008: frontend lane — один writer на область.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                              |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                  |
| 2026-12-26 | ready       | team-lead         | декомпозиция утверждена; T-005 (`done`, QA PASS) сняла зависимость; волна 3                                                                       |
| 2026-12-26 | in_progress | team-lead         | исполнитель frontend-engineer запущен (session `ses_d4ce649dfffeHv1KPd51wa5wJQ`)                                                                  |
| 2026-12-26 | in_review   | frontend-engineer | `lib/api.ts` → `lib/api/{core,index,<18 доменов>}.ts`; проверки зелёные; handoff `docs/state/handoffs/2026-12-26-T-006.md`                        |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-006-review.md`); 157/157 функций byte-identical, 156 value / 35 type экспортов; журнал/BOARD обновлены |
