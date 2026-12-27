> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Auth scene redesign — design

- Status: accepted, 2026-12-15.
- Owner request: take the philosophy of the reference login composition — an
  atmospheric visual with a large animated figure, and restrained form fields
  with motion/effects on the right — without copying its colors or exact
  layout. Replace the photo with a fitting backdrop for our morphing logo,
  make the logo larger and animated in the center of that backdrop, and make
  the right-side auth fields polished with subtle animations/effects.

## Intent

The current auth pages share a flat dark gray stage with the logo centered
above the form. They work but feel utilitarian. The new auth experience should
feel like a crafted entry point: a deep atmospheric scene built around our
pink→violet morph logo on the left, and a calm, refined light form panel on the
right with micro-interactions that make typing and submitting feel intentional.

## Goals

- New split auth stage in `AuthLayout` used by all auth screens (login, setup,
  2FA, recovery, reset password):
  - Deep-ink full-viewport background with layered aurora ribbons, soft nebula
    glows, fine star dust/grain, thin geometric orbit rings and echoes of
    triangle/square/diamond/circle shapes in the logo palette (`#ff3d81` →
    `#6d5bff`). The existing `NexterLogo` sits large in the center
    (`clamp(230px, 24vw, 360px)`) with a soft aura and orbital rings behind
    it, continuously morphing as today.
  - Default state (final owner adjustment): only the centered figure is
    visible — the form panel is hidden, inert and `aria-hidden`, and there
    are no extra captions, secure pill, brand lockup or login welcome block
    (only the `Nexter` wordmark in the panel header remains).
  - The figure is a button (`Открыть форму` / `Скрыть форму`,
    `aria-expanded`, `aria-controls`). Clicking it reveals the right-hand
    form panel: the logo slides left and a semi-transparent frosted-glass
    rounded panel (~460px, `rgba(255,255,255,.92→.84)` + `backdrop-filter:
blur(26px) saturate(150%)`) emerges from the figure center to the right.
    Logo and panel move symmetrically ±25vw from viewport center with the
    same `.85s cubic-bezier(.22,.8,.24,1)` timing, the panel also scaling
    from 0.28 and unblurring. Re-clicking retracts it into the figure while
    preserving form state. The existing page content stays styled for light
    surfaces.
  - Slow ambient background movement, gentle panel emergence, staggered
    content and interactive micro-effects remain.
- Background is procedural (CSS gradients, inline SVG shapes/noise, CSS
  keyframes) — no external images, fonts, trackers or new dependencies.
- Form fields: light rounded inputs with smooth hover/focus border + soft glow
  ring + 1px lift, placeholder transitions; primary buttons with logo-palette
  gradient, soft shadow, hover lift/sheen and active press; links with animated
  underline; error/success banners with subtle slide-in; existing 6-digit code
  input and recovery-code grids restyled consistently.
- Responsive: desktop split with centered figure when closed and symmetric
  reveal when open; mobile starts with the figure centered full-screen, then
  the figure shrinks/moves to the top while the glass panel emerges below in
  normal flow with no horizontal overflow and natural page scroll for longer
  setup screens. Works at 1440×900 and 390×844.
- Accessibility & performance: reduced-motion turns off ambient/entrance
  motion; focus-visible states remain obvious; contrast on both panels meets
  readable levels; no continuous heavy JS except the existing logo canvas.

## Non-goals

- No changes to auth logic, API, validation, 2FA/TOTP, recovery codes, setup
  flow, or session handling.
- No new raster/AI-generated background asset or external CDN asset.
- App lock screens (`LockShell` in `app-lock.tsx`) keep their existing dark
  centered layout and behavior (they share `auth-shell` styles today; new auth
  pages use a separate `auth-page` scope so lock is untouched).
- No changes to authenticated app shell/themes.

## Anti-goals

- Busy, noisy, low-contrast or distracting animation; anything that hides or
  fights the logo.
- Copying the reference's orange/blue palette or its exact photo/card layout.
- Breaking existing auth E2E flows or mobile fit.
- Adding heavy dependencies/3D libraries.

## Current state

- `AuthLayout` renders `.auth-shell` dark stage with the `NexterLogo` above
  `.auth-content` (380px); `.auth-shell` global CSS overrides input/button/text
  colors to dark. All six auth pages share this layout.
- `LoginPage` has only fields/button/link (no heading); other auth pages have
  their own headings.
- `app-lock.tsx` LockShell also uses `.auth-shell`/`.auth-stage`/`.auth-logo`.
- Logo engine supports continuous morphing, scales to any canvas size.

## Approaches considered

1. **Procedural CSS/SVG scene + light form panel (chosen).** Pure CSS/SVG
   aurora, orbit motif, star/grain, with existing large canvas logo and a
   light floating panel; zero external assets, tiny payload, fully themeable
   and animation-controllable. Best fit for "backdrop for our figure".
