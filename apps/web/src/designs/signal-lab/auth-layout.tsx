import { NexterLogo } from '@/components/nexter-logo';
import { applySignalPreferences, useSignalPreferences } from '@/lib/ui-preferences';
import { useEffect } from 'react';
import type { DesignAuthLayoutProps } from '../contract';

const AUTH_CSS = `
html[data-design='signal-lab'] .fa-auth {
  min-height: 100dvh;
}
html[data-design='signal-lab'] .fa-auth-brand,
html[data-design='signal-lab'] .fa-auth-panel {
  min-width: 0;
}
html[data-design='signal-lab'] .fa-auth-card .fa-btn.submit {
  display: flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  font-family: inherit;
  font-weight: 500;
  cursor: pointer;
}
html[data-design='signal-lab'] .fa-auth-card .fa-btn.submit:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}
html[data-design='signal-lab'] .fa-auth-card .fa-auth-code .fa-input {
  width: 100%;
  height: 52px !important;
  font-size: 22px;
  letter-spacing: 0.45em;
  text-align: center;
  padding: 0 12px;
}
html[data-design='signal-lab'] .fa-auth-card .fa-code-block {
  display: block;
  width: 100%;
}
@media (max-width: 900px) {
  html[data-design='signal-lab'] .fa-auth {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  html[data-design='signal-lab'] .fa-auth-brand {
    padding: 22px 20px 20px;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
  html[data-design='signal-lab'] .fa-auth-brand h1 {
    margin: 26px 0 10px;
    font-size: clamp(28px, 8vw, 36px);
  }
  html[data-design='signal-lab'] .fa-auth-brand p {
    font-size: 12.5px;
  }
  html[data-design='signal-lab'] .fa-auth-preview {
    display: none;
  }
  html[data-design='signal-lab'] .fa-auth-panel {
    align-items: flex-start;
    padding: 24px 20px 36px;
  }
  html[data-design='signal-lab'] .fa-auth-card {
    margin: 0 auto;
  }
  html[data-design='signal-lab'] .fa-auth-links {
    flex-wrap: wrap;
  }
}
`;

export function SignalLabAuthLayout({ children }: DesignAuthLayoutProps) {
  const preferences = useSignalPreferences();
  useEffect(() => {
    applySignalPreferences(preferences);
  }, [preferences]);
  return (
    <div className="fa-auth">
      <style>{AUTH_CSS}</style>
      <section className="fa-auth-brand">
        <div className="logo-row">
          <NexterLogo
            continuous={preferences.motion !== 'reduce'}
            className="auth-logo auth-morph"
          />
          <span>Nexter</span>
          <span className="fa-badge neutral" style={{ marginLeft: 6 }}>
            приватный доступ
          </span>
        </div>
        <h1>Спокойный контроль личного капитала.</h1>
        <p>
          Крипто-портфель, финансы, задачи и paper-стратегии в одном тихом интерфейсе. Вход и данные
          — только в вашем личном кабинете.
        </p>
        <div className="fa-auth-preview" aria-hidden="true">
          <div>
            <small>Крипто-портфель</small>
            <b>Сделки и лоты</b>
          </div>
          <div>
            <small>Финансы</small>
            <b>Счета и курсы</b>
          </div>
          <div>
            <small>Paper-режим</small>
            <b>Роботы</b>
          </div>
        </div>
      </section>
      <section className="fa-auth-panel">
        <div className="fa-auth-card">{children}</div>
      </section>
    </div>
  );
}
