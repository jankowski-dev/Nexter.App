import {
  AUDIO_MAX_MB_MAX,
  AUDIO_MAX_MB_MIN,
  type AiSettings,
  type ChartDefaultDays,
  type FinanceFxCurrency,
  type Settings,
  type TokenSettings,
  type UpdateAiSettingsRequest,
  type UpdateSettingsRequest,
  type UpdateTokenSettingsRequest,
} from '@nexter/contracts';

export interface GeneralDraft {
  timezone?: string;
  includeGasInCostBasis?: boolean;
}

export interface InterfacePollDraft {
  dashboardPollSeconds?: string;
  portfolioPollSeconds?: string;
  watchlistPollSeconds?: string;
  reportsPollSeconds?: string;
}

export interface TasksDraft {
  taskReminderLeadMinutes?: string;
  taskDefaultDueTime?: string;
}

export interface NotesDraft {
  autosaveIntervalSeconds?: string;
}

export interface TradingDraft {
  swapDefaultSlippageBps?: string;
  swapMaxSlippageBps?: string;
  swapMaxPriceImpactBps?: string;
  swapMaxGasUsd?: string;
  swapQuoteTtlSeconds?: string;
  marketQuoteIntervalSeconds?: string;
  marketCoinGeckoIntervalSeconds?: string;
  marketMinLiquidityUsd?: string;
  chartDefaultDays?: string;
  chartHistoryRefreshHours?: string;
  botTickIntervalSeconds?: string;
  botQuoteMaxAgeSeconds?: string;
  botDefaultBudgetUsd?: string;
  botDefaultMaxPositions?: string;
  botDefaultPositionSizePct?: string;
  botDefaultFeeBps?: string;
  botDefaultSlippageBps?: string;
  botDefaultDailyLossPct?: string;
  botDefaultCooldownMinutes?: string;
}

export interface TokensDraft {
  buyGroupId?: string;
  robotGroupId?: string;
}

export interface NotificationsDraft {
  notifyBotStopped?: boolean;
  notifyPositionsClosed?: boolean;
  notifyTradesClosed?: boolean;
  notificationsPollSeconds?: string;
  viberNotificationsEnabled?: boolean;
  viberTradeClosedEnabled?: boolean;
  viberBotStoppedEnabled?: boolean;
  viberCapitalChangeEnabled?: boolean;
  viberFrequency?: 'instant' | 'hourly' | 'daily';
  viberDigestTime?: string;
}

export interface AiDraft {
  enabled?: boolean;
  model?: string;
  reasoning?: 'fast' | 'reasoning';
  temperature?: string;
  maxTokens?: string;
  fallbackToRaw?: boolean;
  apiKey?: string;
  audioMaxMb?: string;
}

export type FinanceDraftCurrency = 'usd' | 'eur' | 'cny';

export interface FinanceDraft {
  rates?: Partial<Record<FinanceDraftCurrency, string>>;
  accounts?: Record<string, { includeInCapital?: boolean; dashboard?: boolean }>;
}

export interface SettingsV3FinanceSave {
  rates: Array<{ currency: FinanceFxCurrency; rate: string }>;
  capital: Array<{ id: string; includeInCapital: boolean }>;
  dashboardAccountIds: string[] | null;
}

export interface SettingsV3FinanceServerState {
  accounts: readonly { id: string; includeInCapital: boolean }[];
  dashboardAccountIds: readonly string[];
  rates: readonly { currency: FinanceFxCurrency; rate: string }[];
}

const FINANCE_CURRENCIES: ReadonlyArray<readonly [FinanceDraftCurrency, FinanceFxCurrency]> = [
  ['usd', 'USD'],
  ['eur', 'EUR'],
  ['cny', 'CNY'],
];

