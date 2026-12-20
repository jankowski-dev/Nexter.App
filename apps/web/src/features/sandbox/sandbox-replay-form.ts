import { SANDBOX_REPLAY_MAX_TOKENS, SANDBOX_REPLAY_PERIODS } from './sandbox-replay-helpers';
import {
  sandboxReplayPaperFromForm,
  sandboxReplaySettingsDefaults,
  sandboxReplaySettingsFromForm,
  sandboxReplaySettingsMatchDefaults,
  validateSandboxReplaySettings,
  type SandboxReplaySettingsValues,
} from './sandbox-replay-settings';
import { Decimal } from 'decimal.js';
import type {
  SandboxReplayCreateRequest,
  SandboxReplayPeriod,
  SandboxReplayPreflightRequest,
} from '@nexter/contracts';

/**
 * Replay setup form: the replay identity plus a period preset.
 *
 * The risk/paper fields and their builders live in the replay-owned settings
 * module; only `periodDays` and the frozen strategy are replay-specific.
 */
export interface SandboxReplayFormValues extends SandboxReplaySettingsValues {
  periodDays: SandboxReplayPeriod;
  strategyKey: string;
  strategyParams: Record<string, string>;
}

export function sandboxReplayFormDefaults(): SandboxReplayFormValues {
  return {
    ...sandboxReplaySettingsDefaults(),
    periodDays: 180,
    strategyKey: 'momentum_breakout',
    strategyParams: {},
  };
}

/** Adds/removes one token and never grows the selection past three. */
export function sandboxReplayToggleToken(tokenKeys: readonly string[], tokenKey: string): string[] {
  if (tokenKeys.includes(tokenKey)) {
    return tokenKeys.filter((key) => key !== tokenKey);
  }
  if (tokenKeys.length >= SANDBOX_REPLAY_MAX_TOKENS) return [...tokenKeys];
  return [...tokenKeys, tokenKey];
}

/** Russian validation messages; empty when the form can be submitted. */
export function validateSandboxReplayForm(values: SandboxReplayFormValues): string[] {
  const errors = validateSandboxReplaySettings(values);

  if (values.tokenKeys.length > SANDBOX_REPLAY_MAX_TOKENS) {
    errors.push(`Для прогона выберите не больше ${SANDBOX_REPLAY_MAX_TOKENS} токенов.`);
  }
  if (!(SANDBOX_REPLAY_PERIODS as readonly number[]).includes(values.periodDays)) {
    errors.push('Период прогона: 30, 90 или 180 дней.');
  }
  if (values.strategyKey.trim().length === 0) {
    errors.push('Выберите стратегию прогона.');
  }

  return errors;
}

/**
 * Preflight payload for a valid selection. `allowPartial` is true by default so
 * the UI shows the exact shortened window the owner would run; the create
 * request still needs the explicit confirmation flag.
 */
export function sandboxReplayPreflightPayload(
  values: SandboxReplayFormValues,
  allowPartial = true,
): SandboxReplayPreflightRequest | null {
  if (values.tokenKeys.length < 1 || values.tokenKeys.length > SANDBOX_REPLAY_MAX_TOKENS) {
    return null;
  }

  return {
    tokenKeys: [...values.tokenKeys],
    periodDays: values.periodDays,
    allowPartial,
  };
}

/** Create payload; an untouched settings block is omitted for the server defaults. */
export function sandboxReplayCreatePayload(
  values: SandboxReplayFormValues,
  options: {
    allowPartial?: boolean;
    strategyParams?: Record<string, unknown>;
    presetId?: string;
  } = {},
): SandboxReplayCreateRequest {
  const base: SandboxReplayCreateRequest = {
    name: values.name.trim(),
    tokenKeys: [...values.tokenKeys],
    periodDays: values.periodDays,
    initialCapitalUsd: new Decimal(values.initialCapitalUsd.trim()).toFixed(2),
    strategyKey: values.strategyKey.trim(),
    strategyParams: options.strategyParams ?? {},
    allowPartial: options.allowPartial ?? false,
    ...(options.presetId ? { presetId: options.presetId } : {}),
  };

  if (sandboxReplaySettingsMatchDefaults(values)) return base;

  return {
    ...base,
    settings: sandboxReplaySettingsFromForm(values),
    paper: sandboxReplayPaperFromForm(values),
  };
}
