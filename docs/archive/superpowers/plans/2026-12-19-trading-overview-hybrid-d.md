> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Trading Overview hybrid D — implementation plan

Date: 2026-12-19. Owner approved integrating the revised hybrid concept D from `design-preview/trading-overview-v2/index.html` into UI 2.0 Trading Overview.

## Steps

1. **Model:** extend `CommandBotsSummary` with `allTime`, `capital`, `budget`, `positionsValue`, `budgetUsedPct` (clamped 0–100) and aggregate `profitFactor` (gross profit / gross loss, null when no losses) using `Decimal`; extend unit tests.
2. **Components:** reorder Overview to full-width `CommandMarketCard` tape → two-card summary grid (`CommandTradingCard`, `CommandBotsCard`) → unchanged `CommandPositionsCard`. Market tile markup: token identity + quick `+` buy, price/change line, full-width sparkline. Manual card: inline PL percent pill, today PL box, hairline 3×2 metric strip, token/capital footer with inline allocation bar. Bots card: today PL + PF pill, all-time PL, capital box, compact budget bar, 4-cell metric strip, token/facts footer.
3. **CSS:** replace old summary/market rules with hybrid D styles using UI Kit 2.0 tokens only; remove global `[data-metric-block]` card styling; remove obsolete market `.ui-segmented` shrink override; use kit radii/font tokens; responsive tape 6→3 columns ≤1360px→2 ≤640px, bots strip 4→2×2 ≤1400px, summary stack ≤1180px, both strips 2 columns ≤640px. Consolidate duplicate positions grid rule.
4. **Tests:** unit tests for markup/structure, PF formatting/tone, aggregate/clamp edge cases; Playwright geometry/full-width/same-row/1280px truncation assertions plus existing interactions; align `ui-v2-stage2.spec.ts` metric assertion.
5. **Verification:** web Vitest, full typecheck, web build, changed-path ESLint/Prettier, Playwright overview + regressions.
6. **Release:** fresh encrypted pre-deploy backup with round-trip verification; commit/push; wait for Railway `SUCCESS`; verify health/ready/ui-config/routes/assets/markers; update Context Pool/decisions/AGENTS and make docs-only commit.

## Result

- Implemented and verified locally (web Vitest 469/99 files; overview, stage2, remaining, manual-flows/phase5/mobile Playwright green; typecheck/build/lint/Prettier green).
- Independent review: no Critical; Important off-kit segmented override fixed; minors addressed.
- Pre-deploy backup: `nexter-2026-12-19T16-43-20-000Z.dump.enc` (dump SHA-256 `b5eeefc829e58271c59fb1d3b71c52104de33887a81120c8053d9bb1051a113e`; encrypted SHA-256 `e40e7db347c2651c41739741ac5c0ae3ee4a4bcdb354a1fcda6a22a49a877cad`).
- Deployment evidence recorded in `docs/context/changelog.md` / `current-state.md` and `docs/decisions.md`.