const TRADING_INT_FIELDS = [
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

const TRADING_DECIMAL_FIELDS = [
  'swapMaxGasUsd',
  'marketMinLiquidityUsd',
  'botDefaultBudgetUsd',
] as const;

const CHART_DAYS: readonly ChartDefaultDays[] = [30, 90, 180, 365];
const POLL_FIELDS = [
  'dashboardPollSeconds',
  'portfolioPollSeconds',
  'watchlistPollSeconds',
  'reportsPollSeconds',
] as const;

function parseNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function isEmptyPatch(patch: object): boolean {
  return Object.keys(patch).length === 0;
}

export function buildGeneralPatch(
  settings: Settings,
  draft: GeneralDraft,
): UpdateSettingsRequest | null {
  const patch: UpdateSettingsRequest = {};
  if (draft.timezone !== undefined) {
    const timezone = draft.timezone.trim();
    if (timezone !== settings.timezone) patch.timezone = timezone;
  }
  if (
    draft.includeGasInCostBasis !== undefined &&
    draft.includeGasInCostBasis !== settings.includeGasInCostBasis
  ) {
    patch.includeGasInCostBasis = draft.includeGasInCostBasis;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildInterfacePollPatch(
  settings: Settings,
  draft: InterfacePollDraft,
): UpdateSettingsRequest | null {
  const patch: UpdateSettingsRequest = {};
  for (const key of POLL_FIELDS) {
    const value = parseNumber(draft[key]);
    if (value !== null && value !== settings[key]) patch[key] = value;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildTasksPatch(
  settings: Settings,
  draft: TasksDraft,
): UpdateSettingsRequest | null {
  const patch: UpdateSettingsRequest = {};
  const reminder = parseNumber(draft.taskReminderLeadMinutes);
  if (reminder !== null && reminder !== settings.taskReminderLeadMinutes) {
    patch.taskReminderLeadMinutes = reminder;
  }
  if (draft.taskDefaultDueTime !== undefined) {
    const dueTime = draft.taskDefaultDueTime.trim();
    if (dueTime !== settings.taskDefaultDueTime) patch.taskDefaultDueTime = dueTime;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildNotesPatch(
  settings: Settings,
  draft: NotesDraft,
): UpdateSettingsRequest | null {
  const patch: UpdateSettingsRequest = {};
  const interval = parseNumber(draft.autosaveIntervalSeconds);
  if (interval !== null && interval !== settings.autosaveIntervalSeconds) {
    patch.autosaveIntervalSeconds = interval;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildTradingSettingsPatch(
  settings: Settings,
  draft: TradingDraft,
): UpdateSettingsRequest | null {
  const patch: UpdateSettingsRequest = {};
  for (const key of TRADING_INT_FIELDS) {
    const value = parseNumber(draft[key]);
    if (value !== null && value !== settings[key]) patch[key] = value;
  }
  if (draft.chartDefaultDays !== undefined) {
    const parsed = parseNumber(draft.chartDefaultDays);
    const days = CHART_DAYS.find((option) => option === parsed);
    if (days !== undefined && days !== settings.chartDefaultDays) patch.chartDefaultDays = days;
  }
  for (const key of TRADING_DECIMAL_FIELDS) {
    if (draft[key] === undefined) continue;
    const value = draft[key].trim();
    if (value !== settings[key]) patch[key] = value;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildTokenSettingsPatch(
  settings: TokenSettings,
  draft: TokensDraft,
): UpdateTokenSettingsRequest | null {
  const patch: UpdateTokenSettingsRequest = {};
  if (draft.buyGroupId !== undefined) {
    const next = draft.buyGroupId.trim() || null;
    if (next !== (settings.buyGroupId ?? null)) patch.buyGroupId = next;
  }
  if (draft.robotGroupId !== undefined) {
    const next = draft.robotGroupId.trim() || null;
    if (next !== (settings.robotGroupId ?? null)) patch.robotGroupId = next;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildNotificationsPatch(
  settings: Settings,
  draft: NotificationsDraft,
): UpdateSettingsRequest | null {
  const patch: UpdateSettingsRequest = {};
  const booleanFields = [
    'notifyBotStopped',
    'notifyPositionsClosed',
    'notifyTradesClosed',
    'viberNotificationsEnabled',
    'viberTradeClosedEnabled',
    'viberBotStoppedEnabled',
    'viberCapitalChangeEnabled',
  ] as const;
  for (const key of booleanFields) {
    const value = draft[key];
    if (value !== undefined && value !== settings[key]) patch[key] = value;
  }
  const pollSeconds = parseNumber(draft.notificationsPollSeconds);
  if (pollSeconds !== null && pollSeconds !== settings.notificationsPollSeconds) {
    patch.notificationsPollSeconds = pollSeconds;
  }
  if (draft.viberFrequency !== undefined && draft.viberFrequency !== settings.viberFrequency) {
    patch.viberFrequency = draft.viberFrequency;
  }
  if (draft.viberDigestTime !== undefined) {
    const digestTime = draft.viberDigestTime.trim();
    if (digestTime !== settings.viberDigestTime) patch.viberDigestTime = digestTime;
  }
  return isEmptyPatch(patch) ? null : patch;
}

export function buildAiUpdateRequest(
  settings: AiSettings,
  draft: AiDraft,
): UpdateAiSettingsRequest | null {
  const request: UpdateAiSettingsRequest = {};
  if (draft.enabled !== undefined && draft.enabled !== settings.enabled) {
    request.enabled = draft.enabled;
  }
  if (draft.model !== undefined) {
    const model = draft.model.trim();
    if (model !== settings.model) request.model = model;
  }
  if (draft.reasoning !== undefined && draft.reasoning !== settings.reasoning) {
    request.reasoning = draft.reasoning;
  }
  const temperature = parseNumber(draft.temperature);
  if (temperature !== null && temperature !== settings.temperature) {
    request.temperature = temperature;
  }
  const maxTokens = parseNumber(draft.maxTokens);
  if (maxTokens !== null && maxTokens !== settings.maxTokens) {
    request.maxTokens = maxTokens;
  }
  if (draft.fallbackToRaw !== undefined && draft.fallbackToRaw !== settings.fallbackToRaw) {
    request.fallbackToRaw = draft.fallbackToRaw;
  }
  const apiKey = draft.apiKey?.trim();
  if (apiKey) request.apiKey = apiKey;
  return isEmptyPatch(request) ? null : request;
}

export function parseAudioMaxMb(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < AUDIO_MAX_MB_MIN || value > AUDIO_MAX_MB_MAX) {
    return null;
  }
  return value;
}

export function buildAudioMaxMbPatch(
  settings: Settings,
  raw: string,
): UpdateSettingsRequest | null {
  const value = parseAudioMaxMb(raw);
  if (value === null || value === settings.audioMaxMb) return null;
  return { audioMaxMb: value };
}

export function buildFinanceSaveRequest(
  server: SettingsV3FinanceServerState,
  draft: FinanceDraft,
): SettingsV3FinanceSave | null {
  const rates: SettingsV3FinanceSave['rates'] = [];
  const serverRates = new Map(server.rates.map((rate) => [rate.currency, rate.rate]));
  for (const [lower, currency] of FINANCE_CURRENCIES) {
    const draftRate = draft.rates?.[lower];
    if (draftRate === undefined) continue;
    const next = draftRate.trim();
    const current = serverRates.get(currency);
    if (current === undefined) {
      if (next !== '') rates.push({ currency, rate: next });
      continue;
    }
    if (next !== current) rates.push({ currency, rate: next });
  }

  const capital: SettingsV3FinanceSave['capital'] = [];
  for (const account of server.accounts) {
    const draftInclude = draft.accounts?.[account.id]?.includeInCapital;
    if (draftInclude !== undefined && draftInclude !== account.includeInCapital) {
      capital.push({ id: account.id, includeInCapital: draftInclude });
    }
  }

  const serverDashboard = new Set(server.dashboardAccountIds);
  const dashboardIds = server.accounts
    .filter((account) => draft.accounts?.[account.id]?.dashboard ?? serverDashboard.has(account.id))
    .map((account) => account.id);
  const dashboardChanged =
    dashboardIds.length !== serverDashboard.size ||
    dashboardIds.some((id) => !serverDashboard.has(id));

  if (rates.length === 0 && capital.length === 0 && !dashboardChanged) return null;
  return { rates, capital, dashboardAccountIds: dashboardChanged ? dashboardIds : null };
}
