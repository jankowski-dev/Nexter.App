import { NexterLogo } from '@/components/nexter-logo';
import { Outlet } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { isSignalTheme, readTheme, subscribeUiPreference } from '@/lib/ui-preferences';
import { DesignProvider } from '@/lib/design';
import { AuthVisualProvider } from '@/features/auth/auth-visual';
import { SignalAuthLayout } from './signal-auth-layout';

const stars = [
  { x: 84, y: 138, r: 1.3, delay: '-0.4s', duration: '5.2s' },
  { x: 198, y: 82, r: 0.9, delay: '-2.1s', duration: '4.4s' },
  { x: 288, y: 196, r: 1.1, delay: '-1.3s', duration: '6.1s' },
  { x: 126, y: 286, r: 0.8, delay: '-3.2s', duration: '5.7s' },
  { x: 526, y: 104, r: 1.2, delay: '-0.9s', duration: '4.9s' },
  { x: 692, y: 176, r: 0.9, delay: '-2.8s', duration: '6.4s' },
  { x: 622, y: 312, r: 0.7, delay: '-1.7s', duration: '5.4s' },
  { x: 748, y: 420, r: 1.1, delay: '-3.6s', duration: '4.7s' },
  { x: 114, y: 498, r: 0.9, delay: '-0.2s', duration: '6.6s' },
  { x: 242, y: 604, r: 1.2, delay: '-2.4s', duration: '5.1s' },
  { x: 388, y: 712, r: 0.8, delay: '-1.1s', duration: '6.2s' },
  { x: 86, y: 720, r: 1, delay: '-3.9s', duration: '5.8s' },
  { x: 548, y: 678, r: 0.9, delay: '-2.7s', duration: '4.6s' },
  { x: 710, y: 598, r: 1.3, delay: '-0.7s', duration: '5.5s' },
  { x: 656, y: 748, r: 0.7, delay: '-3.1s', duration: '6.8s' },
  { x: 330, y: 336, r: 0.6, delay: '-1.9s', duration: '5.9s' },
] as const;

export function AuthBackdrop() {
  return (
    <div className="auth-visual-decor" aria-hidden="true">
      <div className="auth-aurora auth-aurora--rose" />
      <div className="auth-aurora auth-aurora--violet" />
      <div className="auth-aurora auth-aurora--deep" />
      <svg
        className="auth-ribbons"
        viewBox="0 0 1200 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="authRibbonA" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#ff3d81" stopOpacity="0.9" />
            <stop offset="0.58" stopColor="#c03fff" stopOpacity="0.45" />
            <stop offset="1" stopColor="#6d5bff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="authRibbonB" x1="1" y1="0" x2="0" y2="1">
            <stop stopColor="#6d5bff" stopOpacity="0.55" />
            <stop offset="0.55" stopColor="#ff3d81" stopOpacity="0.3" />
            <stop offset="1" stopColor="#6d5bff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          className="auth-ribbon auth-ribbon--one"
          d="M-140 246C160 54 420 334 730 152S1080 76 1330 264"
          stroke="url(#authRibbonA)"
          strokeWidth="120"
          strokeLinecap="round"
        />
        <path
          className="auth-ribbon auth-ribbon--two"
          d="M-100 696C190 520 390 796 720 590S1060 540 1310 724"
          stroke="url(#authRibbonB)"
          strokeWidth="92"
          strokeLinecap="round"
        />
        <path
          className="auth-ribbon auth-ribbon--three"
          d="M-80 468C210 380 380 120 700 238S1010 380 1290 210"
          stroke="url(#authRibbonA)"
          strokeWidth="36"
          strokeLinecap="round"
          opacity="0.45"
        />
      </svg>
      <svg className="auth-stars" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice">
        {stars.map((star) => (
          <circle
            key={`${star.x}-${star.y}`}
            className="auth-star"
            cx={star.x}
            cy={star.y}
            r={star.r}
            style={{ animationDelay: star.delay, animationDuration: star.duration }}
          />
        ))}
      </svg>
      <div className="auth-grain" />
    </div>
  );
}