2. Canvas particle/starfield scene. More organic but duplicates the existing
   canvas animation loop and adds JS overhead/perf risk for marginal gain;
   rejected.
3. Generate/use a raster background illustration. Closest to the photo
   reference but requires external artwork, looks static, and risks visual
   mismatch; rejected because we don't have a matching asset.

## Design details

- `AuthLayout` becomes:
  - `.auth-page` full-viewport dark scene wrapper (`min-h-dvh`, `overflow-y-auto`).
  - `.auth-visual-decor` is an absolute full-scene layer behind everything
    with `.auth-aurora` (3 blurred radial gradients with slow drift),
    `.auth-ribbons` (blurred SVG gradient ribbons), `.auth-stars` (twinkling
    dots), geometric/orbit SVG and `.auth-grain` noise overlay.
  - `.auth-scene` is a two-column grid on desktop. `.auth-visual` centers the
    `.auth-hero` button (orbit + halo + `<NexterLogo continuous className="auth-logo auth-hero-logo" />`).
    When closed it translates +50% (figure centered in the viewport); when
    open it sits at 0 in the left column. `.auth-panel-wrap` sits in the
    right column and animates from `translateX(-50%) scale(.28)` + blur/opacity
    to its resting position, so both elements move equal distances in opposite
    directions. When closed it is an inert, hidden, absolute overlay that does
    not affect layout and keeps `<Outlet/>` state mounted.
  - `.auth-panel` is a rounded-30px frosted glass card: translucent white
    gradient, `backdrop-filter: blur(26px) saturate(150%)`, fine border,
    layered shadow, top gradient accent line. Only the `Nexter` wordmark
    header remains above `.auth-content` (width `min(400px, 100%)`).
  - Mobile (<=880px): `.auth-scene` is a flex column; closed `.auth-visual`
    fills 100dvh with the centered logo (~190–250px); open it shrinks via
    animated `min-height` to ~34dvh (`clamp(240px,34dvh,310px)`) with a
    smaller logo, and the panel emerges below in normal page flow using the
    mobile vertical keyframes; the page scrolls naturally for long forms.
    Closing retracts the panel vertically and restores the centered figure.
- No welcome block in `LoginPage`; only page-native headings (setup, 2FA,
  recovery, reset) remain inside panels.
- Motion:
  - Scene/panel reveal: `.auth-panel-wrap` emerges from the figure center
    (`auth-form-emerge` / retract on desktop, vertical variants on mobile,
    `0.85s cubic-bezier(0.22,0.8,0.24,1)`); `.auth-visual` slides in sync;
    page content children stagger ~40ms; logo fades/scales from 0.94.
  - Ambient: aurora ribbons drift/scale/rotate slowly (18–32s loops),
    constellation dots breathe softly, orbit rings rotate very slowly
    (60s+) — low opacity, never competing with logo.
  - Micro-interactions: inputs animate border/ring/shadow on hover/focus;
    buttons gradient + hover lift/sheen sweep + active scale; links underline
    slide; error banner slide-in + existing shake; shake preserved.
  - `@media (prefers-reduced-motion: reduce)` disables entrance/ambient/sheen;
    logo engine already respects reduced motion for breath/wobble while
    keeping morph morphing (existing behavior).
- CSS lives in `styles.css` under `.auth-page` scope (new rules), leaving
  existing `.auth-shell` rules for app lock intact. Auth input/button overrides
  for light panel scoped under `.auth-panel` (override `.text-zinc-*`,
  `.bg-*`, `.border-*`, `.text-emerald-*` used by auth form helpers to light
  palette, brand gradient primary button, brand link/focus ring).
- Tests: `auth-scene.spec.ts` covers hidden-by-default form, centered closed
  figure, symmetric desktop reveal and translucency, close toggle, mobile and
  `/setup` reveal/no-overflow/scroll, reduced-motion, and light/gradient/focus
  isolation under persisted dark and Studio themes. `auth.spec.ts`,
  `logo.spec.ts`, `mobile.spec.ts` and all setup-based specs click
  `Открыть форму` before interacting with fields.

## Calls to confirm

- Apply the new split scene to all `AuthLayout` screens (login, setup, 2FA,
  recovery, reset); app lock keeps its current centered dark screen.
- Background is procedural CSS/SVG in the logo's pink/violet palette on deep
  ink; no external image.
- Right form panel uses a semi-transparent frosted-glass light surface with
  logo-palette gradient CTA and subtle emerge/micro animations; login has no
  extra welcome heading or captions.
- Logo becomes a large centered hero (~230–360px) shown alone by default;
  clicking it splits figure (left) and form (right) symmetrically.
