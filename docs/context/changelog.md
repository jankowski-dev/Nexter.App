# Release / change log

Reverse chronological. New entries are prepended. Detailed decisions live in `docs/decisions.md`; per-batch design in `docs/superpowers/{plans,specs}`.

## 2026-12-19 — Owner batch: Overview cleanup, forgotten positions, Finance cleanup, capital accounts, Finance modals

- **Scope:** Trading Overview cleanup + `Забыть` visibility; Journal asset picker + entry drawer redesign; Finance cleanup (buttons/blocks); configurable capital accounts; Finance modal redesign (approved Variant A).
- **Migration:** additive `0066_owner_ui_finance` — `trade_groups.hidden_at timestamptz NULL`, `finance_accounts.include_in_capital boolean NOT NULL DEFAULT true` (ADR 0113); production target **67 migrations**.
- **Pre-deploy encrypted backup:** `C:\Users\user\nexter-backups\nexter-2026-12-19T13-15-30-000Z.dump.enc` (119,697,494 bytes; plaintext 119,697,459 bytes; dump SHA-256 `29add47aa7511a422c6df5d93c9bc1c6982ffda418d9a6b18d0367b0dd7023c3`; encrypted SHA-256 `7bac7414dc9cf67e6197d204992ecb017ea6b10bf05b43e7066e18a160720234`; createdAt `2026-12-19T13:21:07.301Z`; `pg_restore --list` 646 lines / 631 objects / 94 TABLE DATA; round-trip verified; xz 29,454,100 bytes SHA-256 `9a1420eefd3617cef4972fc55cea77aee72fe183eb26f40f5de36550e521e4b8`).
- **Rollback:** previous production deployment `e9dcb655-8ab7-4286-a158-2a592d8ae507` (code `8f239ca`, docs `584b4f9`), bundle `assets/index-XJA4H3D6.js` / `assets/index-gGHBS8EL.css`. Migration `0066` is additive/inert for the previous image; columns can remain dormant if rolled back.
- **Code commit / deployment / production bundle:** _pending after push_.
- **Production verification:** _pending_.
- **Verification before deploy:** web unit **466 passed / 99 files**; contracts 66/66; web + API typecheck green; API build + web build green; Playwright `finance.spec.ts` (capital toggle, cleanup, modal flows), `owner-batch.spec.ts` (new; Finance modal Variant A, capital settings, Journal entry drawer, asset picker, mobile), `ui-v2-trading-overview.spec.ts` (cleanup, active filter, forget/unforget), `manual-flows` + `phase5` + `mobile`, `ui-v2-stage1` standalone, `ui-v2-stage2`, `ui-v2-stage2b`, `ui-v2-remaining` passed; API targeted e2e: `excludes accounts marked includeInCapital=false from capital totals` 1/1, `serves consolidated token summaries over HTTP` 1/1 (visibility/hidden split/audit); API `token-summaries.spec.ts` 2/2.

## 2026-12-19 — UI Kit 2.0 finalization + Context Pool (deployed and verified)

