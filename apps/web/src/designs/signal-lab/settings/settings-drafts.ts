import type { AiSettings, FinanceFxCurrency, Settings, TokenSettings } from '@nexter/contracts';
import {
  parseAudioMaxMb,
  type AiDraft,
  type FinanceDraft,
  type FinanceDraftCurrency,
  type GeneralDraft,
  type InterfacePollDraft,
  type NotesDraft,
  type NotificationsDraft,
  type TasksDraft,
  type TokensDraft,
  type TradingDraft,
} from './settings-payloads';

export interface TradingSectionDraft {
  settings?: TradingDraft;
  tokens?: TokensDraft;
}

export interface FinanceDraftServer {
  accounts: readonly { id: string; includeInCapital: boolean }[];
  dashboardAccountIds: readonly string[];
  rates: readonly { currency: FinanceFxCurrency; rate: string }[];
}

const TRADING_INT_KEYS = [
  'swapDefaultSlippageBps',
  'swapMaxSlippageBps',
  'swapMaxPriceImpactBps',
  'swapQuoteTtlSeconds',
  'marketQuoteIntervalSeconds',
  'marketCoinGeckoIntervalSeconds',
  'chartHistoryRefreshHours',
  'botTickIntervalSeconds',
  'botQuoteMaxAgeSeconds',
  'botDefaultMaxPositions',
  'botDefaultPositionSizePct',
  'botDefaultFeeBps',
  'botDefaultSlippageBps',
  'botDefaultDailyLossPct',
  'botDefaultCooldownMinutes',
] as const;

const TRADING_DECIMAL_KEYS = [
  'swapMaxGasUsd',
  'marketMinLiquidityUsd',
  'botDefaultBudgetUsd',
] as const;

const POLL_KEYS = [
  'dashboardPollSeconds',
  'portfolioPollSeconds',
  'watchlistPollSeconds',
  'reportsPollSeconds',
] as const;

const FINANCE_CURRENCIES: ReadonlyArray<readonly [FinanceDraftCurrency, FinanceFxCurrency]> = [
  ['usd', 'USD'],
  ['eur', 'EUR'],
  ['cny', 'CNY'],
];

function parseNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function canonicalDecimalString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) return null;
  const negative = trimmed.startsWith('-');
  const body = trimmed.replace(/^[+-]/, '');
  const dot = body.indexOf('.');
  const intRaw = dot >= 0 ? body.slice(0, dot) : body;
  const fracRaw = dot >= 0 ? body.slice(dot + 1) : '';
  const intNorm = intRaw.replace(/^0+(?=\d)/, '');
  const fracNorm = fracRaw.replace(/0+$/, '');
  if (intNorm === '0' && fracNorm === '') return '0';
  return `${negative ? '-' : ''}${intNorm}${fracNorm ? `.${fracNorm}` : ''}`;
}

/** Compare decimal strings (money/rates) without JS float and ignoring DB scale. */
export function decimalStringsEqual(left: string, right: string): boolean {
  const a = canonicalDecimalString(left);
  const b = canonicalDecimalString(right);
  return a !== null && b !== null && a === b;
}

function omitUndefined<T extends object>(value: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) out[key] = entry;
  }
  return out as Partial<T>;
}

function cleanString(raw: string | undefined, server: string): string | undefined {
  if (raw === undefined) return undefined;
  return raw.trim() === server ? undefined : raw;
}

function cleanNumber(raw: string | undefined, server: number): string | undefined {
  if (raw === undefined) return undefined;
  const parsed = parseNumber(raw);
  return parsed !== null && parsed === server ? undefined : raw;
}

function cleanBoolean(raw: boolean | undefined, server: boolean): boolean | undefined {
  if (raw === undefined) return undefined;
  return raw === server ? undefined : raw;
}

export function normalizeGeneralDraft(
  draft: Partial<GeneralDraft>,
  settings: Settings | undefined,
): Partial<GeneralDraft> {
  const next: Partial<GeneralDraft> = {};
  if (!settings) return omitUndefined({ ...draft });
  const timezone = cleanString(draft.timezone, settings.timezone);
  if (timezone !== undefined) next.timezone = timezone;
  const includeGas = cleanBoolean(draft.includeGasInCostBasis, settings.includeGasInCostBasis);
  if (includeGas !== undefined) next.includeGasInCostBasis = includeGas;
  return next;
}