export function AuthOrbit() {
  return (
    <svg className="auth-orbit" viewBox="0 0 800 800" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="authOrbitGradient" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ff3d81" />
          <stop offset="1" stopColor="#6d5bff" />
        </linearGradient>
      </defs>
      <g className="auth-orbit-layer auth-orbit-layer--slow">
        <circle cx="400" cy="400" r="296" stroke="rgba(255,255,255,0.07)" />
        <circle
          cx="400"
          cy="400"
          r="252"
          stroke="url(#authOrbitGradient)"
          strokeOpacity="0.24"
          strokeDasharray="1 12"
        />
        <circle cx="400" cy="104" r="3.2" fill="#ff7aa8" fillOpacity="0.85" />
      </g>
      <g className="auth-orbit-layer auth-orbit-layer--reverse">
        <ellipse
          cx="400"
          cy="400"
          rx="342"
          ry="212"
          transform="rotate(-24 400 400)"
          stroke="url(#authOrbitGradient)"
          strokeOpacity="0.16"
        />
        <ellipse
          cx="400"
          cy="400"
          rx="204"
          ry="330"
          transform="rotate(32 400 400)"
          stroke="rgba(255,255,255,0.06)"
        />
      </g>
      <circle cx="400" cy="400" r="190" stroke="rgba(255,255,255,0.08)" />
      <path
        d="M400 148 660 600H140Z"
        stroke="url(#authOrbitGradient)"
        strokeOpacity="0.16"
        strokeLinejoin="round"
      />
      <rect
        x="295"
        y="295"
        width="210"
        height="210"
        rx="50"
        transform="rotate(12 400 400)"
        stroke="rgba(255,255,255,0.07)"
      />
      <path d="M400 296 504 400 400 504 296 400Z" stroke="rgba(255,255,255,0.06)" />
    </svg>
  );
}

export function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span
      className={small ? 'auth-brand-mark auth-brand-mark--small' : 'auth-brand-mark'}
      aria-hidden="true"
    />
  );
}

type ScenePhase = 'closed' | 'open' | 'closing';

function AuthFrame() {
  const [phase, setPhase] = useState<ScenePhase>('closed');
  const revealed = phase === 'open';

  useEffect(() => {
    if (phase !== 'closing') return;
    const timer = window.setTimeout(() => setPhase('closed'), 560);
    return () => window.clearTimeout(timer);
  }, [phase]);

  function togglePanel() {
    setPhase((current) => (current === 'open' ? 'closing' : 'open'));
  }

  return (
    <div className="auth-page" data-revealed={revealed ? 'true' : 'false'}>
      <div className="auth-scene">
        <AuthBackdrop />
        <div className="auth-visual">
          <button
            type="button"
            className="auth-hero"
            onClick={togglePanel}
            aria-expanded={revealed}
            aria-controls="auth-panel"
            aria-label={revealed ? 'Скрыть форму' : 'Открыть форму'}
          >
            <AuthOrbit />
            <span className="auth-hero-halo" aria-hidden="true" />
            <NexterLogo continuous className="auth-logo auth-hero-logo" />
          </button>
        </div>

        <main
          className="auth-panel-wrap"
          id="auth-panel"
          data-phase={phase}
          aria-hidden={!revealed}
          inert={!revealed}
        >
          <section className="auth-panel">
            <header className="auth-panel-head">
              <div className="auth-panel-brand">
                <BrandMark small />
                <span>Nexter</span>
              </div>
            </header>
            <div className="auth-content">
              <Outlet />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export function AuthLayout() {
  const [signal, setSignal] = useState(() => isSignalTheme(readTheme()));

  useEffect(
    () => subscribeUiPreference('nexter-theme', () => setSignal(isSignalTheme(readTheme()))),
    [],
  );

  return (
    <DesignProvider skin={signal ? 'signal' : 'studio'}>
      <AuthVisualProvider>{signal ? <SignalAuthLayout /> : <AuthFrame />}</AuthVisualProvider>
    </DesignProvider>
  );
}
