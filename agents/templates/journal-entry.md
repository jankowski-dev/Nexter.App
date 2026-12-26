# Запись в журнал — YYYY-MM-DD — T-### <название>

- **Тип:** feature | fix | docs | infra | security | decision | incident
- **Статус:** deployed | merged | done | rolled-back
- **Автор (роль):** <role>; **Lead:** team-lead

## Что

- 1–3 пункта: что изменилось в продукте/системе.

## Зачем

- Причина/решение (ссылка на spec/ADR/Owner request).

## Evidence

- Commit / branch: ...
- Rollout / deploy: ...
- Миграции: ... (или «no migration»)
- Проверки: ... (тесты, lint, typecheck, build, e2e)
- Backup: ... (если были данные/схема)

## Rollback

- Как откатить (образ/коммит/флаг), какие residual-объекты остаются.

## Ссылки

- Task: `docs/state/tasks/T-###-*.md`
- Handoff: `docs/state/handoffs/YYYY-MM-DD-T-###.md`
- Spec/ADR/Plan: ...
