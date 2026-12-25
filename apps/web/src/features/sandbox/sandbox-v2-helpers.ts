import type { NavIconName } from '@/components/nav-icon';
import type {
  BotStrategyTemplate,
  SandboxPreset,
  SandboxReplayDecisionAction,
  SandboxReplayDetail,
  SandboxReplayPeriod,
  SandboxReplaySummary,
  SandboxReplayVerdict,
} from '@nexter/contracts';
import { paramsToForm, formatStrategyParamValue } from '../testing/strategy-params';
import { SANDBOX_REPLAY_PERIODS } from './sandbox-replay-helpers';
import { sandboxReplayFormDefaults, type SandboxReplayFormValues } from './sandbox-replay-form';
import { sandboxReplaySettingFields } from './sandbox-replay-settings';

export type SandboxV2WizardStep = 1 | 2 | 3 | 4;

export type SandboxV2Screen = 'journal' | 'library' | 'wizard' | 'tokens' | 'report';

export interface SandboxV2HashRoute {
  screen: SandboxV2Screen;
  replayId: string | null;
}

/**
 * Hash-based sub-route for the Signal sandbox screens so browser back/forward
 * switches between journal, strategies, wizard, coverage and a report.
 * `#strategies` matches the mock deep-link; legacy `#replay`/unknown fall back
 * to the journal.
 */
