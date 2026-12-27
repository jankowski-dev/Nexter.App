> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Owner feedback — Overview polish + Orders/Tokens responsiveness

Date: 2026-12-19. Follow-up to hybrid D Overview and first performance pass.

## Feedback addressed

1. **Market tile chart looked wrong:** tile displayed 24h change but chart was a 90-day sparkline colored by 90-day direction. Replaced with a centered 24h change scale whose fill/color match the displayed percentage (`MarketChangeScale`), capped at ±10%.
2. **Manual footer allocation bar:** unlabeled green bar was removed; footer keeps `Капитал`, `% к пополнению`, `Пополнено`.
3. **`Забыть` switch spacing:** added margin between toggle label and action buttons; guard `>= 8px` in Playwright.
4. **Positions header overlap:** removed visible `Токен` and `PL / шкала` column labels; added 12px margin under the block header.
5. **Columns alignment/density:** parent rows, order rows and header now share one compact grid (`--toc-pos-columns`) with matching column tracks; order subrows use the same horizontal content box as parent rows. Order columns reordered to parent semantics: identity | PL + return + centered PL scale | Средняя | Кол-во | Инвестировано | Сейчас | action. Per-order PL scale restored via shared `CompactPnlBar`.
6. **Orders/Tokens still slow:**
   - Idle prefetch of Tokens and Orders data after Trading opens (in addition to hover/focus intent).
   - Backend `WatchlistService.list` now loads all cached chart histories in one batched query (`getCachedPriceHistories`) instead of one query per token.
   - Cached module-level `Intl` formatters in `lib/format.ts` (previously constructed per call per cell).
   - `PriceFreshness` uses one shared 30s clock via `useSyncExternalStore` instead of one interval per row.
   - `TradeGroupBlock` memoized, `TokenBlock` rows memoized with stable callbacks; Orders passes `live={false}` to skip per-row LiveValue effects.
   - `content-visibility: auto` on Tokens/Orders/Journal rows; compact SVG charts omit non-hovered point circles.

## Verification

- Web Vitest **469/99 files**; web + API + e2e typecheck; API build; web build; changed-path ESLint/Prettier clean.
- API unit: `market-data.service.spec.ts` + `chart-metrics.spec.ts` 12/12.
- Playwright: `ui-v2-trading-overview`, `trading-navigation-performance`, `token-groups`, `phase5` 4/4; screenshots reviewed desktop/expanded orders/mobile.
- Pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-19T19-59-28-000Z.dump.enc` (119,671,401 bytes; plaintext 119,671,366 bytes; dump SHA-256 `9e47a0d6db27b9c843c0cafb04a8e4aae6a1b044884feeae73d5c492f5db115f`; encrypted SHA-256 `02e20d709e21e1a3c701e30602e10e159f3b9e7ec1c8fb5af7ba0ce9789090e4`; xz 29,456,516 bytes SHA-256 `345e2c86abb0908c9ba860e4e1a11e19a071406dc751ed18a33e6bc154976819`; 646 lines / 94 TABLE DATA; round-trip verified).
- Deployed: `2cbf78a` / `0a32b0e5-84da-4012-a564-d7e077e766bb` (`SUCCESS`, created `2026-12-19T20:00:46.658Z`), bundle `assets/index-PNZIbhyy.js` (1,875,032 bytes) / `assets/index-DooSwnWA.css` (440,831 bytes); 67 migrations unchanged; rollback target `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`9f40979`).