export function normalizeInterfacePollDraft(
  draft: Partial<InterfacePollDraft>,
  settings: Settings | undefined,
): Partial<InterfacePollDraft> {
  const next: Partial<InterfacePollDraft> = {};
  if (!settings) return omitUndefined({ ...draft });
  for (const key of POLL_KEYS) {
    const value = cleanNumber(draft[key], settings[key]);
    if (value !== undefined) next[key] = value;
  }
  return next;
}

export function normalizeTasksDraft(
  draft: Partial<TasksDraft>,
  settings: Settings | undefined,
): Partial<TasksDraft> {
  const next: Partial<TasksDraft> = {};
  if (!settings) return omitUndefined({ ...draft });
  const reminder = cleanNumber(draft.taskReminderLeadMinutes, settings.taskReminderLeadMinutes);
  if (reminder !== undefined) next.taskReminderLeadMinutes = reminder;
  const dueTime = cleanString(draft.taskDefaultDueTime, settings.taskDefaultDueTime);
  if (dueTime !== undefined) next.taskDefaultDueTime = dueTime;
  return next;
}

export function normalizeNotesDraft(
  draft: Partial<NotesDraft>,
  settings: Settings | undefined,
): Partial<NotesDraft> {
  const next: Partial<NotesDraft> = {};
  if (!settings) return omitUndefined({ ...draft });
  const interval = cleanNumber(draft.autosaveIntervalSeconds, settings.autosaveIntervalSeconds);
  if (interval !== undefined) next.autosaveIntervalSeconds = interval;
  return next;
}

export function normalizeTradingSectionDraft(
  draft: TradingSectionDraft,
  settings: Settings | undefined,
  tokens: TokenSettings | undefined,
): TradingSectionDraft {
  const next: TradingSectionDraft = {};

  if (draft.settings) {
    const cleaned: Partial<TradingDraft> = {};
    if (!settings) {
      Object.assign(cleaned, omitUndefined({ ...draft.settings }));
    } else {
      for (const key of TRADING_INT_KEYS) {
        const value = cleanNumber(draft.settings[key], settings[key]);
        if (value !== undefined) cleaned[key] = value;
      }
      if (draft.settings.chartDefaultDays !== undefined) {
        const parsed = parseNumber(draft.settings.chartDefaultDays);
        if (parsed === null || parsed !== settings.chartDefaultDays) {
          cleaned.chartDefaultDays = draft.settings.chartDefaultDays;
        }
      }
      for (const key of TRADING_DECIMAL_KEYS) {
        const raw = draft.settings[key];
        if (raw === undefined) continue;
        if (!decimalStringsEqual(raw, settings[key])) cleaned[key] = raw;
      }
    }
    if (Object.keys(cleaned).length > 0) next.settings = cleaned;
  }

  if (draft.tokens) {
    const cleaned: Partial<TokensDraft> = {};
    if (!tokens) {
      Object.assign(cleaned, omitUndefined({ ...draft.tokens }));
    } else {
      if (draft.tokens.buyGroupId !== undefined) {
        const norm = draft.tokens.buyGroupId.trim() || null;
        if (norm !== (tokens.buyGroupId ?? null)) cleaned.buyGroupId = draft.tokens.buyGroupId;
      }
      if (draft.tokens.robotGroupId !== undefined) {
        const norm = draft.tokens.robotGroupId.trim() || null;
        if (norm !== (tokens.robotGroupId ?? null)) {
          cleaned.robotGroupId = draft.tokens.robotGroupId;
        }
      }
    }
    if (Object.keys(cleaned).length > 0) next.tokens = cleaned;
  }

  return next;
}

export function normalizeNotificationsDraft(
  draft: Partial<NotificationsDraft>,
  settings: Settings | undefined,
): Partial<NotificationsDraft> {
  const next: Partial<NotificationsDraft> = {};
  if (!settings) return omitUndefined({ ...draft });
  const booleanKeys = [
    'notifyBotStopped',
    'notifyPositionsClosed',
    'notifyTradesClosed',
    'viberNotificationsEnabled',
    'viberTradeClosedEnabled',
    'viberBotStoppedEnabled',
    'viberCapitalChangeEnabled',
  ] as const;
  for (const key of booleanKeys) {
    const value = cleanBoolean(draft[key], settings[key]);
    if (value !== undefined) next[key] = value;
  }
  const poll = cleanNumber(draft.notificationsPollSeconds, settings.notificationsPollSeconds);
  if (poll !== undefined) next.notificationsPollSeconds = poll;
  if (draft.viberFrequency !== undefined && draft.viberFrequency !== settings.viberFrequency) {
    next.viberFrequency = draft.viberFrequency;
  }
  const digestTime = cleanString(draft.viberDigestTime, settings.viberDigestTime);
  if (digestTime !== undefined) next.viberDigestTime = digestTime;
  return next;
}

