> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Sandbox UI 2.0 — Variant B «Эксперимент» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) to implement task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Ship the owner-approved Variant B «Эксперимент» architecture for the paper Sandbox under UI 2.0: journal-first landing, 4-step replay wizard, full-page report with section navigation, full-page strategies library and token universe.

**Architecture:** A new UI-2.0-only feature branch (`SandboxV2Page`) rendered from `TradingPage` when `ui2 && tab === 'sandbox'` inside the shared `TradingSectionLayout`. Legacy `SandboxPage` (UI 2.0 off) stays untouched. Reuses existing sandbox API/hooks/helpers and contracts; no backend/schema/accounting changes. All controls use shared UI Kit primitives (`Button`, `Input`, `Select`, `Textarea`, `Switch`, `SegmentedControl`, `FilterTabs`, `Drawer`, `Badge`, `Card`, `ConfirmProvider`).

**Tech Stack:** React 19, TanStack Query, TanStack Router, Tailwind + UI 2.0 tokens in `apps/web/src/ui-v2.css`, Zod contracts, Vitest (static markup tests), Playwright.

**Spec:** `design-preview/sandbox-lab/index.html` (Variant B) + owner approval in chat 2026-12-20.

## Global Constraints

- Paper only, `historical-paper`; no live/real money, no orders, no AI trading.
- No API/schema/accounting changes; report hashes and engine rules untouched.
- Legacy UI untouched when UI 2.0 is off (`ui2` off still renders `SandboxPage`).
- UI copy Russian; identifiers/comments English; money never JS floats for new derived money (use `Decimal`).
- All controls follow `docs/context/ui-kit-rules.md`; no hand-made switches, tokens only via `--nx-*`.
- Long journals paginate 20 rows + «Ещё».
- `design-preview/` stays untracked; do not commit it.
- Tests, typecheck, lint, build green before done.

## File Structure

- `apps/web/src/features/sandbox/sandbox-v2-helpers.ts` — pure journal filters/counts/KPIs, repeat/preset form mapping, verdict labels, parameter formatting.
- `apps/web/src/features/sandbox/sandbox-v2-hooks.ts` — thin `useSandboxStrategies` wrapper (`fetchBotStrategies`).
- `apps/web/src/features/sandbox/sandbox-v2-ui.tsx` — shared UI pieces (param fields, token chip/monogram, area chart, state icons, notices).
- `apps/web/src/features/sandbox/sandbox-v2-journal.tsx` — journal landing screen.
- `apps/web/src/features/sandbox/sandbox-v2-wizard.tsx` — 4-step wizard + passport summary + strategy guide drawer.
- `apps/web/src/features/sandbox/sandbox-v2-tokens.tsx` — full-page token universe / coverage screen.
- `apps/web/src/features/sandbox/sandbox-v2-presets.tsx` — full-page strategies library + preset editor drawer.
- `apps/web/src/features/sandbox/sandbox-v2-chart.tsx` — action chart + all-decisions drawer with filters/search/pagination.
- `apps/web/src/features/sandbox/sandbox-v2-report.tsx` — full-page replay report with left section navigation, overview, trades/intents/counterfactuals journals, config, note/verdict drawer, downloads and save-to-files.
- `apps/web/src/features/sandbox/sandbox-v2-page.tsx` — orchestrator (`journal | wizard | report | tokens | library`), status gating, flash notices, wizard state preserving tokens detour.
- `apps/web/src/features/sandbox/sandbox-v2.css` — scoped styles imported by `ui-v2.css` (or appended) under `html[data-ui='v2'][data-ui-scope='trading-finance'] .sandbox-v2...`.
- `apps/web/src/features/trading/trading-page.tsx` — route UI 2.0 sandbox tab to `SandboxV2Page`.
- Tests: `sandbox-v2-helpers.test.ts`, `sandbox-v2-journal.test.tsx`, `sandbox-v2-wizard.test.tsx`, `sandbox-v2-report.test.tsx`, `apps/e2e/tests/sandbox-v2.spec.ts`.

## Review Focus

- Partial-window confirmation with `allowPartial` must use the exact shortened window and pass `allowPartial: true` to create.
- Preflight pending/error/blocked must keep launch disabled; token gaps block; missing tokens show step 2.
- Repeat replay must copy frozen strategy params and editable settings so a rerun matches the original.
- Report download/save errors must show Russian error with retry; archived/cancelled states must never fetch/render partial report.
- Drawer portals must not break mobile overflow or dark theme; shared controls must stay UI Kit sizes/colors.

---

### Task 1: Pure helpers + tests

