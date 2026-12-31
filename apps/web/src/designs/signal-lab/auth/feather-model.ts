export const FEATHER_CODE_LENGTH = 6;
export const FEATHER_MAX_PIN_ATTEMPTS = 5;
export const FEATHER_LOCK_COOLDOWN_MS = 30_000;

const AUTH_META: Readonly<Record<string, string>> = {
  '/login': 'Шаг 1 из 2',
  '/2fa': 'Шаг 2 из 2',
  '/setup': 'Первый запуск',
  '/setup-2fa': 'Два фактора',
  '/recovery': 'Восстановление доступа',
  '/reset-password': 'Сброс пароля',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAuthPath(pathname: string): string {
  if (!pathname) return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }
  return pathname;
}

export function resolveFeatherAuthMeta(pathname: string): string {
  return AUTH_META[normalizeAuthPath(pathname)] ?? '';
}

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export function validateLoginFields(email: string, password: string): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  const trimmed = email.trim();
  if (trimmed.length === 0) errors.email = 'Введите email';
  else if (!EMAIL_PATTERN.test(trimmed)) errors.email = 'Проверьте формат email';
  if (password.length === 0) errors.password = 'Введите пароль';
  return errors;
}

export function normalizeCodeDigits(raw: string, maxLength = FEATHER_CODE_LENGTH): string {
  return raw.replace(/\D/g, '').slice(0, maxLength);
}

export function emptyCodeCells(): string[] {
  return Array.from({ length: FEATHER_CODE_LENGTH }, () => '');
}

export function codeCellsFromValue(value: string): string[] {
  return Array.from({ length: FEATHER_CODE_LENGTH }, (_, index) => value[index] ?? '');
}

export function applyCodeCellInput(cells: readonly string[], index: number, raw: string): string[] {
  const next = [...cells];
  if (index < 0 || index >= FEATHER_CODE_LENGTH) return next;
  const digits = raw.replace(/\D/g, '');
  next[index] = digits.length > 0 ? digits[digits.length - 1]! : '';
  return next;
}

export function applyCodePaste(raw: string): string[] {
  return codeCellsFromValue(normalizeCodeDigits(raw));
}

export function codeFromCells(cells: readonly string[]): string {
  return cells.join('').slice(0, FEATHER_CODE_LENGTH);
}

export function appendPinDigit(pin: string, digit: string): string {
  if (!/^\d$/.test(digit)) return pin;
  return `${pin}${digit}`.slice(0, FEATHER_CODE_LENGTH);
}

export function removePinDigit(pin: string): string {
  return pin.slice(0, -1);
}

export type LockErrorKind = 'short' | 'wrong' | 'cooldown';

export function lockErrorText(kind: LockErrorKind, attempts = 0): string {
  if (kind === 'short') return 'Введите 6 цифр';
  if (kind === 'cooldown') return 'Слишком много попыток. Подождите 30 секунд.';
  return `Неверный код. Осталось попыток: ${FEATHER_MAX_PIN_ATTEMPTS - attempts}.`;
}

export function passwordStrengthLabel(password: string): { score: number; label: string } {
  const length = password.length;
  if (length >= 12) return { score: 3, label: 'надёжный' };
  if (length >= 8) return { score: 2, label: 'достаточный' };
  if (length >= 1) return { score: 1, label: 'слабый' };
  return { score: 0, label: 'введите пароль' };
}

export function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}