export function sandboxV2RouteFromHash(hash: string | undefined): SandboxV2HashRoute {
  const raw = (hash ?? '').trim().replace(/^#/, '');
  if (!raw) return { screen: 'journal', replayId: null };
  const [head, ...rest] = raw.split('/');
  const replayId = rest.join('/') || null;
  switch (head) {
    case 'strategies':
    case 'library':
      return { screen: 'library', replayId: null };
    case 'wizard':
      return { screen: 'wizard', replayId: null };
    case 'tokens':
      return { screen: 'tokens', replayId: null };
    case 'report':
      return replayId ? { screen: 'report', replayId } : { screen: 'journal', replayId: null };
    case 'journal':
    default:
      return { screen: 'journal', replayId: null };
  }
}

export function sandboxV2HashForScreen(screen: SandboxV2Screen, replayId?: string | null): string {
  switch (screen) {
    case 'library':
      return '#strategies';
    case 'wizard':
      return '#wizard';
    case 'tokens':
      return '#tokens';
    case 'report':
      return replayId ? `#report/${replayId}` : '#report';
    case 'journal':
    default:
      return '#journal';
  }
}

/**
 * Routes a replay form validation message to the wizard step that owns it.
 * Setting labels are checked before the token keyword so «Экспозиция на токен»
 * stays on step 4 instead of jumping to the token picker.
 */
export function sandboxV2ValidationStep(message: string): SandboxV2WizardStep {
  const trimmed = message.trim();
  if (sandboxReplaySettingFields.some((field) => trimmed.startsWith(`${field.label}:`))) {
    return 4;
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes('токен')) return 2;
  if (/назван|капитал|период/.test(lower)) return 3;
  if (lower.includes('стратег')) return 1;
  return 4;
}

export interface SandboxV2PresetLink {
  id: string;
  name: string | null;
}

/** Keeps the preset link when repeating a replay that was created from a preset. */
export function sandboxV2RepeatPreset(
  detail: Pick<SandboxReplayDetail, 'presetId'>,
  presets: readonly SandboxPreset[],
): SandboxV2PresetLink | null {
  if (!detail.presetId) return null;
  const preset = presets.find((item) => item.id === detail.presetId);
  return { id: detail.presetId, name: preset?.name ?? null };
}

export type SandboxV2JournalFilter = 'all' | 'completed' | 'active' | 'failed' | 'favorites';
export type SandboxV2JournalSort = 'new' | 'return' | 'drawdown';

export const sandboxV2JournalFilters: ReadonlyArray<{
  value: SandboxV2JournalFilter;
  label: string;
}> = [
  { value: 'all', label: 'Все' },
  { value: 'completed', label: 'Завершённые' },
  { value: 'active', label: 'В работе' },
  { value: 'failed', label: 'Ошибки' },
  { value: 'favorites', label: 'Избранные' },
];

export const sandboxV2JournalSortOptions: ReadonlyArray<{
  value: SandboxV2JournalSort;
  label: string;
}> = [
  { value: 'new', label: 'Сначала новые' },
  { value: 'return', label: 'По доходности' },
  { value: 'drawdown', label: 'По просадке' },
];

export const sandboxV2VerdictLabels: Record<SandboxReplayVerdict, string> = {
  none: 'Без вердикта',
  promising: 'Перспективный',
  rejected: 'Отклонён',
  promoted: 'В роботах',
};

export const sandboxV2VerdictTones: Record<
  SandboxReplayVerdict,
  'neutral' | 'success' | 'warning' | 'danger' | 'info'
> = {
  none: 'neutral',
  promising: 'success',
  rejected: 'danger',
  promoted: 'info',
};

const SANDBOX_V2_EXIT_REASON_LABELS: Record<string, string> = {
  STRATEGY_SIGNAL_SELL: 'Сигнал стратегии',
  TREND_PULLBACK_STOP: 'Стоп-лосс',
  TREND_PULLBACK_TRAIL: 'Трейлинг-стоп',
  TREND_PULLBACK_TREND_BREAK: 'Слом тренда',
  RANGE_REVERSION_STOP: 'Стоп-лосс',
  RANGE_REVERSION_MID: 'Возврат к середине',
  RECOVERY_STOP: 'Стоп-лосс',
  RECOVERY_TREND_BREAK: 'Слом тренда',
  MANUAL_CLOSE: 'Ручное закрытие',
  STOP_LOSS: 'Стоп-лосс',
  TAKE_PROFIT: 'Тейк-профит',
};

/** Human-readable Russian label for a trade exit reason code (falls back to the raw code). */
export function sandboxV2ExitReasonLabel(code: string | null | undefined): string {
  if (!code) return '—';
  return SANDBOX_V2_EXIT_REASON_LABELS[code] ?? code;
}

export const sandboxV2PresetStatusLabels: Record<SandboxPreset['status'], string> = {
  draft: 'Черновик',
  testing: 'Тестируется',
  promising: 'Перспективная',
  promoted: 'В роботах',
  archived: 'Архив',
};

export const sandboxV2PresetStatusTones: Record<
  SandboxPreset['status'],
  'neutral' | 'success' | 'warning' | 'danger' | 'info'
> = {
  draft: 'neutral',
  testing: 'info',
  promising: 'success',
  promoted: 'info',
  archived: 'neutral',
};

export const sandboxV2DecisionActionLabels: Record<SandboxReplayDecisionAction, string> = {
  buy: 'Покупка',
  sell: 'Продажа',
  hold: 'Удержание',
  block: 'Блок',
  noop: '—',
};

export const sandboxV2DecisionActionTones: Record<
  SandboxReplayDecisionAction,
  'neutral' | 'success' | 'warning' | 'danger' | 'info'
> = {
  buy: 'success',
  sell: 'info',
  hold: 'neutral',
  block: 'danger',
  noop: 'neutral',
};

export type SandboxV2ReportSection =
  'overview' | 'chart' | 'positions' | 'trades' | 'intents' | 'counterfactuals' | 'config';

export const sandboxV2ReportSections: ReadonlyArray<{
  value: SandboxV2ReportSection;
  label: string;
  icon: NavIconName;
}> = [
  { value: 'overview', label: 'Сводка', icon: 'dashboard' },
  { value: 'chart', label: 'Карта действий', icon: 'statistics' },
  { value: 'positions', label: 'Позиции', icon: 'portfolio' },
  { value: 'trades', label: 'Сделки', icon: 'operations' },
  { value: 'intents', label: 'Журнал интентов', icon: 'notes' },
  { value: 'counterfactuals', label: 'Контрфакты', icon: 'quality' },
  { value: 'config', label: 'Конфиг', icon: 'settings' },
];

export function isSandboxV2Active(status: SandboxReplaySummary['status']): boolean {
  return status === 'queued' || status === 'running';
}

export function matchesSandboxV2Filter(
  replay: SandboxReplaySummary,
  filter: SandboxV2JournalFilter,
): boolean {
  switch (filter) {
    case 'completed':
      return replay.status === 'completed';
    case 'active':
      return replay.status === 'queued' || replay.status === 'running';
    case 'failed':
      return replay.status === 'failed' || replay.status === 'cancelled';
    case 'favorites':
      return replay.favorite;
    default:
      return true;
  }
}

export function sandboxV2JournalCounts(
  replays: readonly SandboxReplaySummary[],
  includeArchived: boolean,
): Record<SandboxV2JournalFilter, number> {
  const base = includeArchived ? replays : replays.filter((replay) => replay.archivedAt === null);
  const counts: Record<SandboxV2JournalFilter, number> = {
    all: base.length,
    completed: 0,
    active: 0,
    failed: 0,
    favorites: 0,
  };
  for (const replay of base) {
    if (replay.status === 'completed') counts.completed += 1;
    if (isSandboxV2Active(replay.status)) counts.active += 1;
    if (replay.status === 'failed' || replay.status === 'cancelled') counts.failed += 1;
    if (replay.favorite) counts.favorites += 1;
  }
  return counts;
}

export interface SandboxV2JournalKpis {
  total: number;
  archived: number;
  active: number;
  completed: number;
  avgReturnPct: number | null;
  bestReturnPct: number | null;
}

export function sandboxV2JournalKpis(
  replays: readonly SandboxReplaySummary[],
): SandboxV2JournalKpis {
  const nonArchived = replays.filter((replay) => replay.archivedAt === null);
  const completed = nonArchived.filter(
    (replay) => replay.status === 'completed' && replay.returnPct !== null,
  );
  const returns = completed
    .map((replay) => Number(replay.returnPct))
    .filter((value) => Number.isFinite(value));
  return {
    total: nonArchived.length,
    archived: replays.length - nonArchived.length,
    active: nonArchived.filter((replay) => isSandboxV2Active(replay.status)).length,
    completed: completed.length,
    avgReturnPct:
      returns.length > 0 ? returns.reduce((sum, value) => sum + value, 0) / returns.length : null,
    bestReturnPct: returns.length > 0 ? Math.max(...returns) : null,
  };
}

function timestampOf(replay: SandboxReplaySummary): string {
  return replay.finishedAt ?? replay.queuedAt ?? replay.createdAt;
}

function searchHaystack(
  replay: SandboxReplaySummary,
  symbolByKey?: ReadonlyMap<string, string>,
  strategyLabelByKey?: ReadonlyMap<string, string>,
): string {
  const tokens = replay.tokenKeys.flatMap((key) => [key, symbolByKey?.get(key) ?? '']);
  return [
    replay.name,
    replay.strategyKey ?? '',
    replay.strategyKey ? (strategyLabelByKey?.get(replay.strategyKey) ?? '') : '',
    ...tokens,
  ]
    .join(' ')
    .toLowerCase();
}

export function sandboxV2FilterReplays(
  replays: readonly SandboxReplaySummary[],
  options: {
    filter: SandboxV2JournalFilter;
    search: string;
    sort: SandboxV2JournalSort;
    includeArchived: boolean;
    symbolByKey?: ReadonlyMap<string, string>;
    strategyLabelByKey?: ReadonlyMap<string, string>;
  },
): SandboxReplaySummary[] {
  const query = options.search.trim().toLowerCase();
  const filtered = replays.filter((replay) => {
    if (!options.includeArchived && replay.archivedAt !== null) return false;
    if (!matchesSandboxV2Filter(replay, options.filter)) return false;
    if (!query) return true;
    return searchHaystack(replay, options.symbolByKey, options.strategyLabelByKey).includes(query);
  });

  const byNew = (a: SandboxReplaySummary, b: SandboxReplaySummary) =>
    timestampOf(b).localeCompare(timestampOf(a));

  return [...filtered].sort((left, right) => {
    if (options.sort === 'return') {
      const a =
        left.status === 'completed' && left.returnPct !== null ? Number(left.returnPct) : null;
      const b =
        right.status === 'completed' && right.returnPct !== null ? Number(right.returnPct) : null;
      if (a === null && b === null) return byNew(left, right);
      if (a === null) return 1;
      if (b === null) return -1;
      return b - a || byNew(left, right);
    }
    if (options.sort === 'drawdown') {
      const a =
        left.status === 'completed' && left.maxDrawdownPct !== null
          ? Number(left.maxDrawdownPct)
          : null;
      const b =
        right.status === 'completed' && right.maxDrawdownPct !== null
          ? Number(right.maxDrawdownPct)
          : null;
      if (a === null && b === null) return byNew(left, right);
      if (a === null) return 1;
      if (b === null) return -1;
      return a - b || byNew(left, right);
    }
    return byNew(left, right);
  });
}

function normalizePeriod(days: number): SandboxReplayPeriod {
  return (SANDBOX_REPLAY_PERIODS as readonly number[]).includes(days)
    ? (days as SandboxReplayPeriod)
    : 180;
}

/** Repeat a replay with the same frozen strategy params and editable settings. */
export function sandboxV2RepeatValues(
  detail: SandboxReplayDetail,
  templates: readonly BotStrategyTemplate[],
): SandboxReplayFormValues {
  const base = sandboxReplayFormDefaults();
  const template = templates.find((item) => item.key === detail.strategyKey) ?? templates[0];
  const strategyKey = detail.strategyKey ?? template?.key ?? base.strategyKey;
  const params = detail.strategyParams ?? template?.defaultParams ?? {};
  return {
    ...base,
    name: `${detail.name} · повтор`.slice(0, 80),
    initialCapitalUsd: detail.initialCapitalUsd,
    tokenKeys: [...detail.tokenKeys],
    periodDays: normalizePeriod(detail.periodDays),
    strategyKey,
    strategyParams: paramsToForm(params),
    maxPositions: String(detail.settings.maxPositions),
    maxTokenExposurePct: String(detail.settings.maxTokenExposurePct),
    cashBufferPct: String(detail.settings.cashBufferPct),
    minOrderUsd: String(detail.settings.minOrderUsd),
    liquidityCapPct: String(detail.paper.liquidityCapPct),
    feeBps: String(detail.paper.feeBps),
    slippageBps: String(detail.paper.slippageBps),
    cooldownHoursAfterStop: String(detail.paper.cooldownHoursAfterStop),
  };
}

export function sandboxV2PresetValues(
  preset: SandboxPreset,
  template: BotStrategyTemplate,
): Pick<SandboxReplayFormValues, 'name' | 'strategyKey' | 'strategyParams'> {
  return {
    name: `${preset.name} · прогон`.slice(0, 80),
    strategyKey: preset.strategyKey,
    strategyParams: paramsToForm({ ...template.defaultParams, ...preset.params }),
  };
}

export interface SandboxV2ParamEntry {
  key: string;
  label: string;
  value: string;
}

export function sandboxV2PresetParamEntries(
  preset: SandboxPreset,
  template: BotStrategyTemplate,
): SandboxV2ParamEntry[] {
  return template.paramFields.map((field) => ({
    key: field.key,
    label: field.label,
    value: formatStrategyParamValue(
      field,
      preset.params[field.key] ?? template.defaultParams[field.key],
    ),
  }));
}

export function sandboxV2StrategyParamEntries(
  template: BotStrategyTemplate | undefined,
  params: Record<string, unknown> | null | undefined,
): SandboxV2ParamEntry[] {
  if (!template) return [];
  return template.paramFields.map((field) => ({
    key: field.key,
    label: field.label,
    value: formatStrategyParamValue(
      field,
      params?.[field.key] ?? template.defaultParams[field.key],
    ),
  }));
}