- [x] Write `sandbox-v2-helpers.test.ts` covering journal filters/counts/KPIs, sorting/search, repeat form mapping, preset mapping, verdict/section metadata.
- [x] Implement `sandbox-v2-helpers.ts`; extend `sandboxReplayCreatePayload` options with optional `presetId` (and test).
- [x] Run targeted Vitest.

### Task 2: Shared UI + journal

- [x] Build `sandbox-v2-ui.tsx` and `sandbox-v2-journal.tsx`; add `useSandboxStrategies` hook.
- [x] Static tests for journal states/filters/KPIs; run Vitest.
- [x] Add CSS foundations matching Variant B via `--nx-*` tokens.

### Task 3: Wizard + strategy guide + preset editor

- [x] Build `sandbox-v2-wizard.tsx` and `sandbox-v2-presets.tsx` (library + editor drawer), tokens screen.
- [x] Tests for wizard static steps, tokens screen, library/editor markup; run Vitest.

### Task 4: Report + action chart

- [x] Build `sandbox-v2-chart.tsx` and `sandbox-v2-report.tsx`: all 7 sections, note/verdict drawer, cancel/archive, downloads, save-to-files, pagination 20 + Ещё.
- [x] Static tests for completed/queued/failed report states and actions; run Vitest.

### Task 5: Page orchestration + routing + CSS polish

- [x] Build `sandbox-v2-page.tsx`; wire `TradingPage` ui2 sandbox branch; legacy untouched.
- [x] Full CSS for journal/wizard/report/tokens/library; dark + responsive; screenshots at 1440/390.

### Task 6: Verification, E2E, docs

- [x] Playwright `sandbox-v2.spec.ts` (UI2 journal → wizard → create → report → chart/decisions → note/verdict → tokens → library, mobile overflow) using route-mocked sandbox API for deterministic full flow.
- [x] Run web Vitest, typecheck, build, changed-path ESLint/Prettier; run legacy `sandbox-factory.spec.ts` + `ui-v2-remaining.spec.ts` + `trading-navigation-performance.spec.ts` + new spec.
- [x] Independent review via reviewer subagent; fix findings.
- [x] Update `docs/context/*`, `docs/decisions.md`, AGENTS current state; no commit of `design-preview/`.

---

## Verification evidence (local, pre-deploy)

- Web Vitest: **500 passed / 105 files** (includes new `sandbox-v2-*` suites: helpers, journal, wizard, report, library, tokens, plus `segmented-control.test.tsx` danger-tone coverage); targeted sandbox run **21 files / 125 tests**.
- Root workspace typecheck (all packages + API + web + e2e), web typecheck and e2e typecheck green; web build green (`assets/index-CTqnhgUW.js` 1,995,797 bytes / `assets/index-CLEB29JS.css` 539,431 bytes); changed-path ESLint/Prettier clean.
- Playwright (`nexter_test`, rebuilt web): `sandbox-v2.spec.ts` 1 (mocked API full flow incl. mobile 390 no horizontal overflow), `sandbox-factory.spec.ts` 1 (legacy), `trading-navigation-performance.spec.ts` 1, `ui-v2-remaining.spec.ts` 1, `phase5.spec.ts` 1, `mobile.spec.ts` 1 — all green.
- Screenshots reviewed: `sandbox-v2-shots/01-journal.png` … `15-mobile-report.png` (journal, library, tokens, wizard steps 1–4, preflight gap, partial confirm, queued report, completed report overview/chart/decisions, note drawer, mobile journal/report).
- No API/schema/ledger/engine/report-hash changes; 67 migrations unchanged.
- Commits `6f62a08` (code) + `09f1f22` (docs) pushed to `origin/main`.
- Pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-20T06-24-05-000Z.dump.enc` (120,999,032 bytes; plaintext 120,998,997 bytes; xz 29,543,464 bytes SHA-256 `598cc89096c1ac831c5b431322d6b969b3731c3fbb5a106d8b345141bfb23e04`; dump SHA-256 `0009a66b0f0e549cd1c95f89ed9fbf9d1db625fdd407205409d32fdc086f7e4e`; encrypted SHA-256 `16556b748f1f3ac73f8925c57b013ca5912c7e48c0d24a9946f8ccd1ab614053`; createdAt `2026-12-20T06:24:19.359Z`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).

## Deployment and production verification

- Railway deployment `141be0c3-90cd-4fa2-8b64-3cf29b221137` reached `SUCCESS` (created `2026-12-20T06:25:04.353Z`, commit `09f1f22`).
- Production bundle `assets/index-DJa7X_aT.js` (1,925,332 bytes) / `assets/index-CY0Ri7WC.css` (539,417 bytes), both 200 `Cache-Control: public, max-age=31536000, immutable`.
- `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` `true`; 17 checked routes 200; unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/portfolio/token-summaries`, `/api/v1/finance/summary` 401; migration count 67; assets 200 immutable.
- JS markers present: `sandbox-v2`, `Журнал экспериментов`, `Библиотека стратегий`, `Токены и покрытие истории`, `Готовые пресеты`, `Проверить и запустить`, `sandbox-v2-launch`, `sandbox-v2-report-layout`, `sandbox-v2-wizard`, `sandbox-v2-chart-marker-ring`, `К эксперименту`, `Повторить`, legacy `trading-section-layout`, `data-trading-content`, `toc-market-tape`, `robot-sheet`. CSS markers present: `sandbox-v2`, `sandbox-v2-kpis`, `sandbox-v2-report-layout`, `sandbox-v2-chart-marker-ring`, `sandbox-v2-verdict-segmented`, `--nx-primary`, `trading-finance`, `ui-segmented-option[data-tone=danger]`.
- Rollback target: `bc446939-a61a-4fec-800f-e35901dff9a6` (`73f5e8a`), or disable UI 2.0 / `UI_V2_ENABLED=false`. No schema/data rollback required.

