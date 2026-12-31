---
id: ADR-0119
type: adr
number: 0119
slug: app-lock-design-slot
title: 'Additive AppLock slot in the design module contract (Signal Lab Feather unlock/setup)'
status: accepted
date: 2026-12-31
owner: analyst-architect
supersedes: []
supersededBy: []
tags: [frontend, design-platform, app-lock]
source: docs/work/specs/2026-12-31-auth-v2-feather-design.md
---

# ADR 0119 — Additive AppLock slot in the design module contract

## Status

accepted — 2026-12-31 (amends ADR 0117 additively). Принято для реализации T-042 «Auth V2 · Feather»
(ветка `feat/T-042-auth-feather`, только Signal Lab; spec
`docs/work/specs/2026-12-31-auth-v2-feather-design.md`, план
`docs/work/plans/2026-12-31-auth-v2-feather.md`). На 2026-12-31 решение принято (Task 0) и реализовано в ветке
`feat/T-042-auth-feather` (коммиты `dc623a8..139cc88`, 8 шт.); **QA PASS** (круг 2 на `139cc88`, 0 Critical/High;
`docs/state/handoffs/2026-12-31-T-042-review.md`), документация `in_review` (`deployed: null`); production остаётся
на T-041 (`8ad2230` / deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3`, 69 миграций / 88 таблиц). T-042 не в
production до отдельного deploy (Task 8); evidence деплоя — после релиза.

## Context

ADR 0117 defines optional design packs with `Shell`, `AuthLayout`, `screens` and `Settings`. The local PIN
lock (`app-lock`) is rendered by `LockProvider` inside `root-layout.tsx`, outside any route, so `DesignScreen`
cannot override it: `resolveDesignScreenId` is path-based and the overlay has no path. Signal's legacy lock UI
(`LockShell`, aurora/orbit, `.auth-page--lock`) lives in `lib/app-lock.tsx` and must stay intact as the built-in
fallback. Signal Lab (T-042) needs its own Feather unlock and PIN-setup screens without changing Signal, without
`useDesign()`/`data-design` conditions in `lib`, and without importing `designs/signal-lab/*` from core.

## Decision

1. Extend the design module contract with an optional, additive slot:
   `DesignModule.AppLock?: ComponentType<DesignAppLockProps>`, `DesignAppLockProps = { view: 'unlock' | 'setup' }`.
   Packs that omit it (Signal) keep the legacy lock UI.
2. Move overlay rendering from `LockProvider` to the composition root (`app/root-layout.tsx`, `AppLockHost`):
   when `setupOpen`/`locked`, render `design.module.AppLock` if present, otherwise the legacy
   `LegacyAppLock` from `lib/app-lock.tsx` (same DOM/classes/labels as before).
3. Split app-lock infrastructure without behavior change: `lib/app-lock-state.tsx` (state/context/actions:
   `locked, hasPin, setupOpen, lock, openSetup, closeSetup, removePin, resetPin, clearLocked, verifyPin,
savePin, resetPinAndLogout`) and `lib/app-lock.tsx` (legacy Signal presentation `LegacyAppLock`; re-exports
   `LockProvider`/`useAppLock`). `lib/app-lock.tsx` keeps the existing allowlisted `form-helpers` import.
4. Design packs implementing `AppLock` read actions from `useAppLock()` (public core hook); PIN crypto
   (`app-lock-crypto.ts`), storage keys, cooldown and logout semantics stay in core.

## Alternatives considered

- CSS-only restyle of the legacy overlay — rejected: no dots mask, keypad, success view, inline confirm.
- `data-design`/`useDesign()` checks inside `lib/app-lock` — rejected: core would depend on design ids.
- Synthetic screen ids (`lock.unlock`/`lock.setup`) in `screens` — rejected: bends ADR 0117's pathname-based
  screen model; lock is an overlay, not a route.
- Rendering the overlay from `SignalLabShell` — rejected: fragile across auth routes/reload-locked state and
  duplicates provider responsibilities.

## Consequences

- Additive, optional contract change; existing packs and tests (Signal) are unaffected. Fallback is explicit:
  no `AppLock` → legacy UI. `DesignModule` gets one more optional component; `screens.ts`/routes unchanged.
- Core owns state/crypto/logout; designs own presentation only, consistent with ADR 0117. Future designs can
  style the lock overlay through the same contract.
- No DB/schema/API/contracts (`@nexter/contracts`) changes; no migrations or new environment variables.
- Tests: `auth.spec.ts`/`logo.spec.ts`/`auth-scene.spec.ts` prove Signal legacy lock unchanged; new
  `auth-v2-lock.spec.ts` proves Signal Lab Feather lock via `AppLock`. `provider.test.tsx` stays compatible.

## Migration / rollout / rollback

- No DB/schema/API changes; no migrations. Feature lives in `designs/signal-lab/index.tsx` (`AppLock`) and is
  inert for Signal. Rollback: remove `AppLock`/auth screens from the signal-lab pack (`git revert`), or switch
  to Signal (`?nexter-design=signal`); production rollback via previous deployment/image (T-041).
- Rollout: T-042 branch `feat/T-042-auth-feather` from `main` after T-041; after QA PASS, docs and explicit
  owner approval (already given) — backup, rollback target and deploy by Lead/`platform-security`.

## Evidence

- Spec: `docs/work/specs/2026-12-31-auth-v2-feather-design.md`; plan:
  `docs/work/plans/2026-12-31-auth-v2-feather.md`; task card: `docs/state/tasks/T-042-auth-v2-feather.md`.
- Prototype (gitignored): `Backups/design-preview/auth-v2/concept-c.{html,css}`, `README.md`, `shots/c-*.png`.
- Tests (implemented, QA PASS): `apps/e2e/tests/auth-v2-lock.spec.ts` (3, DB-backed), `auth-v2.spec.ts` (1),
  `auth-v2-fallback.spec.ts` (6), `auth.spec.ts`/`logo.spec.ts`/`auth-scene.spec.ts` (без изменений ожиданий),
  `designs/signal-lab/auth/{feather-model.test.ts,feather-ui.test.tsx}`; handoff
  `docs/state/handoffs/2026-12-31-T-042.md`.
