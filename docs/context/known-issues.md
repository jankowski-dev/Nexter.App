# Known issues, flakes and constraints

Updated: 2026-12-19.

## Pre-existing test failures / flakes (not caused by current work)

| Item | Symptom | Workaround / status |
| --- | --- | --- |
| API `swap.e2e.spec.ts` — `links a swap to selected close groups` | `closeGroupIds` ordering mismatch; full file 54/55, targeted 4/4 (including first-time approval tests) pass | Unrelated to UI work; do not "fix" by loosening acceptance tests. Needs a separate API batch. |
| `ui-v2-stage1.spec.ts` in combined Playwright runs | Timing flake if run together with other UI 2.0 specs after `/workspace/tasks` navigation (page still loading when evaluated) | Run `ui-v2-stage1.spec.ts` standalone; it now waits for `#main .studio-workspace` before evaluating. |
| Root `pnpm lint` / `pnpm format:check` | Fail on untracked local mockups under `design-preview/` | Check changed tracked paths only: `npx prettier --check <files>`, `npx eslint <files>`. Never commit `design-preview/`. |
| Playwright serves built assets | E2E runs against the built web/API bundle; source changes (especially CSS/data attributes) are invisible until `pnpm --filter @nexter/web build` | Rebuild web after any web/CSS change before running Playwright. |
| `ui-v2-remaining.spec.ts` seeding | Buy API returns `403 TRADE_ASSET_NOT_ALLOWED` (`No buy group is available`) unless the asset is added to the watchlist buy group first | Seed `POST /api/v1/watchlist {assetId}` before buy transactions (same as `ui-v2-trading-overview.spec.ts`). |
| Local Windows vs Linux bundle hashes | Vite hashes differ between OS builds | Compare markers/route behavior in production; record the served Linux bundle names from production HTML. |

## Product limitations / deliberate constraints

- **Legacy UI is still default.** UI 2.0 is opt-in per browser; server flag `UI_V2_ENABLED` defaults on. Stage 4 removal of legacy duplicates is intentionally deferred until the owner confirms UI 2.0 for 1–2 weeks. Legacy overview `Портфель по токенам` markup remains; legacy Tokens rows keep the text `Купить` pill.
- **Auth scene is intentionally separate** from UI 2.0 scopes; do not add `data-ui-scope` to `/login`, `/setup`, 2FA/recovery/reset or app-lock screens.
- **Dashboard mobile whitespace:** on 390px the Notes/Habits cards keep desktop flex/grid stretching and show large empty areas in the full-page screenshot; no horizontal overflow and all data visible. Cosmetic follow-up if the owner requests tighter mobile cards.
- **Sandbox live/legacy paths removed** (ADR 0098, migration `0060`): only `Стратегии` + `Прогон` exist; Stage 3 data is intentionally gone. Do not recreate live runner/tables or read-only archive.
- **AI trading / bot backtest removed** (ADR 0090): `ai_*`/`bot_backtest_runs` tables dormant; no UI/contracts/API to be reintroduced.
- **Step-up TOTP > $500** cannot be end-to-end tested without a real connected WalletConnect wallet; verified via portaled surface/unit/e2e probes, not a real signing flow.
- **Swap reconciler flags** are off/DRY_RUN in production per earlier rollout; changing them is a production operation requiring approval/runbook.
- **No historical net-worth snapshots**: Finance `Статистика` v1 shows cash-flow metrics, not capital history (documented design constraint).
- **Files are unencrypted at rest** (option C chosen by owner); the passwords vault is encrypted separately. Do not change storage/encryption policy or attachment handling without a new ADR and owner approval.

## Operational cautions

- Do not retry old failed swap orders manually; wallet-response recovery/reconciler paths exist.
- Never delete/rewrite `audit_log` or ledger rows; production `audit_log` has a trigger blocking UPDATE/DELETE.
- Backups: Railway PITR availability is not guaranteed; encrypted dumps are the manual recovery point. Always take a fresh backup before production writes/deploys and document rollback.
- Temporary local backup dumps (`C:\Users\user\AppData\Local\Temp\opencode\backup-*`) are plaintext sensitive data; delete after verification, keep only the encrypted `.dump.enc` in `C:\Users\user\nexter-backups\`.
- `docs/project/README.md` and older docs contain historical dated snapshots (e.g. 2026-12-04); prefer `docs/context/current-state.md`, `AGENTS.md` and `docs/decisions.md` for latest truth.
