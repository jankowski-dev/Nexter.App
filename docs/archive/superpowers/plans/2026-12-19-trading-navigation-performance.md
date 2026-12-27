> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trading navigation performance — implementation plan

Date: 2026-12-19. Second item after Overview hybrid D was completed and deployed.

## Baseline findings (local Playwright, seeded test DB)

- Top-level Trading tab switch wall time: **1098–1585 ms** across 12 transitions (median **1243 ms**); cached revisits were still 1098–1585 ms while JS task work was only 96–286 ms.
- Root causes:
  1. `RouteLoadingOverlay` kept a blocking spinner visible for at least **1000 ms** after every navigation.
  2. `appLayoutRoute.beforeLoad` called `/api/v1/auth/me` on **every** navigation (12/12 tab clicks), duplicating the RootLayout `me` query.
  3. `RootLayout` keyed the page wrapper by `pathname`, replaying the 180 ms `page-enter` fade on each tab switch.
  4. `WatchlistPage` fetched `/api/v1/watchlist` twice on first visit (initial `null` group then default group id) and `TokenDrawer` fetched `/api/v1/reports` even with no open drawer.
  5. Statistics lazy chunk was only imported on first render; Recharts animations added 550 ms of main-thread work.
  6. Inner tab switches (Journal tabs, Statistics periods) fetched on click without intent prefetching.

## Changes

- **Navigation/auth:** shared `queryClient` in `apps/web/src/lib/query-client.ts`; router `beforeLoad` uses `fetchQuery(['me'])` with 30 s staleTime (forced refetch when cached `me` requires 2FA/setup) and RootLayout reuses `fetchMe` under the same key. No `/auth/me` request per tab switch; logout/unauthorized still clear cache.
- **Loading overlay:** `RouteLoadingOverlay` now appears only after 150 ms of pending navigation and hides immediately when navigation settles, instead of forcing a 1 s spinner. Removed `key={pathname}` from the page wrapper so the initial `page-enter` animation does not replay on tab switches.
- **Prefetch/caching:** optional `onIntent` hooks on shared `Tabs` and `FilterTabs`; `TradingPage` prefetches Tokens (groups + default watchlist), Orders, Journal and Statistics (chunk + `all` query) on hover/focus; idle preload of the Statistics chunk; Statistics period tabs and Journal tabs prefetch on intent; token group pills prefetch sibling groups.
- **Watchlist:** mode/state `effectiveGroupId` removes the duplicate initial `/watchlist` fetch; TokenDrawer reports query is `enabled: Boolean(entry)`; watchlist search/sort memoized.
- **Statistics:** Recharts `isAnimationActive={false}` on line/area/bar charts to remove 550 ms animation work; period switch and first render stay accurate without changing API/accounting.
- **Tests:** new Playwright `trading-navigation-performance.spec.ts` guards zero `/auth/me` per tab click, single `/watchlist` + no eager `/reports` on Tokens, zero API requests on cached revisits and cached revisit < 900 ms.

## Result (final local run, seeded test DB)

- Top-level transitions: **209–714 ms** (median **~298 ms**, about 4.2x faster median); cached revisits **209–332 ms** with **0 API requests**; **0 `/auth/me`** calls on 12 tab clicks.
- First visits: Tokens 358 ms (was 1431 ms), Orders 297 ms, Journal 314 ms, Statistics 714 ms (was 1030 ms), Robots 265 ms, Sandbox 304 ms.
- Inner tabs: Statistics period switch 452 ms (was 618 ms); Journal deposit 231 ms; Orders client filter 147 ms (was 179 ms).
- Web Vitest **469 passed / 99 files**; web + e2e typecheck green; web build green; changed-path ESLint/Prettier clean.
- Playwright: new `trading-navigation-performance.spec.ts` + `auth.spec.ts` (2), `ui-v2-trading-overview`/`token-groups`/`auth`/`ui-v2-remaining` (4), `phase5`/`mobile`/`manual-flows`/`ui-v2`/`dashboard-aquarium` (5) passed.

## Release

- Pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-19T18-01-11-000Z.dump.enc` (dump SHA-256 `364df03e67e711aa2bfbb880a2b2a97749fdcfc9df2b95e1001a2cfd6f255c7c`; encrypted SHA-256 `3b18b377fefea677a03c83b5c908ee79c2131de09d31194cf4b8602430344ed4`; round-trip verified).
- Code commit `9f40979`; Railway deployment `5cc71ca3-9858-410e-8eaa-d45c2867f04b` `SUCCESS` (created `2026-12-19T18:04:26.507Z`); bundle `assets/index-PrTWxvTz.js` (1,874,763 bytes) / `assets/index-CXnYzcjM.css` (440,656 bytes); rollback target `6e7f9504-041e-4484-9853-5e10d00c96e6` (`9a10470`); 67 migrations unchanged.