- **Code commits / deployments:** `1f9c208` (`feat(web): finalize UI 2.0 rollout and add context pool`) built as deployment `e55179c4-785d-4be1-99b4-bf99bb1149d4` (`SUCCESS` 2026-12-18T23:53Z); follow-up `8f239ca` (`chore(web): drop unused overview command action styles`) deployed as `e9dcb655-8ab7-4286-a158-2a592d8ae507` (`SUCCESS`, created `2026-12-18T23:58:40Z`). Final production bundle `assets/index-XJA4H3D6.js` (1,866,419 bytes) / `assets/index-gGHBS8EL.css` (393,836 bytes), both 200 `immutable`. Rollback image remains `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (`d2ef8d8`).
- **Scope:** unified Trading frame, Overview cleanup, Tokens plus button, borderless Notes/Tasks fields, Journal modal redesign, UI 2.0 scope extended to Dashboard / Robots / Sandbox / trade detail / Import, Context Pool docs.
- **No schema/API/accounting changes; 66 migrations unchanged.**
- **Pre-deploy encrypted backup:** `C:\Users\user\nexter-backups\nexter-2026-12-18T23-46-53-000Z.dump.enc` (119,503,573 bytes; plaintext 119,503,538 bytes; dump SHA-256 `92cc2f7c11c991c3dd37856152f1935ad1033623e118e48ab8a63b250d8cc535`; encrypted SHA-256 `5ca64a7bf394f891134ae89c7f10f6978bc3fe4ad64ed1c8d8990bf41b72be3c`; createdAt `2026-12-18T23:48:20.711Z`; `pg_restore --list` 646 lines / 631 objects / 94 TABLE DATA; round-trip verified).
- **Rollback:** previous production deployment `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (code `d2ef8d8`, docs `2cef430`), or UI 2.0 toggle off / legacy theme / `UI_V2_ENABLED=false`. No schema/data rollback needed.
- **Production verification (final deployment `e9dcb655-8ab7-4286-a158-2a592d8ae507`, bundle `assets/index-XJA4H3D6.js` / `assets/index-gGHBS8EL.css`, health checked 2026-12-19T00:00:42Z):** `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `Cache-Control: no-store` `window.__NEXTER_UI_V2_ENABLED__ = true;`, HTML includes `src="/ui-config.js"`; JS contains `trading-section-layout`, `data-trading-tabs-row`, `data-trading-content`, `Топ-6 из Избранного`, `ui2-token-buy`, `om-journal-modal`, `jop-tabs`, `jop-meta-grid`, `data-section-icon`, `trading/trades/`, `ui2-borderless-input`; JS/CSS no longer contain `toc-command-actions` (dead CSS removed in `8f239ca`); CSS contains `trading-section-layout`, `ui2-token-buy`, `om-journal-modal`, `jop-tabs`, `jop-meta-grid`, `data-section-icon`, `ui2-borderless-input`, `border-color:transparent`, `input[type=file]`, `data-ui-scope=trading-finance`, `--nx-primary`; 21 routes 200 (`/login`, `/setup`, `/dashboard`, `/trading`, `/trading/overview`, `/trading/tokens`, `/trading/orders`, `/trading/journal`, `/trading/statistics`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/:id`, `/import`, `/finance`, `/finance/journal`, `/finance/accounts`, `/finance/statistics`, `/workspace/tasks`, `/workspace/notes`, `/workspace/files`, `/settings/interface`); unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/reports/statistics` 401; production migration count 66.
- **Verification before deploy:** web unit 467/99 files (overview spec rerun green after CSS cleanup); web + e2e typecheck green; web build green; Playwright 12/12 tests across `ui-v2-trading-overview`, `ui-v2-stage1` (standalone), `ui-v2-stage2`, `ui-v2-stage2b`, `ui-v2-remaining`, `phase5`, `mobile`, `manual-flows`, `ui-v2`, `studio-design`, `token-groups`, `dashboard-aquarium`; changed-path ESLint/Prettier clean.

## 2026-12-19 — First-time ERC-20 swap approval fix (API only, deployed)

- **Commit / deployment:** `d2ef8d8` / `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` (`SUCCESS`); docs commit `2cef430` (deployment build `SKIPPED`). Backup before deploy: `nexter-2026-12-18T22-37-26-266Z.dump.enc` (119,488,030 bytes; dump SHA-256 `bca5dc53a7d27039f79912cc8ad88d8f95c8438563e6e23aeae3ae0f405a03b9`; encrypted SHA-256 `27f567ec2b06d28daff436d067b3f680576fc21c6a5273b0797ffc2ddb904cfb`).
- **Problem:** ZEC partial sell failed at swap build with `SWAP_PROVIDER_ERROR` because Kyber build used `enableGasEstimation: true`; the provider's gas simulation reverted (`TransferHelper: TRANSFER_FROM_FAILED`) on zero router allowance before the API could return `APPROVAL_REQUIRED`.
- **Fix:** `KyberSwapClient.buildRoute` sends `enableGasEstimation: false`; `SwapService.build` ignores zero/invalid provider `gasUsd` and falls back to quoted gas while keeping the gas cap. Approvals, allowlists, calldata validation, simulation, step-up TOTP and kill switch unchanged.
- **Verification:** `kyber-swap.client.spec.ts` 12/12, swap unit set 31/31, targeted `swap.e2e.spec.ts` 4/4; full `swap.e2e.spec.ts` 54/55 with pre-existing unrelated `links a swap to selected close groups` ordering mismatch. Production container verified `enableGasEstimation: false`, health/ready 200, `/ui-config.js` 200, web bundle unchanged `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`. Rollback image `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` (`fcee0e9`). ADR 0112.

## 2026-12-18 — UI 2.0 Trading Overview indent parity follow-up (deployed)

- **Commit / deployment:** `fcee0e9` / `4d5c8bc2-965c-4a46-9359-7c6f26bb3352`; docs `ac727af`. Backup `nexter-2026-12-18T22-11-05-703Z.dump.enc` (119,501,144 bytes; dump SHA-256 `53b509d00a2a4899be939fdb3b1f700c46d8d5e8066145c552cbeff776395f95`; encrypted SHA-256 `a405d822fd180214cdf4b372ce2cd7deecb7f09fb569cae98f41de91bbd7001e`).
- Removed `#main:has(.toc-page)` 14px/10px padding override and `.toc-page`; UI 2.0 Overview now renders `PageHeader` + underline tabs + `TradingOverview` in `space-y-4` like Tokens. Market card header compacted so `Растущие/Падающие` stay on one row at 1440; 2-col summary at ≤1380px. Geometry parity regression added to `ui-v2-trading-overview.spec.ts`. Bundle `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`. Rollback image `671ebd84-386a-4ac3-9a9f-19afef4ddfcf` (`fb6cfc8`).