export function normalizeAiDraft(
  draft: Partial<AiDraft>,
  settings: AiSettings | undefined,
  serverAudioMaxMb: number | undefined,
): Partial<AiDraft> {
  const next: Partial<AiDraft> = {};
  if (settings) {
    const enabled = cleanBoolean(draft.enabled, settings.enabled);
    if (enabled !== undefined) next.enabled = enabled;
    const model = cleanString(draft.model, settings.model);
    if (model !== undefined) next.model = model;
    if (draft.reasoning !== undefined && draft.reasoning !== settings.reasoning) {
      next.reasoning = draft.reasoning;
    }
    const temperature = cleanNumber(draft.temperature, settings.temperature);
    if (temperature !== undefined) next.temperature = temperature;
    const maxTokens = cleanNumber(draft.maxTokens, settings.maxTokens);
    if (maxTokens !== undefined) next.maxTokens = maxTokens;
    const fallback = cleanBoolean(draft.fallbackToRaw, settings.fallbackToRaw);
    if (fallback !== undefined) next.fallbackToRaw = fallback;
  } else {
    Object.assign(next, omitUndefined({ ...draft }));
    delete next.apiKey;
    delete next.audioMaxMb;
  }

  const apiKey = draft.apiKey;
  if (apiKey !== undefined && apiKey.trim() !== '') next.apiKey = apiKey;

  if (draft.audioMaxMb !== undefined) {
    if (serverAudioMaxMb === undefined) {
      next.audioMaxMb = draft.audioMaxMb;
    } else {
      const parsed = parseAudioMaxMb(draft.audioMaxMb);
      if (parsed === null || parsed !== serverAudioMaxMb) next.audioMaxMb = draft.audioMaxMb;
    }
  }

  return next;
}

export function normalizeFinanceDraft(
  draft: FinanceDraft,
  server: FinanceDraftServer | undefined,
): FinanceDraft {
  const next: FinanceDraft = {};

  if (draft.rates) {
    const cleanedRates: Partial<Record<FinanceDraftCurrency, string>> = {};
    for (const [lower, currency] of FINANCE_CURRENCIES) {
      const raw = draft.rates[lower];
      if (raw === undefined) continue;
      if (!server) {
        cleanedRates[lower] = raw;
        continue;
      }
      const serverRate = server.rates.find((rate) => rate.currency === currency)?.rate;
      if (serverRate === undefined) {
        if (raw.trim() !== '') cleanedRates[lower] = raw;
      } else if (!decimalStringsEqual(raw, serverRate)) {
        cleanedRates[lower] = raw;
      }
    }
    if (Object.keys(cleanedRates).length > 0) next.rates = cleanedRates;
  }

  if (draft.accounts) {
    const cleanedAccounts: Record<string, { includeInCapital?: boolean; dashboard?: boolean }> = {};
    const serverDashboard = new Set(server?.dashboardAccountIds ?? []);
    for (const [id, flags] of Object.entries(draft.accounts)) {
      if (!flags) continue;
      const cleaned: { includeInCapital?: boolean; dashboard?: boolean } = {};
      if (flags.includeInCapital !== undefined) {
        if (!server) {
          cleaned.includeInCapital = flags.includeInCapital;
        } else {
          const account = server.accounts.find((item) => item.id === id);
          if (!account || flags.includeInCapital !== account.includeInCapital) {
            cleaned.includeInCapital = flags.includeInCapital;
          }
        }
      }
      if (flags.dashboard !== undefined) {
        if (!server) {
          cleaned.dashboard = flags.dashboard;
        } else if (flags.dashboard !== serverDashboard.has(id)) {
          cleaned.dashboard = flags.dashboard;
        }
      }
      if (Object.keys(cleaned).length > 0) cleanedAccounts[id] = cleaned;
    }
    if (Object.keys(cleanedAccounts).length > 0) next.accounts = cleanedAccounts;
  }

  return next;
}
