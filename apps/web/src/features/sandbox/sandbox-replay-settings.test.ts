import { describe, expect, it } from 'vitest';
import {
  SANDBOX_DEFAULT_INITIAL_CAPITAL_USD,
  SANDBOX_DEFAULT_PAPER_SETTINGS,
  SANDBOX_DEFAULT_SETTINGS,
} from './sandbox-defaults';
import {
  resetSandboxReplaySettings,
  sandboxReplayPaperFromForm,
  sandboxReplaySettingFields,
  sandboxReplaySettingsDefaults,
  sandboxReplaySettingsFromForm,
  sandboxReplaySettingsMatchDefaults,
  validateSandboxReplaySettings,
  type SandboxReplaySettingsValues,
} from './sandbox-replay-settings';

function validValues(): SandboxReplaySettingsValues {
  return {
    ...sandboxReplaySettingsDefaults(),
    name: 'Momentum replay',
    tokenKeys: ['bsc:0x1111111111111111111111111111111111111111'],
  };
}

describe('sandbox replay settings', () => {
  it('starts from the approved decision and paper defaults', () => {
    const values = sandboxReplaySettingsDefaults();

    expect(values.initialCapitalUsd).toBe(SANDBOX_DEFAULT_INITIAL_CAPITAL_USD);
    expect(values.maxPositions).toBe(String(SANDBOX_DEFAULT_SETTINGS.maxPositions));
    expect(values.cashBufferPct).toBe(String(SANDBOX_DEFAULT_SETTINGS.cashBufferPct));
    expect(values.minOrderUsd).toBe(SANDBOX_DEFAULT_SETTINGS.minOrderUsd);
    expect(values.feeBps).toBe(String(SANDBOX_DEFAULT_PAPER_SETTINGS.feeBps));
    expect(values.slippageBps).toBe(String(SANDBOX_DEFAULT_PAPER_SETTINGS.slippageBps));
    expect(values.cooldownHoursAfterStop).toBe(
      String(SANDBOX_DEFAULT_PAPER_SETTINGS.cooldownHoursAfterStop),
    );
  });

  it('rejects an empty name, zero capital, no tokens, duplicate tokens and bad ranges', () => {
    expect(validateSandboxReplaySettings({ ...validValues(), name: ' ' })).toContain(
      'Укажите название запуска.',
    );
    expect(validateSandboxReplaySettings({ ...validValues(), initialCapitalUsd: '0' })).toContain(
      'Начальный капитал должен быть больше нуля.',
    );
    expect(validateSandboxReplaySettings({ ...validValues(), tokenKeys: [] })).toContain(
      'Выберите хотя бы один токен.',
    );
    expect(
      validateSandboxReplaySettings({
        ...validValues(),
        tokenKeys: [
          'bsc:0x1111111111111111111111111111111111111111',
          'bsc:0x1111111111111111111111111111111111111111',
        ],
      }),
    ).toContain('Токены не должны повторяться.');
    expect(validateSandboxReplaySettings({ ...validValues(), maxPositions: '51' })).toContain(
      'Максимум позиций: допустимо от 0 до 50.',
    );
  });

  it('maps the risk fields into the decision settings', () => {
    const settings = sandboxReplaySettingsFromForm({
      ...validValues(),
      maxPositions: '4',
      cashBufferPct: '25',
      minOrderUsd: '12.50',
    });

    expect(settings.timeframe).toBe('1h');
    expect(settings.maxPositions).toBe(4);
    expect(settings.cashBufferPct).toBe(25);
    expect(settings.minOrderUsd).toBe('12.50');
  });

  it('maps the paper fields into the paper settings', () => {
    const paper = sandboxReplayPaperFromForm({
      ...validValues(),
      feeBps: '30',
      slippageBps: '15',
      cooldownHoursAfterStop: '12',
    });

    expect(paper.feeBps).toBe(30);
    expect(paper.slippageBps).toBe(15);
    expect(paper.cooldownHoursAfterStop).toBe(12);
  });

  it('detects the default settings block and resets only settings fields', () => {
    const values = validValues();
    expect(sandboxReplaySettingsMatchDefaults(values)).toBe(true);
    expect(sandboxReplaySettingsMatchDefaults({ ...values, feeBps: '99' })).toBe(false);

    const reset = resetSandboxReplaySettings(
      { ...values, feeBps: '99', maxPositions: '7', name: 'Keep me' },
      values,
    );
    expect(reset.name).toBe('Keep me');
    expect(reset.tokenKeys).toEqual(values.tokenKeys);
    expect(reset.feeBps).toBe(values.feeBps);
    expect(reset.maxPositions).toBe(values.maxPositions);
  });

  it('exposes every editable setting once', () => {
    const keys = sandboxReplaySettingFields.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('maxPositions');
    expect(keys).toContain('feeBps');
    expect(keys).toContain('cooldownHoursAfterStop');
  });

  it('does not expose decision risk settings the paper engine does not apply', () => {
    const keys = sandboxReplaySettingFields.map((field) => field.key);
    expect(keys).not.toContain('maxStrategyExposurePct');
    expect(keys).not.toContain('dailyLossLimitPct');
    expect(keys).not.toContain('maxDrawdownPct');
    expect(keys).not.toContain('perTradeRiskPct');
    expect(keys).not.toContain('defaultStopPct');
  });
});
