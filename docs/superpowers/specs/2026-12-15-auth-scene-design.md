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
  - Left visual scene (~56% desktop): deep ink background with layered aurora
    ribbons, soft nebula glows, fine star dust/grain, thin geometric orbit
    rings and echoes of triangle/square/diamond/circle shapes in the logo
    palette (`#ff3d81` → `#6d5bff`). The existing `NexterLogo` sits large and
    centered in the visual (`clamp(220px, 24vw, 360px)`) with a soft aura and
    orbital rings behind it, continuously morphing as today.
  - Right form panel: floating warm-white/off-white rounded panel (~420–460px)
    with subtle border/shadow, brand row (`Nexter` wordmark + small status dot
    "защищённый вход"), then the existing page content styled for light
    surfaces. Login gets a welcome heading (`Вход в Nexter` + short subtitle);
    other pages keep their headings/text.
  - Visual and panel have gentle entrance animation (fade/slide, staggered
    content), slow ambient background movement, and interactive micro-effects.
- Background is procedural (CSS gradients, inline SVG shapes/noise, CSS
  keyframes) — no external images, fonts, trackers or new dependencies.
- Form fields: light rounded inputs with smooth hover/focus border + soft glow
  ring + 1px lift, placeholder transitions; primary buttons with logo-palette
  gradient, soft shadow, hover lift/sheen and active press; links with animated
  underline; error/success banners with subtle slide-in; existing 6-digit code
  input and recovery-code grids restyled consistently.
- Responsive: desktop split; tablet keeps split with proportional panel;
  mobile stacks dark visual header (compact logo + brand) above the form panel
  with rounded top corners/overlap, no horizontal overflow, natural page scroll
  for longer setup screens. Works at 1440×900 and 390×844.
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
  - `.auth-visual` absolutely/flex left region with decorative layers:
    `.auth-aurora` (2–3 blurred radial/linear gradient ribbons with slow
    drift/rotation), `.auth-orbit` rings (SVG circles/ellipses/dashed arcs),
    `.auth-constellation` small dots + connecting hairlines/geometric outline
    shapes (subtle, low opacity), `.auth-grain` inline SVG noise overlay.
    Center: `.auth-logo-halo` soft radial glow + `<NexterLogo continuous className="auth-hero-logo" />`
    large, with maybe a second thin ring; brand lockup top-left: small geometric
    mark + `Nexter` (uppercase/semibold, letterspaced), tiny caption
    `PERSONAL FINANCE` / `ANALYTICS & AUTOMATION`; bottom-left subtle caption
    e.g. `Тихий контроль капитала` or security line (minimal, not clutter).
  - `.auth-panel` right/side floating light card: rounded-3xl,
    off-white `#fbfbfd`, fine border `#ece9f5`, layered soft shadow, subtle
    top gradient line; inner scroll if viewport short. Panel header row:
    `Nexter` wordmark + small lock/secure pill `Защищённый вход`; page content
    centered in `.auth-content` (width ~min(400px,100%)).
  - Mobile: `.auth-page` single column; `.auth-visual` becomes top hero
    (~38–42dvh) with logo ~170–210px and brand top; `.auth-panel` sits below
    with `-mt-6` rounded-t-3xl and normal flow; desktop panel floats right
    with generous padding; visual remains behind/around panel edge with subtle
    overlap/glow.
- Login heading: add centered/left welcome block in LoginPage:
  `Вход в Nexter` (h1) + `Введите данные владельца, чтобы продолжить.`
  (existing pages keep their own headings; all headings get consistent
  larger semibold typography in auth panel). Existing tests don't assert a
  login heading; other page heading texts stay unchanged.
- Motion:
  - Scene/panel entrance: `.auth-panel` fades/slides up 12px (~500ms);
    logo fades/scales from 0.94; page content children stagger ~40ms.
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
- Tests: existing `auth.spec.ts`, `logo.spec.ts`, `studio-design.spec.ts` must
  pass (selectors `.auth-logo canvas`, labels/buttons/headings unchanged);
  add/extend Playwright checks for login heading, split layout visibility,
  mobile no-overflow, and logo still animated. Optional screenshot visual
  check at 1440×900 and 390×844.

## Calls to confirm

- Apply the new split scene to all `AuthLayout` screens (login, setup, 2FA,
  recovery, reset); app lock keeps its current centered dark screen.
- Background is procedural CSS/SVG in the logo's pink/violet palette on deep
  ink; no external image.
- Right form panel uses light off-white surface with logo-palette gradient CTA
  and subtle entrance/micro animations; login gets a welcome heading.
- Logo becomes large centered hero (~220–360px) in the visual with aura/orbit.
