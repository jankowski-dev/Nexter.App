# Архив документации — HISTORICAL, NOT CURRENT

Здесь лежит **вся прежняя документация** (до полной переработки 2026-12-26) и оригиналы, заменённые новыми
документами. Материалы сохранены только для истории, помечены баннерами `HISTORICAL, NOT CURRENT`
и **не являются актуальной правдой**.

- Актуальное состояние — `docs/state/CURRENT.md`; правила — `AGENTS.md`; команда — `agents/`;
- `context-2026-12-26/` — upstream-срез 2026-12-26 (HISTORICAL, NOT CURRENT): production-факты того времени, UI Kit rules, runbook и логи; не источник активной правды.
- Переработанные справочники — `docs/reference/`; процедуры — `docs/runbooks/`; ADR — `docs/adr/`;
- Методика ведения — `docs/DOCS_SYSTEM.md`; активные spec/plan — `docs/work/`.

## Карта архива

| Путь                         | Что это / откуда                                                                                                                                                                                            | Замена (актуальное)                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `legacy/project/`            | Оригиналы прежних `docs/project/*`                                                                                                                                                                          | `docs/reference/*`                                                            |
| `legacy/runbooks/`           | Оригиналы прежних `docs/runbooks/*` (включая одноразовые `cleanup-0050`, `sandbox-stage-3` — только история)                                                                                                | `docs/runbooks/*` (кроме одноразовых)                                         |
| `legacy/adr/`                | Оригиналы ADR 0001–0111                                                                                                                                                                                     | Нормализованные `docs/adr/0001…0111`                                          |
| `decisions.md`               | Журнал решений до 2026-12-26 (439 записей) ← `docs/decisions.md`                                                                                                                                            | `docs/journal/YYYY-MM.md` (новые записи)                                      |
| `agent-guide-2026-11.md`     | Прежний подробный AI-гайд ← `docs/project/agent-guide.md`                                                                                                                                                   | `AGENTS.md`, `docs/START_HERE.md`, `docs/agent/PITFALLS.md`                   |
| `mega-prompt-v2.1.md`        | Прежний контракт реализации v2.1 ← `docs/mega-prompt.md`                                                                                                                                                    | `AGENTS.md`, `docs/state/CURRENT.md`                                          |
| `uat-mvp1.md`                | UAT-чеклист MVP-1 ← `docs/uat.md`                                                                                                                                                                           | — (история)                                                                   |
| `ui-redesign.md`             | Прежний план редизайна UI ← `docs/ui-redesign.md`                                                                                                                                                           | — (история)                                                                   |
| `sandbox-stage-3/`           | Логи Stage 3 live-песочницы ← `docs/sandbox/`                                                                                                                                                               | `docs/runbooks/sandbox.md` (live удалён ADR 0098)                             |
| `reviews/`                   | Ревью и audit-отчёты прошлых этапов ← `docs/reviews/`                                                                                                                                                       | — (история)                                                                   |
| `specs-v1/`                  | Ранние спецификации MVP-1 ← `docs/specs/`                                                                                                                                                                   | `docs/reference/*`, `docs/DOCS_SYSTEM.md`                                     |
| `plans/`                     | Старые планы (AI-аудио, UI-71 и т.п.) ← `docs/plans/`                                                                                                                                                       | — (история)                                                                   |
| `superpowers/{specs,plans}/` | История дизайнов/планов до 2026-12-26 ← `docs/superpowers/`; после merge 2026-12-27 сюда добавлены upstream-планы/спеки 2026-12-14…26                                                                       | `docs/work/{specs,plans}/` для новых                                          |
| `context-2026-12-26/`        | Upstream Context Pool (`docs/context/*`, срез 2026-12-26): architecture, current-state, known-issues, ui-kit-rules, runbook, changelog, plans-index, development-log, prompt-log, project-brief, index.json | `docs/state/CURRENT.md`, `docs/reference/*`, `docs/agent/CONTEXT_MANIFEST.md` |
| `phase-reports/`             | Отчёты фаз 1–11 ← `docs/phase-*-report.md`                                                                                                                                                                  | — (история)                                                                   |
| `AGENTS-2026-12-12-full.md`  | Прежний полный `AGENTS.md` с журналом `Current state`                                                                                                                                                       | `AGENTS.md` (новый компактный), `docs/state/CURRENT.md`                       |
| `work/{specs,plans}/`        | Завершённые spec/plan из `docs/work/` (первый: `work/plans/2026-12-26-file-structure-rework.md`, выполнен 2026-12-26)                                                                                       | — (история; актуальное — `docs/state/CURRENT.md`)                             |

## Что НЕ является архивом (активные переработанные документы)

- `docs/reference/*` — новые справочники (архитектура, данные, API, безопасность, эксплуатация, боты, troubleshooting).
- `docs/runbooks/*` — новые эксплуатационные процедуры.
- `docs/adr/*` — реестр ADR 0001–0115 (0001–0111 нормализованы 2026-12-26; 0112–0115 добавлены из upstream в исходном формате; новые — по `agents/templates/adr.md`).

## Что делать со старыми ссылками

Если документ ссылается на старый путь (`docs/project/*`, `docs/decisions.md`, `docs/superpowers/*`, `docs/reviews/*`,
`docs/specs/*`, `docs/plans/*`, `docs/sandbox/*`, `docs/uat.md`, `docs/mega-prompt.md` и т.п.) — актуализируй ссылку
на новый путь (`docs/reference/...`, `docs/runbooks/...`, `docs/adr/...` или `docs/archive/...`).
Не возвращай архивные материалы в активную зону без явного решения Docs Curator/Lead.