## 2026-12-18 — UI 2.0 Trading Overview Command Center (deployed)

- **Commit / deployment:** `fb6cfc8` / `671ebd84-386a-4ac3-9a9f-19afef4ddfcf`; docs `f955e9e`. Backup `nexter-2026-12-17T22-32-34-559Z.dump.enc` (119,739,998 bytes; dump SHA-256 `2de0e67aa8c304476f62cf34de09f961e7b0f23454f6187a7aacdc2621957bc6`; encrypted SHA-256 `f3f18a80e02a9b0b4a2bf17fdb97d013396706ade7fecf1ed5a89807e3d7e7ee`).
- Ported concept A: command strip (with quick Buy/Close at that time), three summary cards (manual, automated, market with top 7 then), positions/orders card with expandable tokens, multi-select and bulk close, recent operations; real ledger data and shared drawers preserved; mobile 390 stacks orders/positions.
- Bundle `assets/index-M_tPh5hE.js` / `assets/index-B_8cFsXn.css`; rollback image `d06dac23-6256-445f-8545-1cc2bfab6ad1` (`fe75d0c`). Superseded in part by 2026-12-19 cleanup (no quick Buy/Close, no bot rows, no Journal link, top 6).

## 2026-12-17 — UI 2.0 rollout stages, Finance redesign

| Batch | Code commit | Railway deployment | Web bundle (JS / CSS) | Rollback image |
| --- | --- | --- | --- | --- |
| UI 2.0 Stage 2B — trade drawers (`om-modal`) | `fe75d0c` | `d06dac23-6256-445f-8545-1cc2bfab6ad1` | `assets/index-DNf4g2Jp.js` / `assets/index-3vOuS45O.css` | `9e1acb71-ca8b-4d1e-8339-b3607cd0b192` (`caf8c84`) |
| Stage 2 underline section tabs | `caf8c84` | `9e1acb71-ca8b-4d1e-8339-b3607cd0b192` | `assets/index-D-PDxClS.js` / `assets/index-DbrdhyPK.css` | `0aca6243-8a63-40c0-a1ea-a94deb0813f9` (`8a3cebb`) |
| Stage 2A+2C — Trading & Finance | `8a3cebb` | `0aca6243-8a63-40c0-a1ea-a94deb0813f9` | `assets/index-cxOphw0q.js` / `assets/index-BEaxgXDM.css` | `d9ef8e48-c832-474a-bb4e-5f346513ce0c` (`ab27217`) |
| Stage 1 — Settings + Workspace | `ab27217` | `d9ef8e48-c832-474a-bb4e-5f346513ce0c` | `assets/index-CYqWf2IU.js` / `assets/index-OWnlnfNF.css` | `739030d1-10e2-45be-82b8-9db8767c0397` (`535f309`) |
| Stage 0 foundation (tokens/switch/kill switch) | `535f309` | `739030d1-10e2-45be-82b8-9db8767c0397` | `assets/index-C9C2jF8U.js` / `assets/index-BockEdMs.css` | `f4366692-9ffa-45ee-92f5-1620d53edfd3` (`6cb38c6`) |
| Finance redesign + control typography follow-up | `6c43925` / `6cb38c6` | `e14e1d46-b87a-475c-b3d7-1372e5fab4f9` / `f4366692-9ffa-45ee-92f5-1620d53edfd3` | `assets/index-BP03Ah_j.js` / `assets/index-h6DsjWPD.css` | `1dee1a14-136a-4aec-bc2e-c181fa2286c1` (`3a9fee2`) |

