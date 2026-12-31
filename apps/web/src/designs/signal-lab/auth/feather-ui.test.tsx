import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FeatherCodeInput } from './feather-code-input';
import {
  FeatherAlert,
  FeatherConfirm,
  FeatherSubmitButton,
  FeatherSuccess,
} from './feather-controls';
import { FeatherField, FeatherPasswordField } from './feather-field';
import { FeatherKeypad, FeatherPinCapsule } from './feather-pin';
import { FeatherShell } from './feather-shell';

describe('Feather primitives', () => {
  it('renders the shell with live logo, wordmark and step meta', () => {
    const html = renderToStaticMarkup(
      <FeatherShell meta="Шаг 1 из 2">
        <h1>Вход в Nexter</h1>
      </FeatherShell>,
    );
    expect(html).toContain('class="sl-auth"');
    expect(html).toContain('sl-auth-logo');
    expect(html).toContain('aria-label="Nexter"');
    expect(html).toContain('>Nexter<');
    expect(html).toContain('>Шаг 1 из 2<');
    expect(html).toContain('Вход в Nexter');
  });

  it('renders the overlay shell as a labelled modal dialog', () => {
    const html = renderToStaticMarkup(
      <FeatherShell meta="Заблокировано" overlay>
        <h1>С возвращением</h1>
      </FeatherShell>,
    );
    expect(html).toContain('sl-auth sl-auth--lock');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Блокировка Nexter"');
  });

  it('renders an accessible field with floating label and error wiring', () => {
    const html = renderToStaticMarkup(
      <FeatherField
        id="sl-login-email"
        label="Email"
        value=""
        onChange={() => undefined}
        error="Введите email"
      />,
    );
    expect(html).toContain('for="sl-login-email"');
    expect(html).toContain('>Email<');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="sl-login-email-error"');
    expect(html).toContain('id="sl-login-email-error"');
    expect(html).toContain('Введите email');
    expect(html).toContain('is-invalid');

    const filled = renderToStaticMarkup(
      <FeatherField
        id="sl-login-email"
        label="Email"
        value="owner@example.com"
        onChange={() => undefined}
      />,
    );
    expect(filled).toContain('has-value');
    expect(filled).toContain('aria-invalid="false"');
    expect(filled).not.toContain('is-invalid');
  });

  it('keeps a field invalid without an error paragraph when the error text is empty', () => {
    const html = renderToStaticMarkup(
      <FeatherField
        id="sl-login-email"
        label="Email"
        value="x"
        onChange={() => undefined}
        error=""
      />,
    );
    expect(html).toContain('is-invalid');
    expect(html).toContain('aria-invalid="true"');
    expect(html).not.toContain('sl-auth-field-error');
    expect(html).not.toContain('aria-describedby');
  });

  it('renders a password field with an eye toggle and pressed state', () => {
    const html = renderToStaticMarkup(
      <FeatherPasswordField
        id="sl-login-password"
        label="Пароль"
        value="secret"
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('type="password"');
    expect(html).toContain('aria-label="Показать пароль"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('sl-auth-eye');
    expect(html).toContain('sl-auth-input--pw');
  });

  it('renders six code cells with labels and invalid state', () => {
    const html = renderToStaticMarkup(
      <FeatherCodeInput
        legend="Код из приложения-аутентификатора"
        value=""
        onChange={() => undefined}
        invalid
      />,
    );
    for (let i = 1; i <= 6; i += 1) expect(html).toContain(`aria-label="Цифра ${i} из 6"`);
    expect(html.match(/maxlength="1"/gi) ?? []).toHaveLength(6);
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('is-invalid');
    expect(html).toContain('Код из приложения-аутентификатора');
  });

  it('renders the pin capsule and a 12-key keypad with labeled backspace', () => {
    const pin = renderToStaticMarkup(
      <FeatherPinCapsule
        inputId="sl-pin"
        value="246"
        inputRef={{ current: null }}
        onChange={() => undefined}
        onComplete={() => undefined}
      />,
    );
    expect(pin.match(/sl-auth-pin-dot is-filled/g)).toHaveLength(3);
    expect(pin).toContain('id="sl-pin"');
    expect(pin).toContain('for="sl-pin"');
    expect(pin).toContain('Код блокировки');

    const pad = renderToStaticMarkup(
      <FeatherKeypad onDigit={() => undefined} onBackspace={() => undefined} />,
    );
    expect(pad).toContain('aria-label="Цифровая клавиатура"');
    expect(pad).toContain('aria-label="Удалить цифру"');
    expect(pad.match(/<button/g)).toHaveLength(11);
  });

  it('renders alert/loading submit semantics', () => {
    expect(renderToStaticMarkup(<FeatherAlert>Ошибка</FeatherAlert>)).toContain('role="alert"');
    const button = renderToStaticMarkup(
      <FeatherSubmitButton loading loadingLabel="Проверяем…">
        Войти
      </FeatherSubmitButton>,
    );
    expect(button).toContain('disabled');
    expect(button).toContain('aria-busy="true"');
    expect(button).toContain('Проверяем…');
    expect(button).toContain('is-loading');
  });

  it('renders done state and the success/confirm blocks', () => {
    const done = renderToStaticMarkup(
      <FeatherSubmitButton done doneLabel="Готово">
        Подтвердить
      </FeatherSubmitButton>,
    );
    expect(done).toContain('is-done');
    expect(done).toContain('Готово');
    expect(done).toContain('disabled');

    const success = renderToStaticMarkup(
      <FeatherSuccess title="Разблокировано" subtitle="Сейчас откроем рабочее пространство." />,
    );
    expect(success).toContain('role="status"');
    expect(success).toContain('sl-auth-check');
    expect(success).toContain('Разблокировано');
    expect(success.toLowerCase()).toContain('tabindex="-1"');

    const confirm = renderToStaticMarkup(
      <FeatherConfirm
        id="sl-auth-reset-confirm"
        text="Сбросить код блокировки и выйти из аккаунта?"
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(confirm).toContain('role="group"');
    expect(confirm).toContain('aria-label="Подтверждение выхода"');
    expect(confirm).toContain('Отмена');
    expect(confirm).toContain('Сбросить и выйти');
  });
});
