---
type: meta
status: current
owner: docs-curator
lastVerified: 2026-12-26
---

# DOCS SYSTEM — как устроена и обновляется документация Nexter

Новая методика действует с 2026-12-26. Вся прежняя документация перенесена в `docs/archive/`
(оригиналы — `docs/archive/legacy/`) и не является актуальной правдой.

## 1. Принципы

1. **Одна истина — одно место.** Правила — `AGENTS.md`; текущее состояние — `docs/state/CURRENT.md`;
   справочники — `docs/reference/`; процедуры — `docs/runbooks/`; решения — `docs/adr/`;
   активная работа — `docs/work/`; история — `docs/journal/`; архив — `docs/archive/`.
2. **В активной зоне только актуальное и переработанное.** Старые версии не редактируются и не остаются рядом —
   переносятся в `docs/archive/` с баннером `HISTORICAL, NOT CURRENT`.
3. **Никакой хронологии в справочниках и правилах.** Деплой-факты и evidence — только в `docs/journal/YYYY-MM.md`.
4. **Каждый активный документ — с метаданными.** YAML frontmatter:
   `type`, `status`, `owner`, `lastVerified`, при необходимости `source`, `verifyWith`.
5. **Сначала проверь код/команду, потом пиши.** Нельзя выдумывать финансовую/техническую логику;
   если факт не подтверждён — пометь `requires verification`.
6. **Автоматизация вместо надежды.** `pnpm docs:check` (ссылки, обязательные файлы, бюджет `AGENTS.md`,
   индексы, team-sync, запрет legacy-путей) и `pnpm docs:index` обязательны перед завершением задачи.
7. **История не удаляется.** Оригиналы сохраняются в архиве; новые версии ссылаются на источник (`source`).

## 2. Карта слоёв

| Слой                   | Путь                                   | Кто владеет                         | Когда обновляется                           |
| ---------------------- | -------------------------------------- | ----------------------------------- | ------------------------------------------- |
| Правила агента/команды | `AGENTS.md`, `agents/**`               | Lead + Docs Curator                 | При изменении процесса/инвариантов          |
| Онбординг/каталог      | `docs/START_HERE.md`, `docs/INDEX.md`  | Docs Curator                        | При изменении структуры/ссылок              |
| Текущее состояние      | `docs/state/CURRENT.md`                | Docs Curator + Lead                 | Каждый релиз/значимое изменение             |
| Доска/задачи/handoff   | `docs/state/{BOARD.md,tasks,handoffs}` | Lead/исполнители                    | Непрерывно (протокол)                       |
| Активная работа        | `docs/work/{specs,plans}/`             | Analyst/Lead                        | До завершения; потом → `docs/archive/work/` |
| Справочники            | `docs/reference/`                      | владелец темы (BE/FE/AA/PS) + Docs  | При изменении поведения/архитектуры         |
| Процедуры              | `docs/runbooks/`                       | Platform/Security + Docs            | При изменении эксплуатации                  |
| Архитектурные решения  | `docs/adr/`                            | Architect (`analyst-architect`)     | До реализации схемы/контрактов/архитектуры  |
| Журнал                 | `docs/journal/YYYY-MM.md`              | Исполнитель/Lead, финализирует Docs | После задачи/релиза/инцидента               |
| Архив                  | `docs/archive/`                        | Docs Curator                        | При замене/устаревании документа            |

## 3. Методика обновления (триггеры)

| Что изменилось                               | Что обязательно обновить                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Поведение/UI/API в рамках задачи             | `docs/state/CURRENT.md` (если меняет текущий срез), `docs/journal/YYYY-MM.md` (запись), `docs/work/*` статус; `docs/reference/*` при изменении описанного поведения |
| Схема БД / публичные контракты / архитектура | ADR в `docs/adr/` (до кода), миграция, `docs/reference/{DATA_MODEL,ARCHITECTURE,API}.md`, запись в журнал                                                           |
| Секьюрити-гейты/секреты/роли                 | ADR + ревью `platform-security`, `docs/reference/SECURITY.md`, `docs/runbooks/security-incident.md`                                                                 |
| Эксплуатация/деплой/бэкапы/флаги             | `docs/runbooks/*`, `docs/reference/OPERATIONS.md`, запись в журнал                                                                                                  |
| Завершение задачи/этапа                      | handoff (`docs/state/handoffs/`), `BOARD.md`, журнал, перенос spec/plan в `docs/archive/work/`                                                                      |
| Инцидент                                     | `docs/journal/YYYY-MM.md`, разбор/правки runbook, при системной причине — ADR                                                                                       |

## 4. Статусы и метаданные

- Активные документы: `status: current` (справочники/процедуры), `status: proposed|approved|in_progress|in_review`
  (spec/plan; `in_review` — pre-deploy, `deployed: null`; после релиза — `deployed`/`done`), ADR:
  `accepted|proposed|superseded|deprecated`.
- После замены/устаревания документ переносится в `docs/archive/...` с баннером и при необходимости ссылкой `supersededBy`.
- `lastVerified` — дата последней сверки с кодом/командой; Docs Curator проверяет просроченные при аудите.
- Источники (`source`) и команды проверки (`verifyWith`) помогают новому агенту воспроизвести факты.

## 5. Роли и контроль

- **Docs Curator** — хранитель методики, `INDEX`, `CURRENT`, архива, шаблонов, `docs:check`/`docs:index`, ежемесячный drift-аудит.
- **Analyst/Architect** — ADR и спецификации; **Platform/Security** — runbooks эксплуатации/безопасности;
  **Backend/Frontend** — точность своих справочников; **QA** — проверяет обновление документации в рамках DoD.
- **Lead** — не закрывает задачу без записи в журнал/handoff и обновления затронутых документов.
- Ежемесячно/перед крупным релизом: сверить `docs/reference/*` с кодом (маршруты, таблицы, эндпоинты, флаги),
  обновить `docs/reference/README.md` (таблица владельцев/дат), убрать устаревшее в архив.
- Метрики: 0 битых ссылок; 0 legacy-путей в активной зоне; 100% активных документов с frontmatter; `docs:check` зелёный.

## 6. Команды

```bash
pnpm docs:check    # гейт: обязательные файлы, ссылки, бюджет AGENTS.md, индексы, team sync, запрет legacy-путей
pnpm docs:index    # перегенерировать docs/INDEX.generated.md и docs/adr/INDEX.md
pnpm team:sync     # перегенерировать .opencode/agents/* и .opencode/commands/team-* из agents/
```

Шаблоны: `agents/templates/{spec,adr,task,handoff,journal-entry}.md`.
Правила команды и завершения задач: `agents/PROTOCOL.md`.
