# T-037 — Signal Lab: отдельный пакет дизайна с копией Signal

- **State:** done
- **Priority:** P1
- **Type:** feature (design platform) / docs
- **Requester:** Owner
- **Owner (роль / agent id):** team-lead (inline)
- **Session ID:** главная сессия
- **Depends on:** T-035 (ADR 0117), T-036 (пауза/архив Cobalt)
- **SLA / deadline:** 2026-12-29
- **Branch / worktree:** `main` (docs + новый пакет дизайна; без изменений Signal)
- **Created / Updated:** 2026-12-29

## Цель

Создать отдельный пакет дизайна `apps/web/src/designs/signal-lab/` — редактируемую копию текущего Signal,
чтобы владелец мог постепенно менять дизайн в копии, а Signal оставался нетронутым default/fallback.
В `Настройки → Интерфейс → Дизайн` появляется второй выбор «Signal Lab».

## Контекст-пак

- `AGENTS.md`, `agents/PROTOCOL.md`, `agents/roles/team-lead.md`
- Spec: `docs/work/specs/2026-12-29-signal-lab-editable-copy-design.md`
- ADR: `docs/adr/0117-pluggable-design-packs.md`; `docs/runbooks/design-new.md`
- `apps/web/AGENTS.md` §«Дизайн-платформа»; `apps/web/src/designs/{contract.ts,registry.ts,provider.tsx,bootstrap.ts}`
- `apps/web/src/designs/signal/*`; Signal CSS: `signal-shared.css`, `signal.css`, `signal-mock.css`, `signal-mock-overrides.css`, `signal-preferences.css`, feature scoped CSS.

## Scope (разрешённые пути)

- `apps/web/src/designs/signal-lab/**` (новый пакет)
- `apps/web/src/designs/registry.test.ts`, `apps/e2e/tests/design-platform.spec.ts` (ожидания по числу дизайнов)
- docs: spec, task card, BOARD, journal, handoff; `apps/web/AGENTS.md`/`docs/runbooks/design-new.md` при необходимости.
- **Не трогать** `apps/web/src/designs/signal/**`, Signal CSS, API/БД/контракты, production.

## Acceptance criteria

- [x] AC1: пакет `signal-lab` с manifest/index/Shell/AuthLayout/styles.css; старт визуально 1:1 с Signal.
- [x] AC2: `design:check` PASS; `signal-lab` обнаруживается реестром.
- [x] AC3: `DesignPicker` показывает Signal + Signal Lab; Signal остаётся default и fallback.
- [x] AC4: Signal и общие файлы не изменены; откат — переключение на Signal / удаление папки пакета.
- [x] AC5: проверки web (typecheck, test, lint, build) — см. handoff.

## Проверки

```bash
node scripts/design/check.mjs
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 --filter @nexter/web build
node scripts/docs/index.mjs && node scripts/docs/check.mjs && node scripts/team/sync-agents.mjs --check
```

## История статусов

| Дата       | Статус      | Кто       | Комментарий / ссылка                                                                                                                           |
| ---------- | ----------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-29 | in_progress | team-lead | создана: пакет-копия `signal-lab`                                                                                                              |
| 2026-12-29 | in_review   | team-lead | пакет готов; typecheck/test(89/430)/lint/build/format/docs PASS; handoff `docs/state/handoffs/2026-12-29-T-037.md`; ждём проверку владельцем   |
| 2026-12-29 | done        | team-lead | production deploy `5e73e79a-0fb1-44a6-a46e-5ae6701bdd75` (`1eeeb09`) SUCCESS после одобрения владельца; pre-deploy backup verified; smoke PASS |
