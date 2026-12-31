import { describe, expect, it } from 'vitest';
import {
  appendPinDigit,
  applyCodeCellInput,
  applyCodePaste,
  codeCellsFromValue,
  codeFromCells,
  lockErrorText,
  normalizeCodeDigits,
  passwordStrengthLabel,
  removePinDigit,
  resolveFeatherAuthMeta,
  validateLoginFields,
} from './feather-model';

describe('Feather auth model', () => {
  it('maps auth paths to step meta', () => {
    expect(resolveFeatherAuthMeta('/login')).toBe('Шаг 1 из 2');
    expect(resolveFeatherAuthMeta('/2fa/')).toBe('Шаг 2 из 2');
    expect(resolveFeatherAuthMeta('/setup')).toBe('Первый запуск');
    expect(resolveFeatherAuthMeta('/setup-2fa')).toBe('Два фактора');
    expect(resolveFeatherAuthMeta('/recovery')).toBe('Восстановление доступа');
    expect(resolveFeatherAuthMeta('/reset-password')).toBe('Сброс пароля');
    expect(resolveFeatherAuthMeta('/unknown')).toBe('');
    expect(resolveFeatherAuthMeta('')).toBe('');
  });

  it('validates login fields like the approved prototype', () => {
    expect(validateLoginFields('', '')).toEqual({
      email: 'Введите email',
      password: 'Введите пароль',
    });
    expect(validateLoginFields('owner@', 'secret')).toEqual({ email: 'Проверьте формат email' });
    expect(validateLoginFields(' owner@nexter.app ', 'secret')).toEqual({});
    expect(validateLoginFields('owner@nexter.app', '')).toEqual({ password: 'Введите пароль' });
  });

  it('edits the 6-cell code', () => {
    expect(normalizeCodeDigits('12a3', 4)).toBe('123');
    expect(normalizeCodeDigits('12345678')).toBe('123456');
    const empty = ['', '', '', '', '', ''];
    expect(applyCodeCellInput(empty, 0, '7')).toEqual(['7', '', '', '', '', '']);
    expect(applyCodeCellInput(['1', '2', '3', '4', '5', '6'], 2, '9')).toEqual([
      '1',
      '2',
      '9',
      '4',
      '5',
      '6',
    ]);
    expect(applyCodeCellInput(['1', '2', '3', '4', '5', '6'], 2, 'x')).toEqual([
      '1',
      '2',
      '',
      '4',
      '5',
      '6',
    ]);
    expect(applyCodeCellInput(['1', '2', '3', '4', '5', '6'], 9, '7')).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);
    expect(applyCodePaste('12-34 56 78')).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(codeFromCells(['1', '2', '3', '4', '5', '6'])).toBe('123456');
    expect(codeCellsFromValue('12')).toEqual(['1', '2', '', '', '', '']);
  });

  it('appends/removes PIN digits and formats lock errors', () => {
    expect(appendPinDigit('246', '8')).toBe('2468');
    expect(appendPinDigit('246810', '1')).toBe('246810');
    expect(appendPinDigit('246', 'x')).toBe('246');
    expect(removePinDigit('2468')).toBe('246');
    expect(removePinDigit('')).toBe('');
    expect(lockErrorText('short')).toBe('Введите 6 цифр');
    expect(lockErrorText('wrong', 1)).toBe('Неверный код. Осталось попыток: 4.');
    expect(lockErrorText('cooldown')).toBe('Слишком много попыток. Подождите 30 секунд.');
  });

  it('labels password strength like the legacy setup form', () => {
    expect(passwordStrengthLabel('')).toEqual({ score: 0, label: 'введите пароль' });
    expect(passwordStrengthLabel('short')).toEqual({ score: 1, label: 'слабый' });
    expect(passwordStrengthLabel('eightchr')).toEqual({ score: 2, label: 'достаточный' });
    expect(passwordStrengthLabel('twelve chars')).toEqual({ score: 3, label: 'надёжный' });
  });
});
