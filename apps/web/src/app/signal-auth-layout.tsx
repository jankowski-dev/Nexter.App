import { NexterLogo } from '@/components/nexter-logo';
import { Outlet, useRouterState } from '@tanstack/react-router';
import './signal-auth.css';

const LOGIN_COPY = {
  eyebrow: 'Личный кабинет',
  title: 'Вход в Nexter',
  description: 'Введите данные владельца, чтобы продолжить.',
};

export function SignalAuthLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isLogin = pathname === '/login';

  return (
    <div className="sig-auth-page">
      <section className="sig-auth-brand">
        <div className="sig-auth-logo-row">
          <NexterLogo continuous className="auth-logo sig-auth-logo" />
          <span className="sig-auth-wordmark">Nexter</span>
        </div>

        <div className="sig-auth-pitch">
          <h1>Спокойный контроль личного капитала.</h1>
          <p>
            Крипто-портфель, финансы, задачи и paper-стратегии в одном спокойном интерфейсе. Вход и
            данные — только в вашем личном кабинете.
          </p>
        </div>

        <div className="sig-auth-preview" aria-hidden="true">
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
            <b>Роботы и песочница</b>
          </div>
        </div>
      </section>

      <section className="sig-auth-panel">
        <div className="sig-auth-card">
          {isLogin ? (
            <div className="sig-auth-heading">
              <div className="sig-auth-eyebrow">{LOGIN_COPY.eyebrow}</div>
              <h2>{LOGIN_COPY.title}</h2>
              <p>{LOGIN_COPY.description}</p>
            </div>
          ) : null}
          <Outlet />
        </div>
      </section>
    </div>
  );
}
