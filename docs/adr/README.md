---
type: adr-index
status: current
owner: analyst-architect
lastVerified: 2026-12-26
---

# ADR — архитектурные решения

ADR фиксируют **почему** принято архитектурное/техническое решение и его последствия.
Это не журнал релизов (`docs/journal/YYYY-MM.md`) и не текущее состояние (`docs/state/CURRENT.md`).

## Правила

- Файл: `docs/adr/NNNN-kratkiy-slug.md`; следующий свободный номер — **0112**.
- Шаблон: [`agents/templates/adr.md`](../../agents/templates/adr.md). Frontmatter обязателен:
  `id`, `type: adr`, `number`, `slug`, `title`, `status`, `date`, `owner`, `supersedes`, `supersededBy`, `tags`, `source`.
- Статусы: `accepted | proposed | superseded | deprecated`.
- ADR обязателен для: изменения схемы БД/данных (миграции), публичных контрактов API, архитектурных границ/пакетов,
  security-модели, интеграций с внешними провайдерами, destructive-операций.
- Старый ADR не переписывается по смыслу: новое решение оформляется новым ADR со ссылкой `Supersedes`;
  в старом ADR в frontmatter добавляется `supersededBy`.
- Без секретов и чувствительных данных; evidence/rollout кратко, ссылки — на журнал и архив.

## Миграция 2026-12-26

ADR 0001–0111 перенесены в новый нормализованный формат: добавлены frontmatter-метаданные (статус, дата, связи,
source на оригинал), заголовок и текст решения сохранены как evidence. Оригиналы — `docs/archive/legacy/adr/`.
Статусы нормализованы по тексту (`accepted`/`superseded`/`proposed`); при сомнении сверяйся с оригиналом.

## Индекс

- Автоматический список всех ADR со статусами/датами: [`INDEX.md`](INDEX.md) (генерируется `pnpm docs:index`).
- Курируемая карта документации: [`../INDEX.md`](../INDEX.md).
