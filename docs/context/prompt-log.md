# Prompt log

Record of owner requests/batches, their interpretation and where outcomes are recorded. Gists preserve intent, not verbatim long prompts. Newest first.

## 2026-12-26 — Deploy Signal shell fidelity fix

- **Request gist:** owner replied «деплой» after the local Signal shell/mock fidelity fix and verification.
- **Outcome:** fresh encrypted production backup `nexter-2026-12-26T01-17-15-681Z.dump.enc` taken via Railway SSH, `pg_restore --list` 674 lines / 99 TABLE DATA, `verify_backup.mjs` round-trip true; `0a37b2b` (code `8fd2634` + docs) pushed to `main`; Railway deployment `cc216e19-cf21-42bc-86de-1a550bc01e45` SUCCESS (created 2026-12-26T01:18:11.330Z). Production serves `assets/index-CZRou28S.js` / `assets/index-C60FRIoD.css` + `health-page-BAE-NQm6.js`, byte-identical to local build; `/health`/`/ready`/flags/deep links/401 checks passed; all 8 Inter/Inter Tight fonts 200 immutable and byte-identical; DB migrations 68. Rollback `55b02464-c97d-456b-98a5-5e4e35a21fbc` (`87c303c`); no schema/data rollback.

## 2026-12-26 — Signal shell mock fidelity feedback

- **Request gist (with production `/trading` screenshot):** after the audit-remediation deploy the owner opened the first page and reported no scroll, paddings, backgrounds and a huge mismatch with the local template that should have been applied to the real project.
- **Interpretation:** stop explaining/approximating; reproduce against the approved `design-preview/ui-v3/airy-signal/*` mock, fix the actual shell/typography/background/scroll/gap causes in production code, cover with failing-first tests, run full gates/Playwright, keep production untouched until explicit deploy approval.
- **Outcome:** branch `fix/signal-shell-fidelity`, commit `8fd2634`; self-hosted Inter/Inter Tight, fixed `100dvh` Signal frame with scrolling `#main`, white mock canvas, removed root overflow/font-size leaks, restored mock heading 300/1.05, block gap and desktop density padding, ported ticker mock markup/format. Web 113/595, full typecheck, lint/format/build, full Playwright 39/39 green. Later deployed same day as `0a37b2b` / `cc216e19-cf21-42bc-86de-1a550bc01e45`. Plan `docs/superpowers/plans/2026-12-26-signal-shell-fidelity-fix.md`; spec addendum in `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md`.

## 2026-12-26 — Deploy audit remediation

- **Request gist:** owner replied «деплой» after local audit remediation and review.
- **Outcome:** took and round-trip verified pre-deploy encrypted backup `nexter-2026-12-25T22-52-19-000Z.dump.enc`; opened PR #417, fixed CI findings (`79b399c` cross-owner fixture cleanup, `47043a7` default cobalt tokens), CI run `51865806548` all 29 steps green incl. Playwright 39/39; squash-merged to `main` as `87c303c`, Railway deployment `55b02464-c97d-456b-98a5-5e4e35a21fbc` SUCCESS; production verification and docs closeout recorded.

## 2026-12-26 — Signal / Health audit remediation

- **Request gist:** owner asked to scan the project and compare the integrated Signal design against the local mock, verify Health backend/UI and new API + migration `0067`, produce a detailed report; then «все эти проблемы нужно решить, подготовь план и давай задание команде на исправление» and insisted on using the existing team sessions.
- **Interpretation:** audit findings with real defects/gaps are fixed locally on `fix/signal-audit-remediation`; items superseded by current AGENTS/ADR/mock code are documented as locked decisions (no restore of removed themes, `/health` HTML redirect already works, drawers/lock button kept). Use team `Backend`, `Frontend`, `Review` in shared worktree; every change verified by lead with tests/build; no deploy.
- **Outcome:** plan `docs/superpowers/plans/2026-12-25-signal-audit-remediation.md`; branch commit `3e2e6ec` (135 files, no migration). Contracts/API health/timezone/precision/guards/stats/equity ranges/today expense; Health UI and lazy chunk; Dashboard/Trading/Finance/Settings/Auth/CSS fixes; review PASS WITH CHANGES and follow-ups fixed. Full gates green locally (web 113/594, API 77/409+222 skipped, contracts 73; format/lint/typecheck/build); Playwright pending. Production remains `b442ca18-013c-48ae-a914-6937a8ec9636` (`d2f89b4`).