- Backups for these batches: `nexter-2026-12-17T15-18-38-120Z.dump.enc`, `nexter-2026-12-17T16-10-20-153Z.dump.enc`, `nexter-2026-12-17T18-14-12-029Z.dump.enc`, `nexter-2026-12-17T18-40-07-606Z.dump.enc`, `nexter-2026-12-17T19-57-48-276Z.dump.enc`, `nexter-2026-12-16T22-52-36-483Z.dump.enc` (all under `C:\Users\user\nexter-backups\`; hashes in `AGENTS.md` / `docs/decisions.md`).
- Finance redesign added four tabs, finance statistics aggregator (`GET /api/v1/finance/statistics`), NBRB rates/CNY accounts earlier; UI 2.0 stages are detailed in `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`.

## 2026-12-07 … 2026-12-16 — Earlier December highlights

| Date | Release | Code / deployment | Notes |
| --- | --- | --- | --- |
| 2026-12-16 | Filter tabs, closed-only Orders, sorting | `c4d3abd` / `1dee1a14-136a-4aec-bc2e-c181fa2286c1` | Shared `FilterTabs`; Orders closed-only; bundle `index-BUqln7Cq.js` / `index-_NY2dJP1.css` |
| 2026-12-16 | Statistics typography, shared period tabs, app-lock scene | `3c83e35` / `cfb4daa7-0292-4a0f-91f9-0ab25080bfe9` | Auth scene reused by app lock; `index-BI4YnC3Q.js` |
| 2026-12-16 | Trading statistics cockpit | `2c6a736` / `1c13ca33-f88e-4b56-902d-849d4a33b965` | `/trading/statistics`, reports statistics API, Recharts lazy chunk |
| 2026-12-15/16 | Order & journal modal redesign + polish | `61fe043` → `1a5fdc7` / `91ef2c25-38e2-4788-b51a-3372b539ec23` | `.om-modal` exchange-style trade drawers, `StatusNotice`, compact amounts |
| 2026-12-15 | Auth scene redesign | `9a68813` / `300cd43c-79c8-4bb7-a53b-d44feeaaf4eb` | Full-viewport atmospheric scene with morphing logo + glass panel |
| 2026-12-15 | Unified trade drawer + automatic dust cleanup | `4d360d1` / `9beff210-f1b1-4ed5-b98e-e8ce1402b041` | Dust policy `auto-dust:{groupId}`, single controls row, delayed buy |
| 2026-12-14 | Trade drawer redesign, market top-7 → etc. | `d88dcff` / `3c4976f6-380e-4bde-9922-c8a0392fe230`, `b2cd436` / `762f3290-14f8-42fa-85de-a207781bdbdc` | Token header, collapsible blocks; market ranking; morph logo |
| 2026-12-07…13 | Robots UX, calendar, workspace polish, files, Studio/Financial themes | See `AGENTS.md` current state history and `docs/decisions.md` | Paper bots, workspace sections, files store `0065`, theme experiments |

_Earlier November 2026 releases (phases 1–5, finance/import/workspace/tasks UI batches) are recorded in `AGENTS.md` history and `docs/decisions.md`._