## Independent review (2026-12-20) — PASS WITH CHANGES, all findings addressed

- **Critical:** none.
- **Important 1 — UI Kit 2.0 rules:** removed local overrides fighting shared `!important` button/select rules: favorite bookmark now uses shared `Button variant="ghost" className="p-0"` (kit 32×32) with `BookmarkIcon`; removed `.sandbox-v2-star-btn` sizing, `.sandbox-v2-verdict-select` 34px trigger overrides and `.sandbox-v2-launch-btn` 38px height; removed dead `h-8`/`h-9`/`text-xs` size classes from all kit buttons. Note-drawer verdict picker replaced the hand-built option buttons with shared `SegmentedControl` (`stretch` + danger tone for «Отклонён»): `SegmentedOption` gained optional `tone: 'danger'`, rendered as `data-tone="danger"` with a shared UI 2.0 danger active rule and a covered base rose active state; unit test added.
- **Important 2 — wizard validation routing:** added pure `sandboxV2ValidationStep(message)` (setting-label prefixes win over the token keyword, then tokens → step 2, name/capital/period → step 3, strategy → step 1, settings → step 4). Wizard `validationForStep` filters by owning step; submit jumps to the minimum owning step instead of substring heuristics. Tests cover «Экспозиция на токен» staying on step 4, plus real `validateSandboxReplayForm` outputs for invalid exposure and missing tokens.
- **Minor 3 — repeat preset link:** `sandboxV2RepeatPreset(detail, presets)` restores `{ id, name }` from `detail.presetId`; `SandboxV2Page` fetches presets (`includeArchived: true`) to resolve the preset name for the passport source row and clears the link on strategy/param edits as before. Helper unit test + E2E repeat assertion (passport shows preset name).
- **Minor 4 — decisions drawer search:** `.sandbox-v2-decisions .sandbox-v2-search` added to desktop 240px and ≤720px 100% rules (portalled Drawer has no `.sandbox-v2` ancestor).
- **Minor 5 — error/loading states:** wizard «Готовые пресеты» handles `presets.isError` with danger notice + retry; library shows strategies error with retry and promote/archive errors use danger notices (success notices auto-dismiss); tokens «Требуют внимания» no longer flags enabled tokens while coverage is missing/pending (only disabled tokens + coverage issues once loaded).
- **Minor 6 — download/save retry:** report tracks last failed download/save format, renders «Повторить» action in the danger notice, and clears opposite error/notice states on new attempts and successes.
- **Minor 7 — accessibility:** journal run card is a non-interactive `<article>` with mouse open plus an explicit keyboard-focusable chevron `<button>` labelled `Открыть прогон …`; chart markers render a shared focus-ring circle for every marker kind (`sandbox-v2-chart-marker-ring`, shown on `:focus-visible`), replacing the broken `circle:first-child` rule.
- **Minor 8 — tokens back label:** `SandboxV2Tokens` accepts `fromWizard`; back button reads «К эксперименту» when opened from wizard and «Журнал» otherwise; E2E updated.
- **Minor 9 — docs:** corrected current-state, decisions, development-log, AGENTS and plan wording to match the implemented UI (actual filter names `Все / Завершённые / В работе / Ошибки / Избранные`, no journal-landing pagination, library lists owner presets only, preset prefill via «Готовые пресеты» cards).
- **Minor 10 — nits:** strategy kind badge in guide drawer is Russian («системная»/«пользовательская»); removed identical ternary branch in journal KPI sub; «Сбросить фильтры» resets the archive switch; removed duplicate `.sandbox-v2-drawer-form` rule; replaced vacuous E2E assertion with failed-run name visibility check; report `CopyableValue` only shows «Скопировано» after a successful clipboard write and shows an error tooltip otherwise.