## 2026-12-25 — Airy Signal literal mock correction (owner feedback round 2)

- **Request gist:** owner compared production (after PR #415) with the local Airy Signal mock already refined over several days and rejected the deployed version: «так на других страницах нечто похожее, не братан, давай делай как было изначально в локалке, я ее несколько дней правил с тобой чтобы ты мне выкатил это старое говно? Давай исправляй».
- **Interpretation:** stop adapting/approximating; replace every visible page with a literal port of `design-preview/ui-v3/airy-signal/*` markup and styles (`.fa-*`, `.fin-*`, `.ws-*`, `.fa-pill`, `.fa-tabs`, etc.), delete invented CSS, keep real API data/mutations/audit, Russian copy, Studio/Health/backend untouched, rebuild/verify E2E and redeploy with a fresh production backup.
- **Outcome:** literal port implemented on `fix/signal-mock-fidelity`; web 107/536 tests and full workspace tests green; format/lint/typecheck/build green; Playwright 38/38 on final build across split run; fresh backup verified. PR #416 passed CI and merged as `d2f89b4`; Railway deployment `b442ca18-013c-48ae-a914-6937a8ec9636` SUCCESS, production serves `assets/index-e5Z1XPh-.js` / `assets/index-IbdFCAfU.css` byte-identical to local tested build with `/health`/`/ready`/flags/deep-link checks green. See changelog and spec.

## 2026-12-25 — Airy Signal page-level redesign (owner feedback round)

- **Request gist:** after the first Signal + Health rollout the owner rejected the result as visually unchanged («дизайн ... практически остаётся прежним») and clarified that porting the approved Airy Signal mock to every page was implied from the start: «Да, переверстывай и деплой, я это подразумевал и изначально».
- **Interpretation:** keep Studio, Health and backend/DB intact; redesign every visible page below the shell (Dashboard, all Trading tabs + drawers, Finance, Workspace, Settings, Auth) to the approved mock with scoped Signal CSS/tokens, real API data/mutations and Russian copy; verify light/dark/390 and the full acceptance suite; take a fresh encrypted production backup, then merge and deploy autonomously.
- **Outcome:** parallel feature work landed as `57563ac`, `a1c81e6`, `6ec573b`, `e66f96f`, `07f5551`, `de474db`, `cc7ed4b`, `df52c00`, `1bba256`, `e544817`, `983506a`, `fd61c82`; PR #415 CI green, squash-merged as `8f7f346`; Railway deployment `db8f53a3-9932-44f4-9016-8558fa5583bb` verified (`assets/index-JPHDg5tY.js` / `assets/index-DrVblT5c.css`, 68 migrations unchanged); Playwright 38/38 locally and CI; backup `nexter-2026-12-25T14-10-21-000Z.dump.enc`. Recorded in `docs/context/changelog.md`, `docs/context/current-state.md`, `docs/context/development-log.md`, `docs/decisions.md`, `docs/superpowers/specs/2026-12-25-signal-page-redesign-design.md`.

## 2026-12-25 — Integrate Airy Signal + Health section (autonomous rollout)

- **Request gist:** owner approved integrating the Airy Signal template into the real app on a separate branch, keeping only Studio + Signal (Signal White/Dark) and removing other themes as clutter; add the new «Здоровье» section with real pages/data. Owner delegated autonomous staged deploys without waiting for approval, emphasized never losing or lobotomizing production data, allowed backend/DB changes, accepted that the first rollout may have bugs fixed later, and required Review before calling work done.
- **Interpretation:** real integration on `feat/signal-integration` over `origin/main` `1cbb3cc`; Signal default with migrated stored themes and Studio preserved; Health as flag-gated owner-scoped module behind additive migration `0067_health_section`; pre-deploy encrypted backup + restore verification; independent review with High findings fixed before merge; production `HEALTH_ENABLED=true`.
- **Outcome:** PR #414 (Signal theme/shell, Health backend/frontend, tests, docs) passed review and CI (Playwright 38/38), was squash-merged to `main` as `b4e721e`, and deployed as Railway `54780a0c-aca9-4b4c-8a18-895fe78cfc59` with 68 migrations and bundle `assets/index-BxV5r-5n.js` / `assets/index-B3YBn2kx.css`; backup `nexter-2026-12-24T23-56-06-950Z.dump.enc` was restore-verified and production baseline counts/sums stayed unchanged. Details in `docs/context/changelog.md`, `current-state.md`, `development-log.md`, ADR 0114/0115 and plan `docs/superpowers/plans/2026-12-25-signal-health-integration.md`.

## 2026-12-20 — Sandbox V2 report: return mechanism to runs list

- **Request gist (with production screenshot):** "я зашел в сводку прогона, но не могу выйти в список прогонов. Сделай какой-то механизм возврата."
- **Outcome:** added visible `‹ К журналу` ghost button at the start of the completed report tab bar (`onBack` → journal), keeping footer «Готово»; tests cover visibility and mobile click returning to `Журнал экспериментов`. Local commits `927d84b` + docs `4dfa25b`; verified locally (web 500/105 tests, web typecheck/build, Playwright `sandbox-v2` 1/1, e2e typecheck, ESLint/Prettier). After owner command "деплой": pre-deploy encrypted backup `nexter-2026-12-20T14-15-26-000Z.dump.enc` round-trip verified, deployed `0effa325-87c6-43d4-8bc3-9e7c0e790f12` (`SUCCESS`, created `2026-12-20T14:16:41.988Z`), production bundle `assets/index-CRPkERX0.js` / `assets/index-Cuw2FBGL.css`, JS marker `sandbox-v2-report-back` + `К журналу` verified in production; rollback `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` (`959b9ac`).

## 2026-12-20 — Sandbox V2 report design approved and deployed

- **Request gist:** after reviewing the third iteration of the report overview preview, owner approved: "По дизайну песочницы - ок, последний вариант устраивает более-менее, давай в продакшн его."
- **Outcome:** backed up production (`nexter-2026-12-20T13-35-59-000Z.dump.enc`, round-trip verified), pushed commits `34ab9af`, `ae92c43`, `f61847e`, `5010e95`, `959b9ac` to `origin/main`, Railway deployment `7ae671f2-dfe7-4801-a1d9-f2d9bf1e5b48` reached `SUCCESS` (created `2026-12-20T13:37:33.820Z`), production bundle `assets/index-BMsE2_5K.js` / `assets/index-Bbq6yNjj.css`, verified `/health`/`/ready` 200, `/ui-config.js` no-store true, 17 routes 200, unauth APIs 401, migrations 67, report-polish JS/CSS markers present and old metrics/nav classes absent. Rollback target `141be0c3-90cd-4fa2-8b64-3cf29b221137` (`09f1f22`) or UI 2.0 toggle off / `UI_V2_ENABLED=false`. Plan `docs/superpowers/plans/2026-12-20-sandbox-v2-report-tabs.md`.

## 2026-12-20 — Owner instruction: journals on every iteration (Context Pool discipline)

- **Request gist:** "не забывай об этом, пометь себе, что при каждой итерации изменений нужно вносить записи в журналы, чтобы при сжатии контекста или смене агента он знал об этом всем и мне не приходилось заново ему рассказывать."
- **Outcome:** made explicit and mandatory in `AGENTS.md` (Context Pool section) and `docs/context/README.md` ("Iteration closeout — mandatory" 9-point checklist); added "How to continue right now (fresh-agent handoff)" block to `docs/context/current-state.md` with local commits, preview path, deploy-next steps and rollback target; recorded the instruction in `development-log.md`/`decisions.md`; verified `index.json` (`currentBatch`/`localFollowUp`) and stale context entries were already synced in `5010e95`. Docs-only local commit; no production changes.

## 2026-12-20 — Sandbox V2 report feedback round 3: no blue stripe, clean UI-kit hero, tidy metrics panel

- **Request gist:** (1) why is there some blue stripe; (2) hero UI is bad; (3) metrics are a chaotic enumeration of parameters — make more compact and beautiful; why are screenshots in the old design style when we work under the new UI Kit?
- **Outcome:** removed hero accent stripe/gradient and rebuilt hero as clean UI-kit card with tinted summary panel + surface-2 chart panel; replaced 8-cell stats ribbon with one hierarchy panel (4 headline metrics 21px + 4 secondary compact rows on surface-2, hairline grid, shared Card/Badge, 11px+ text); screenshots now captured with Studio + UI 2.0 at 1920×1080 matching the owner's workspace (390 mobile). Verified locally: web 500/105 tests, web typecheck/build, Playwright `sandbox-v2` 1/1, e2e typecheck, ESLint/Prettier. Preview `design-preview/sandbox-lab/shots/report-followup/index.html` (untracked). Not pushed/deployed.

## 2026-12-20 — Sandbox V2 report feedback round 2: compact hero + wide metrics board + UI polish

- **Request gist (with screenshot marks):** (1) section 1 tabs — good, likes it; (2) section 2 — chart and info on the left take too much space, make more compact; (3) section 3 — metric cards are oversized/redundant, make one wide block with parameters; overall add a bit of UI because it feels flat and poor.
- **Outcome:** compact hero (narrower left column, 27px return, 100px chart, layered gradient + accent line, three hero fact tiles), single wide `Показатели прогона` board with 8 compact icon cells in a hairline grid (8-in-a-row at ≥1400px, 4 below, 2 on mobile), glyph icon tiles in «По токенам» / «По стратегии» / «Заметка и вердикт», equal-height cards retained. Verified locally: web 500/105 tests, web typecheck/build, Playwright `sandbox-v2` 1/1, ESLint/Prettier. Preview `design-preview/sandbox-lab/shots/report-followup/index.html` (untracked). Not pushed/deployed — awaiting owner review.

## 2026-12-20 — Sandbox V2 report feedback: header tabs + equal-height cards

- **Request gist:** owner sent a screenshot of the deployed Sandbox report with three marks: (1) section 1 — run name and breadcrumb «Журнал» are out of place and must be replaced by section-switching tabs (currently the left sidebar, section 2); (2) remove the sidebar menu; (3) section 3 — the two side-by-side blocks must not have different heights. Implement locally first, review, then deploy.
- **Outcome:** completed report header now uses shared UI Kit `Tabs` with section icons/counts and unchanged right-side actions; sidebar removed; content full-width; non-completed states keep compact header with back/name; `.sandbox-v2-two-col` stretches both cards to equal height. Local verification: web typecheck/build, sandbox suite 21 files / 125 tests, Playwright `sandbox-v2` 1/1, ESLint/Prettier, e2e typecheck. Plan `docs/superpowers/plans/2026-12-20-sandbox-v2-report-tabs.md`; preview `design-preview/sandbox-lab/shots/report-followup/index.html` (untracked). Not pushed/deployed — awaiting owner approval.

## 2026-12-20 — Sandbox concepts → Variant B integration; Dashboard concepts undecided

- **Request gist:** phase 1 — build local UI concepts for the Sandbox (`Песочница`) under UI Kit 2.0, present them locally, and after the owner picks one, integrate it into the product per UI Kit 2.0. Phase 2 (separate) — design 3–4 local-only Dashboard concepts and present for decision, no product changes until the owner chooses.
- **Sandbox decision:** after reviewing four local concepts in `design-preview/sandbox-lab/index.html` (untracked), owner approved **Variant B «Эксперимент»** ("вариант B - эксперимент... внедряй").
- **Outcome:** implemented `SandboxV2Page` + `sandbox-v2.css` under UI 2.0 only (journal landing, 4-step wizard, full report with 7 sections, action chart/decisions, strategies library/preset editor, token universe), reusable helpers/tests and route-mocked Playwright `sandbox-v2.spec.ts`; legacy sandbox untouched; no API/schema/accounting/report-hash changes. Plan `docs/superpowers/plans/2026-12-20-sandbox-experiment-v2.md`; summary in `development-log.md`, `decisions.md`. After review fixes and explicit owner deploy approval ("деплай"), backed up and deployed as `141be0c3-90cd-4fa2-8b64-3cf29b221137` (`SUCCESS`, created `2026-12-20T06:25:04.353Z`, commits `6f62a08` + `09f1f22`), bundle `assets/index-DJa7X_aT.js` / `assets/index-CY0Ri7WC.css`, backup `nexter-2026-12-20T06-24-05-000Z.dump.enc`, rollback `bc446939-a61a-4fec-800f-e35901dff9a6`.
- **Dashboard:** four local-only concepts (`A «Центр»`, `B «Брифинг»`, `C «Кокпит»`, `D «Поток»`) built in `design-preview/dashboard-lab/index.html` with 20 screenshots in `design-preview/dashboard-lab/shots/`; recommendation A base + B insight strip + D activity feed. Owner replied "Я еще подумаю" — no dashboard product changes.

## 2026-12-20 — Robot modals concepts + manual-trading footer

- **Request gist:** build 2–3 local robot detail/edit modal concepts with polished inputs, switches, lists and convenient editing architecture; first present concepts locally, then implement the second item: redesign the crowded manual-trading footer (`Капитал … % к пополнению Пополнено …`) with better layout/separators/icons.
- **Owner decision:** after reviewing A «Диспетчерская», B «Центр управления», C «Bento-пульт», owner chose Variant A: "Вариант диспетчерская - шикарен, остальные тоже, но уже излишни. Одобряю, внедряй".
- **Outcome:** implemented approved Variant A detail/edit sheets + grouped capital strip footer, verified, backed up, deployed `73f5e8a` / `bc446939-a61a-4fec-800f-e35901dff9a6` (`SUCCESS`, created `2026-12-19T21:57:25.009Z`), bundle `assets/index-CYB9ygTS.js` / `assets/index-C9iz_4J4.css`, rollback `48cae2d7-c6ab-4751-bad0-b00d51ae113a`; plan `docs/superpowers/plans/2026-12-20-robot-modal-dispatcher.md`; local mockup stays untracked in `design-preview/robot-modals/index.html`.

## 2026-12-19 — Market tiles: remove scale, top 7

- **Request gist:** owner called the 24h scale in token tile cards nonsense ("полная ерунда") and asked to remove it completely and show top 7 tokens.
- **Outcome:** scale component/CSS/tests removed; market today now top 7 (`Топ-7 из Избранного`) with 7-column desktop grid; deployed `c19a299` / `48cae2d7-c6ab-4751-bad0-b00d51ae113a` (`SUCCESS`, created `2026-12-19T20:25:47.573Z`), bundle `assets/index-kC2xx0S8.js` / `assets/index-BHPsVjP1.css`, rollback `0a32b0e5-84da-4012-a564-d7e077e766bb`; plan `docs/superpowers/plans/2026-12-19-trading-overview-top7.md`.

## 2026-12-19 — Overview polish feedback + Orders/Tokens still slow

- **Request gist:** owner liked improvements but flagged: Orders/Tokens tabs still not fast; market tile charts look wrong; what does manual `Пополнено` green bar show; `Забыть` switch glued to buy button; remove `Токен`/`PL` column labels in positions header; columns in positions/orders too spread and must align with parent block; return per-order scale from old design.
- **Outcome:** implemented all UI fixes and further performance work (idle prefetch, backend batch history query, cached Intl formatters, shared freshness clock, memoized rows, content-visibility, lighter charts). Deployed as `2cbf78a` / `0a32b0e5-84da-4012-a564-d7e077e766bb` (`SUCCESS`, created `2026-12-19T20:00:46.658Z`), bundle `assets/index-PNZIbhyy.js` / `assets/index-DooSwnWA.css`, rollback `5cc71ca3-9858-410e-8eaa-d45c2867f04b`; plan `docs/superpowers/plans/2026-12-19-overview-feedback-and-list-perf.md`.

## 2026-12-19 — Trading performance (second item after Overview)

- **Request gist:** earlier owner asked to finish the Overview redesign first, then measure and improve app performance, especially switching tabs/sub-tabs in Trading; "второй пункт сделаешь, когда выполнишь целиком первый". First item completed and deployed (`9a10470` / `6e7f9504…`), then profiling started.
- **Outcome:** removed 1 s overlay minimum, cached `/auth/me` per navigation, removed page wrapper replay, prefetched Trading tab data/chunk on intent, fixed Tokens double fetch and eager reports query, disabled Statistics chart animations, memoized watchlist search/sort. Measured 1243 ms -> ~298 ms median top-level transitions (cached revisits 209–332 ms, 0 API requests). Deployed as `9f40979` / `5cc71ca3-9858-410e-8eaa-d45c2867f04b` (`SUCCESS`, created `2026-12-19T18:04:26.507Z`), bundle `assets/index-PrTWxvTz.js` / `assets/index-CXnYzcjM.css`, rollback target `6e7f9504-041e-4484-9853-5e10d00c96e6`; plan `docs/superpowers/plans/2026-12-19-trading-navigation-performance.md`.

## 2026-12-19 — Trading Overview hybrid D refinement

- **Request gist:** after reviewing four local Overview concepts, owner chose hybrid D (market tape + manual/auto bento cards + positions table) and rejected two details: the scale above the manual-trading metrics looked ugly relative to the main value, and the automatic-trading card was too cluttered. After the revised local hybrid (inline PL percent pill, hairline metric strip, simplified bots card with budget bar/four metrics/footer facts) owner approved: "супер, давай попробуем интегрировать, этот вариант мне нравится". Performance work remains deferred until Overview integration is fully complete.
- **Interpretation:** implement the approved hybrid D in UI 2.0 `/trading` Overview only using real data/drawers and UI Kit tokens; update unit/Playwright coverage, verify, backup, deploy, then move to performance measurement as the next task.
- **Outcome:** implemented, verified and deployed as `9a10470` / `6e7f9504-041e-4484-9853-5e10d00c96e6` (SUCCESS, created `2026-12-19T17:08:27.357Z`), bundle `assets/index-m8Dlwg6r.js` / `assets/index-CXnYzcjM.css`, 67 migrations unchanged, rollback target `025e27c3-948c-41dc-880c-4a389e656a87`. Details in `development-log.md`, `changelog.md`, spec Hybrid D section, architecture memory; local mockup remains untracked in `design-preview/trading-overview-v2/index.html`.

## 2026-12-19 — Owner batch 2: Overview/Finance cleanup, forget positions, capital accounts, modal concepts

- **Request gist:** (1) style the ugly native asset dropdown in the Journal manual-operation modal like other app lists; (2) let the owner "forget" a delisted token (POP) bag so it disappears from Overview positions/active stats while staying in accounting statistics — add an `Активные` filter (default, all except forgotten) and a `Забыть` toggle before `Купить`/`Продать` in `Позиции и ордера`, with `Все` showing everything; (3) remove duplicate top capital strip in Overview; (4) redesign the Journal entry modal opened by clicking an existing operation; (5) remove «Последние операции» from Overview. Finance: (1) add Settings → Capital block listing accounts with enable/disable switches controlling which accounts form «Чистый капитал»/«Активы»; (2) remove «Новая операция» button from Finance (overview uses Доход/Расход/Перевод) and other Finance tabs; (3) remove the FX rates note under quick buttons and vertically center them; (4) remove bottom totals block in Overview accounts card; (5) remove Journal top stats strip; (6) remove Journal bottom note; (7) remove Accounts top summary block; (8) design polished UI-kit modal concepts for Finance operations/accounts/credits/categories, show locally and let owner choose. Owner then approved the concepts and delegated all further confirmations while away.
- **Decisions (owner delegated):** chose approved Variant A «Воздушный лист» for all Finance modals; server-side persistence with additive migration `0066` + ADR 0113; forgotten token hides current open groups, new buys appear again; hidden rows visible only in `Все`; capital accounts default included, archived hidden, excluded accounts stay in operations/journal/statistics.
- **Outcome:** spec `docs/superpowers/specs/2026-12-19-owner-ui-finance-batch-design.md`, plan `docs/superpowers/plans/2026-12-19-owner-ui-finance-batch.md`, local mockups in untracked `design-preview/finance-modals/index.html`; implementation/deploy recorded in `changelog.md`, `current-state.md`, `development-log.md`, `AGENTS.md`.

## 2026-12-19 — UI Kit finalization + Context Pool

- **Request gist:** finish the UI Kit 2.0 modernization: all Trading tabs on one shared layout; apply screenshot-requested Overview cleanup (remove abstract quick Buy/Close from command strip and give the space to `В работе`; remove bot rows from «Автоматическая торговля»; remove `Журнал` link from positions header; Market Today top 6 `Топ-6 из Избранного`); make Notes/Tasks fields borderless everywhere (Workspace + Dashboard, including hover/focus); replace Tokens row `Купить` pill with compact plus icon button like Market Today (UI 2.0); produce a clean, usable Journal `Новая операция` modal; finish UI 2.0 for remaining pages (Robots, Sandbox, Dashboard, other excluded routes; Auth scene stays separate); create a structured Context Pool (change log, development log, prompt log, plans index, architecture/current-state/known-issues memory) and update docs/AGENTS; keep legacy untouched; no schema/migrations; don't commit `design-preview/`.
- **Interpretation & plan:** `docs/superpowers/plans/2026-12-19-ui-kit-finalization-and-context-pool.md`; UI 2.0 scope extended to `/dashboard`, `/import`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`; shared `TradingSectionLayout`; Context Pool in `docs/context/`.
- **Outcome:** implementation verified locally and deployed following pre-deploy backup; see `development-log.md` (2026-12-19), `changelog.md`, `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md` finalization section, `AGENTS.md`, `docs/decisions.md`.

## 2026-12-18/19 — Trading Overview follow-ups (screenshots) and ZEC sell failure

- **Request gist:** after the command-center deploy, fix Overview indentation to match Tokens and compact the market header (screenshot review). Separately, owner could not sell part of ZEC; fix first-time ERC-20 swap approval failure.
- **Outcome:** indent parity deployed `fcee0e9` / `4d5c8bc2…`; ZEC fix deployed `d2ef8d8` / `36bfbed6…` with ADR 0112; see `changelog.md`, `docs/decisions.md`, plans `2026-12-18-ui-v2-trading-overview-command-center.md` and `2026-12-19-swap-first-time-approval-fix.md`.

## 2026-12-18 — UI 2.0 Trading Overview command center

- **Request gist:** build the Trading Overview as the approved concept A command center in UI 2.0 only (command strip, manual/automated/market summary cards, positions/orders, recent operations), using real data and preserving legacy/Studio/Financial views.
- **Outcome:** deployed `fb6cfc8` / `671ebd84…`; plan `docs/superpowers/plans/2026-12-18-ui-v2-trading-overview-command-center.md`; spec `docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`; local mockup `design-preview/trading-overview/` untracked.

## 2026-12-17 — UI 2.0 rollout stages + Finance redesign

- **Request gist:** roll out the optimized UI Kit 2.0 (Stage 0 foundation with kill switch, Stage 1 Settings/Workspace, Stage 2 Trading/Finance, Stage 2B trade drawers), keep legacy one-click rollback, later switch top section navigation to underline tabs and remove accidental Finance control typography resets; Finance redesign with four tabs and statistics before that.
- **Outcome:** Stage 0 `535f309`, Stage 1 `ab27217`, Stage 2 `8a3cebb`, tabs `caf8c84`, Stage 2B `fe75d0c`; Finance redesign `6c43925`/`6cb38c6`; specs `2026-12-17-ui-v2-rollout-design.md`, `2026-12-17-finance-redesign-design.md`, plans `2026-12-17-ui-v2-stage-*.md`; details in `changelog.md` and `docs/decisions.md`.

## 2026-12-14…16 — Order/Journals modal redesign, statistics cockpit, filter tabs, auth scene

- **Request gist:** unify order/journal modals into an exchange-style drawer; fix modal toggle/token icon/amount display issues; build `/trading/statistics` cockpit; unify filter tabs and closed-only Orders; redesign auth scene with morphing logo; polish statistics typography and app-lock scene.
- **Outcome:** `61fe043` → `1a5fdc7`, `2c6a736`, `3c83e35`, `c4d3abd`, `9a68813`; specs and plans in `docs/superpowers/`, ADRs 0101–0110, changelog summary.

## Earlier (2026-11 … 2026-12-13)

Historical owner prompts covered phases 1–5, manual finance/import, tasks/notes/files/workspace redesign, templates/financial/Studio experiments, robots UX, Sandbox factory live cleanup (ADR 0098), and AI trading removal (ADR 0090). Outcomes are recorded in `AGENTS.md` history, `docs/decisions.md`, `docs/phase-*-report.md` and `docs/superpowers/`.
