---
description: Start or continue a new design pack (brief, concept, vertical slice, QA)
agent: team-lead
---

Ты запускаешь сценарий нового дизайна Nexter. Сначала прочитай
`docs/runbooks/design-new.md` (это главный плейбук), `docs/adr/0117-pluggable-design-packs.md`,
`apps/web/AGENTS.md` раздел «Дизайн-платформа» и `docs/state/CURRENT.md` §3/§5.

Определи этап по сообщению владельца:

- **Есть референсы/описание стиля** — зафиксируй дизайн-бриф в
  `docs/work/specs/YYYY-MM-DD-design-<slug>-design.md` (slug, палитра light/dark, типографика,
  плотность, структура shell/навигации, приоритетные экраны, анти-цели) и предложи 2–3 концепта
  (shell + ключевые экраны) до написания кода.
- **Нет референсов** — задай один короткий уточняющий вопрос: что нравится и должен ли дизайн
  менять только визуал или ещё структуру/навигацию; не начинай код без ответа.
- **Бриф уже есть** — создай пакет `npx pnpm@10.20.0 design:new <slug>`, реализуй вертикальный
  срез (Shell/AuthLayout + 1–2 экрана через `screens`), проверь `design:check`, `lint`, typecheck,
  build и нужные e2e, покажи владельцу переключение Signal ↔ новый дизайн.

Правила: не меняй API/БД/миграции/security-гейты; не добавляй `if (design === ...)` в фичи; не
импортируй `@/lib/api`/`fetch` в дизайн; CSS только под `html[data-design='<slug>']`; Signal должен
остаться визуально 1:1 и доступным через настройки и `?nexter-design=signal`. Production-деплой —
только после отдельного явного одобрения владельца. Завершай задачу по протоколу: карточка/handoff/
BOARD/журнал/CURRENT.

<!-- generated-from: agents/commands/team-design.md — do not edit directly; run pnpm team:sync -->
