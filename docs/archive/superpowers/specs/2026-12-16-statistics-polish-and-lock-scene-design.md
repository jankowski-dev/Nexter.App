> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Statistics polish and app-lock scene — design and rollout

Date: 2026-12-16
Status: deployed (`3c83e35` / `cfb4daa7-0292-4a0f-91f9-0ab25080bfe9`)

## Owner feedback addressed

1. **Typography was too small.** The cockpit CSS was moved onto the main application scale: KPI labels `12px`, KPI values `clamp(19px, 2vw, 29px)`, card titles `16px`, card subtitles `12px`, strip values `14px`, table cells `12.5px`, table headers `10.5px`, chart ticks `12px` (Y-axis widened to 72px), tooltips `12–14px`, waterfall labels/values `13px / 12.5px` (`14px` total), record cards `13.5px`, quality labels `11.5–13.5px`, notes `12px`. The mobile KPI override keeps values readable at `clamp(19px, 5.2vw, 24px)`.
2. **Period tabs must match other pages.** Replaced the custom `.cs-period-pills` markup with the shared `SegmentedControl` (default variant, so Studio resolves to its lavender pill and classic light uses the standard emerald active state). The `Капитал / Накопленный PL` switch also uses `SegmentedControl` (`size="sm"`). `SegmentedOption` gained an optional `testId` field to keep period-switch tests stable. The date range and comparison note stay inline next to the control.
3. **App lock must match the new login.** `LockShell` now renders the auth scene classes (`auth-page auth-page--lock`): aurora/ribbons/stars backdrop, orbit rings, halo and continuous `NexterLogo` on the left, and a light glass `.auth-panel` on the right with the `NEXTER` brand mark, centered heading, `FormError`, shared `Input` fields and gradient primary CTA. `UnlockScreen` and `SetupScreen` use the same layout; the unlock code auto-submits at 6 digits, keeps the cooldown counter, error alert, reset/logout confirmation and dialog semantics, and adds a visible `Разблокировать` CTA and `••••••` placeholder. On mobile the scene stacks the logo above the panel; `AuthBackdrop`, `AuthOrbit` and `BrandMark` are exported from `auth-layout.tsx` for reuse.
4. **Period bar must not stick.** `.cs-period-bar` is a plain flex row in normal page flow — no `position: sticky`, background, border, shadow or blur.

## Verification

- Web tests: `429 passed`.
- Playwright: `auth.spec.ts` (setup, TOTP, password change, lock setup, wrong PIN error, unlock, lock scene glass/gradient/mobile bounds) + `statistics.spec.ts` (presets, charts, period bar static + shared `SegmentedControl` classes) — green; `auth-scene.spec.ts` — `4/4`.
- `format:check`, `lint` (0 errors; warnings only in untracked local `design-preview/`), `typecheck`, `build` green.
- Screenshots reviewed in Studio desktop, mobile statistics, desktop lock and mobile lock.

## Production rollout

- Backup before deploy: encrypted dump `C:\Users\user\nexter-backups\nexter-2026-12-16T19-01-41-822Z.dump.enc` (40,240,636 bytes); plaintext dump SHA-256 `09871c91dba893df582914cd6f4e23ed3b251df3d48d4d2682c8789a1a79c02c`; encrypted SHA-256 `07181d5757832d13cdae352f14c9e66d5db5ac349d83ea7a86e508e411188d8f`.
- Baseline before deploy: production commit `2c6a736`, deployment `1c13ca33-f88e-4b56-902d-849d4a33b965`, `/health`/`/ready` 200, bundle `assets/index-BfAyEPlU.js`, CSS `assets/index-D_e9lU7K.css`.
- Deployed commit `3c83e35`; Railway deployment `cfb4daa7-0292-4a0f-91f9-0ab25080bfe9` reached `SUCCESS`.
- Post-deploy: `/health` 200, `/ready` 200 (`database: "ok"`), `/trading/statistics` 200 serving `assets/index-BI4YnC3Q.js` and `assets/index-_NY2dJP1.css`; lazy chunk `assets/crypto-statistics-page-DTi8ZoIx.js` 200 (503,922 bytes); `/login` 200; unauthenticated statistics API 401; no 5xx in deployment logs.
- Migrations: unchanged at 66; no schema or data migration.
- Rollback: redeploy previous image `1c13ca33-f88e-4b56-902d-849d4a33b965` (commit `2c6a736`) in Railway, verify `/health`, `/ready` and previous bundle. No database restore or migration reversal is required for this code-only change; the encrypted backup above is the fallback for unexpected data issues.
