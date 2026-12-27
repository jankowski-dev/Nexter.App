> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Market tiles — remove scales, top 7 tokens

Date: 2026-12-19. Owner follow-up: the 24h scale in token tiles was rejected as unnecessary; remove it completely and show top 7 tokens.

## Changes

- Removed `MarketChangeScale` component, its CSS and tests; market tiles show token identity, `+` buy button, price and 24h change only.
- `marketTodayRows` limit changed 6 -> 7; subtitle `Топ-7 из Избранного · быстрый вход в ордер по «+»`; desktop tape grid 7 columns (`repeat(7, minmax(0, 1fr))`); responsive 3 columns ≤1360px, 2 ≤640px. Legacy overview market rows also use `marketTodayRows` and show 7.
- E2E seed adds 7th watchlist token (USDC) with quote; assertions updated from 6 to 7 tiles (7 columns one row at 1440, 3 rows at 1280), scales absent.

## Verification and release

- Web Vitest 468/99 files; web + e2e typecheck; web build; Playwright `ui-v2-trading-overview` + `trading-navigation-performance` 2/2; screenshots desktop/mobile reviewed.
- Backup `C:\Users\user\nexter-backups\nexter-2026-12-19T20-24-46-000Z.dump.enc` (119,674,646 bytes; dump SHA-256 `25fb40d69623ea8bb6ea3021c5926fde55db391a222416e6bc69c12fed68d9d7`; encrypted SHA-256 `3b2d38b617afbecda986624fd33fca7cd0b830e0abe18edae0172f916827db61`; round-trip verified).
- Deployed `c19a299` / `48cae2d7-c6ab-4751-bad0-b00d51ae113a` (`SUCCESS`, created `2026-12-19T20:25:47.573Z`), bundle `assets/index-kC2xx0S8.js` (1,874,347 bytes) / `assets/index-BHPsVjP1.css` (440,066 bytes), 67 migrations unchanged; rollback target `0a32b0e5-84da-4012-a564-d7e077e766bb` (`2cbf78a`).
