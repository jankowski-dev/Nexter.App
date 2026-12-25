import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { FolderIcon, PencilIcon, PlayIcon, SortIcon, StopIcon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import {
  deleteTradingBot,
  closeTradingBotPositions,
  createTradingBot,
  fetchBotStrategies,
  fetchTradingBot,
  fetchTradingBots,
  fetchWatchlist,
  fetchWatchlistGroups,
  startTradingBot,
  stopTradingBot,
  updateTradingBot,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useConfirm } from '@/lib/confirm';
import { useUi2Scope } from '@/lib/ui-v2';
import { useSignalDesign } from '@/lib/design';
import { formatSignedUsd, formatUsd } from '@/lib/format';
import { OmIcon } from '@/components/ui/om-icons';
import { TradingSectionLayout } from '../trading/trading-section-layout';
import { useRuntimeSettings, useTokenSettings } from '../settings/use-settings';
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { filterBySearch } from '@/lib/search';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useEffect, useState, type ReactNode } from 'react';
import type {
  BotCreateRequest,
  BotStrategyTemplate,
  BotSummary,
  BotUpdateRequest,
} from '@nexter/contracts';
import { BotDetailDrawer } from './bot-detail-drawer';
import { BotFormDrawer, type BotFormState, type StaticProjection } from './bot-form-drawer';
import { fetchSandboxPresets } from '../sandbox/sandbox-api';
import { BotCard } from './bot-card';
import { BotUptimeText } from './bot-uptime';
import { StrategyIcon } from './strategy-icon';
import {
  fmt,
  num,
  signed,
  SignalIcon,
  SignalPageFrame,
  SignalSearchInput,
  SignalTokenAvatar,
  tokenColor,
} from '../trading/signal-trading-ui';
import { formatStrategyParamValue, formToParams, paramsToForm } from './strategy-params';

type Sort =
  'pnl' | 'equity' | 'profitFactor' | 'today_desc' | 'total_desc' | 'budget_desc' | 'name';

const sortOptions: Array<{ value: Sort; label: string }> = [
  { value: 'pnl', label: 'По PL' },
  { value: 'equity', label: 'По капиталу' },
  { value: 'profitFactor', label: 'По профит-фактору' },
];

const signalSortOptions: Array<{ value: Sort; label: string }> = [
  { value: 'today_desc', label: 'По PL за сегодня' },
  { value: 'total_desc', label: 'По PL за всё время' },
  { value: 'budget_desc', label: 'По бюджету' },
  { value: 'name', label: 'По имени' },
];

type BotStatusFilter = 'all' | 'running' | 'stopped' | 'draft';

const statusFilterOptions: Array<{ value: BotStatusFilter; label: string }> = [
  { value: 'all', label: 'Все роботы' },
  { value: 'running', label: 'Работают' },
  { value: 'stopped', label: 'Остановлены' },
  { value: 'draft', label: 'Черновики' },
];

const statusFilterIcons = {
  all: <FolderIcon className="h-4 w-4" />,
  running: <PlayIcon className="h-4 w-4" />,
  stopped: <StopIcon className="h-4 w-4" />,
  draft: <PencilIcon className="h-4 w-4" />,
} as const;

const defaultParams: Record<string, unknown> = {};

function emptyBotForm(
  template?: BotStrategyTemplate,
  defaults?: {
    botDefaultBudgetUsd: string;
    botDefaultMaxPositions: number;
    botDefaultPositionSizePct: number;
    botDefaultFeeBps: number;
    botDefaultSlippageBps: number;
    botDefaultDailyLossPct: number;
    botDefaultCooldownMinutes: number;
  },
): BotFormState {
  return {
    name: '',
    strategyKey: template?.key ?? 'momentum_breakout',
    strategyParams: paramsToForm(template?.defaultParams ?? defaultParams),
    tokenAssetIds: [],
    budgetUsd: defaults?.botDefaultBudgetUsd ?? '1000',
    maxPositions: String(defaults?.botDefaultMaxPositions ?? 5),
    positionSizePct: String(defaults?.botDefaultPositionSizePct ?? 20),
    feeBps: String(defaults?.botDefaultFeeBps ?? 25),
    slippageBps: String(defaults?.botDefaultSlippageBps ?? 10),
    maxDailyLossPct: String(defaults?.botDefaultDailyLossPct ?? 10),
    cooldownMinutes: String(defaults?.botDefaultCooldownMinutes ?? 15),
  };
}

function compareBots(a: BotSummary, b: BotSummary, sort: Sort): number {
  if (sort === 'name') return a.name.localeCompare(b.name);
  if (sort === 'today_desc') {
    return new Decimal(b.todayStats.plUsd).comparedTo(a.todayStats.plUsd);
  }
  if (sort === 'total_desc') {
    return new Decimal(b.stats.totalPnlUsd).comparedTo(a.stats.totalPnlUsd);
  }
  if (sort === 'budget_desc') {
    return new Decimal(b.budgetUsd).comparedTo(a.budgetUsd);
  }
  if (sort === 'profitFactor') {
    const left = a.stats.profitFactor;
    const right = b.stats.profitFactor;
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return new Decimal(right).comparedTo(left);
  }
  const field = sort === 'pnl' ? 'totalPnlUsd' : 'equityUsd';
  return new Decimal(b.stats[field]).comparedTo(a.stats[field]);
}

export function TestingPage({ sectionTabs }: { sectionTabs?: ReactNode }) {
  const runtime = useRuntimeSettings();
  const tokenSettings = useTokenSettings();
  const ui2 = useUi2Scope();
  const signal = useSignalDesign();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [sort, setSort] = useState<Sort>(signal ? 'today_desc' : 'pnl');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BotStatusFilter>('all');
  const [botDialogOpen, setBotDialogOpen] = useState(false);
  const [presetId, setPresetId] = useState('');
  const [editingBot, setEditingBot] = useState<BotSummary | null>(null);
  const [duplicateOfBotId, setDuplicateOfBotId] = useState<string | null>(null);
  const [botForm, setBotForm] = useState<BotFormState>(emptyBotForm());
  const [tokenGroupId, setTokenGroupId] = useState<string | null>(null);
  const [tokenGroupInitialized, setTokenGroupInitialized] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);
  const [strategyDetail, setStrategyDetail] = useState<BotStrategyTemplate | null>(null);
  const [detailBotId, setDetailBotId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useAutoDismissNotice(actionError, () => setActionError(null), 8000);

  const strategies = useQuery({
    queryKey: ['trading-bot-strategies'],
    queryFn: fetchBotStrategies,
    staleTime: 5 * 60_000,
  });
  const bots = useQuery({
    queryKey: ['trading-bots'],
    queryFn: () => fetchTradingBots(false),
    refetchInterval: 15_000,
  });
  const botDetails = useQueries({
    queries: ((bots.data?.data ?? []) as BotSummary[]).map((bot) => ({
      queryKey: ['trading-bot', bot.id],
      queryFn: () => fetchTradingBot(bot.id),
      enabled: signal,
      staleTime: 30_000,
    })),
  });
  const tokensByBotId = new Map<string, string[]>();
  ((bots.data?.data ?? []) as BotSummary[]).forEach((bot, index) => {
    const detail = botDetails[index]?.data;
    if (detail) {
      tokensByBotId.set(
        bot.id,
        detail.tokens.filter((token) => token.enabled !== false).map((token) => token.symbol),
      );
    }
  });
  const watchlistGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
    enabled: botDialogOpen,
  });
  const promotedPresets = useQuery({
    queryKey: ['sandbox-presets', 'promoted'],
    queryFn: () => fetchSandboxPresets({ status: 'promoted', includeArchived: false }),
    enabled: botDialogOpen,
    staleTime: 30_000,
  });
  const groups = watchlistGroups.data?.groups ?? [];
  const defaultGroup = groups.find((group) => group.isDefault) ?? groups[0] ?? null;
  const watchlist = useQuery({
    queryKey: ['trading-bot-tokens'],
    queryFn: () => fetchWatchlist(false, undefined, undefined, 100),
    enabled: botDialogOpen,
  });

  const templates = strategies.data?.data ?? [];
  const allTokenEntries = watchlist.data?.data ?? [];
  const tokensInGroup = tokenGroupId
    ? allTokenEntries.filter((entry) => entry.groupIds.includes(tokenGroupId))
    : [];
  const selectedTemplate = templates.find((template) => template.key === botForm.strategyKey);
  const groupName = groups.find((group) => group.id === tokenGroupId)?.name ?? null;
  const tokenLoading = watchlistGroups.isPending || watchlist.isPending;
  const tokenError =
    watchlistGroups.isError || watchlist.isError
      ? toRussianError(
          watchlist.error ?? watchlistGroups.error,
          'Не удалось загрузить Базу токенов',
        )
      : null;
  const staticProjection: StaticProjection = (() => {
    if (selectedTemplate?.key !== 'static_limit') return null;
    const buy = Number(botForm.strategyParams.buyPriceUsd);
    const stop = Number(botForm.strategyParams.stopPriceUsd);
    const take = Number(botForm.strategyParams.takeProfitPriceUsd);
    const budget = Number(botForm.budgetUsd);
    const sizePct = Number(botForm.positionSizePct);
    if (
      !Number.isFinite(buy) ||
      !Number.isFinite(stop) ||
      !Number.isFinite(take) ||
      !Number.isFinite(budget) ||
      !Number.isFinite(sizePct) ||
      buy <= 0 ||
      stop <= 0 ||
      take <= 0 ||
      budget <= 0 ||
      sizePct <= 0 ||
      stop >= buy ||
      take <= buy
    ) {
      return null;
    }
    const allocation = (budget * sizePct) / 100;
    const quantity = allocation / buy;
    const loss = quantity * (buy - stop);
    const profit = quantity * (take - buy);
    return {
      allocation,
      loss,
      profit,
      lossPct: (loss / allocation) * 100,
      profitPct: (profit / allocation) * 100,
    };
  })();
  const allBots = bots.data?.data ?? [];
  const filteredBots = allBots.filter(
    (bot) => statusFilter === 'all' || bot.status === statusFilter,
  );
  const sortedBots = filterBySearch(filteredBots, search, (bot) => [
    bot.name,
    bot.strategy.name,
    ...(tokensByBotId.get(bot.id) ?? []),
  ]).sort((a, b) => compareBots(a, b, sort));
  const botsKpi = allBots.reduce(
    (acc, bot) => ({
      budget: acc.budget.plus(new Decimal(bot.stats.budgetUsd || '0')),
      capital: acc.capital.plus(new Decimal(bot.stats.equityUsd || '0')),
      pnl: acc.pnl.plus(new Decimal(bot.stats.totalPnlUsd || '0')),
      running: acc.running + (bot.status === 'running' ? 1 : 0),
      stopped: acc.stopped + (bot.status === 'stopped' ? 1 : 0),
    }),
    {
      budget: new Decimal(0),
      capital: new Decimal(0),
      pnl: new Decimal(0),
      running: 0,
      stopped: 0,
    },
  );

  useEffect(() => {
    if (!botDialogOpen || templates.length === 0) return;
    if (templates.some((template) => template.key === botForm.strategyKey)) return;
    const first = templates[0];
    setBotForm((current) => ({
      ...current,
      strategyKey: first.key,
      strategyParams: paramsToForm(first.defaultParams),
    }));
  }, [botDialogOpen, templates, botForm.strategyKey]);

  useEffect(() => {
    if (!botDialogOpen) {
      setTokenGroupInitialized(false);
      return;
    }
    if (tokenGroupInitialized) return;
    if (watchlistGroups.isPending || watchlist.isPending || tokenSettings.isPending) return;
    const currentGroupHasSelected =
      tokenGroupId !== null &&
      allTokenEntries.some(
        (entry) =>
          entry.groupIds.includes(tokenGroupId) && botForm.tokenAssetIds.includes(entry.asset.id),
      );
    if (currentGroupHasSelected) {
      setTokenGroupInitialized(true);
      return;
    }
    const selectedEntry = botForm.tokenAssetIds
      .map((id) => allTokenEntries.find((entry) => entry.asset.id === id))
      .find((entry) => Boolean(entry));
    const configuredGroupId = tokenSettings.data?.robotGroupId ?? null;
    const configuredGroup =
      configuredGroupId && groups.some((group) => group.id === configuredGroupId)
        ? configuredGroupId
        : null;
    const preferred =
      selectedEntry?.groupIds.find((id) => groups.some((group) => group.id === id)) ??
      selectedEntry?.groupId ??
      configuredGroup ??
      defaultGroup?.id ??
      groups[0]?.id ??
      null;
    setTokenGroupId(preferred);
    setTokenGroupInitialized(true);
  }, [
    botDialogOpen,
    tokenGroupInitialized,
    watchlistGroups.isPending,
    watchlist.isPending,
    tokenSettings.isPending,
    tokenSettings.data?.robotGroupId,
    allTokenEntries,
    groups,
    defaultGroup,
    tokenGroupId,
    botForm.tokenAssetIds,
  ]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['trading-bots'] });
    void queryClient.invalidateQueries({ queryKey: ['trading-bot'] });
    void queryClient.invalidateQueries({ queryKey: ['trading-bot-trades'] });
    void queryClient.invalidateQueries({ queryKey: ['trading-bot-events'] });
    void queryClient.invalidateQueries({ queryKey: ['trading-bot-equity'] });
    void queryClient.invalidateQueries({ queryKey: ['trading-bot-signals'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
  };

  const createBotMutation = useMutation({
    mutationFn: (body: BotCreateRequest) => createTradingBot(body),
    onSuccess: (created) => {
      setBotDialogOpen(false);
      setBotError(null);
      notify('Бот создан. Запустите его, чтобы начать бумажную торговлю.');
      setDetailBotId(created.bot.id);
      setDetailOpen(true);
      invalidate();
    },
    onError: (err) => setBotError(toRussianError(err, 'Не удалось создать бота')),
  });

  const updateBotMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: BotUpdateRequest }) =>
      updateTradingBot(id, body),
    onSuccess: () => {
      closeBotDialog();
      notify('Настройки бота сохранены.');
      invalidate();
    },
    onError: (err) => setBotError(toRussianError(err, 'Не удалось сохранить бота')),
  });

  const startMutation = useMutation({
    mutationFn: startTradingBot,
    onSuccess: () => {
      notify('Бот запущен.');
      invalidate();
    },
    onError: (err) => notify(toRussianError(err, 'Не удалось запустить бота'), true),
  });
  const stopMutation = useMutation({
    mutationFn: stopTradingBot,
    onSuccess: () => {
      notify('Бот остановлен.');
      invalidate();
    },
    onError: (err) => notify(toRussianError(err, 'Не удалось остановить бота'), true),
  });
  const closePositionsMutation = useMutation({
    mutationFn: closeTradingBotPositions,
    onSuccess: () => {
      notify('Все позиции закрыты, бот остановлен.');
      invalidate();
    },
    onError: (err) => notify(toRussianError(err, 'Не удалось закрыть позиции'), true),
  });
  const archiveMutation = useMutation({
    mutationFn: deleteTradingBot,
    onSuccess: () => {
      setDetailOpen(false);
      notify('Бот и его телеметрия удалены.');
      invalidate();
    },
    onError: (err) => notify(toRussianError(err, 'Не удалось удалить бота'), true),
  });

  function notify(message: string, isError = false) {
    if (!isError) return;
    setActionError(message);
  }

  function applyPreset(presetIdValue: string): void {
    setPresetId(presetIdValue);
    if (!presetIdValue) return;
    const preset = (promotedPresets.data?.presets ?? []).find((item) => item.id === presetIdValue);
    if (!preset) return;
    setBotForm((current) => ({
      ...current,
      strategyKey: preset.strategyKey,
      strategyParams: paramsToForm(preset.params),
    }));
  }

  function openCreateBot() {
    setPresetId('');
    if (strategies.isError) {
      notify(toRussianError(strategies.error, 'Не удалось загрузить стратегии'), true);
      return;
    }
    setEditingBot(null);
    setDuplicateOfBotId(null);
    setTokenGroupInitialized(false);
    setTokenGroupId(tokenSettings.data?.robotGroupId ?? defaultGroup?.id ?? null);
    setBotForm(emptyBotForm(templates[0], runtime));
    setBotError(null);
    setBotDialogOpen(true);
  }

  async function openDuplicateBot(bot: BotSummary): Promise<void> {
    if (strategies.isError) {
      notify(toRussianError(strategies.error, 'Не удалось загрузить стратегии'), true);
      return;
    }
    let detail;
    try {
      detail = await fetchTradingBot(bot.id);
    } catch (error) {
      notify(toRussianError(error, 'Не удалось загрузить настройки бота'), true);
      return;
    }
    setEditingBot(null);
    setDuplicateOfBotId(bot.id);
    setTokenGroupInitialized(false);
    setBotForm({
      name: `${detail.bot.name} (копия)`,
      strategyKey: detail.strategy.key,
      strategyParams: paramsToForm(detail.strategyParams),
      tokenAssetIds: detail.tokens.map((token) => token.assetId),
      budgetUsd: new Decimal(detail.bot.budgetUsd).toFixed(),
      maxPositions: String(detail.bot.maxPositions),
      positionSizePct: String(detail.bot.positionSizePct),
      feeBps: String(detail.bot.feeBps),
      slippageBps: String(detail.bot.slippageBps),
      maxDailyLossPct: String(detail.bot.maxDailyLossPct),
      cooldownMinutes: String(detail.bot.cooldownMinutes),
    });
    setBotError(null);
    setBotDialogOpen(true);
  }

  function openDuplicateBotFromDetail(bot: BotSummary): void {
    void openDuplicateBot(bot);
  }

  async function openEditBot(bot: BotSummary): Promise<boolean> {
    if (bot.status === 'running') {
      if (
        !(await confirm({
          title: 'Остановить робота?',
          description:
            'Чтобы открыть настройки, робота нужно остановить. Открытые позиции и история сохранятся.',
          confirmLabel: 'Остановить и открыть',
          variant: 'primary',
        }))
      ) {
        return false;
      }
      try {
        await stopMutation.mutateAsync(bot.id);
      } catch {
        return false;
      }
    }
    let detail;
    try {
      detail = await fetchTradingBot(bot.id);
    } catch (error) {
      notify(toRussianError(error, 'Не удалось загрузить настройки бота'), true);
      return false;
    }
    setEditingBot(detail.bot);
    setDuplicateOfBotId(null);
    setTokenGroupInitialized(false);
    setBotForm({
      name: detail.bot.name,
      strategyKey: detail.strategy.key,
      strategyParams: paramsToForm(detail.strategyParams),
      tokenAssetIds: detail.tokens.map((token) => token.assetId),
      budgetUsd: new Decimal(detail.bot.budgetUsd).toFixed(),
      maxPositions: String(detail.bot.maxPositions),
      positionSizePct: String(detail.bot.positionSizePct),
      feeBps: String(detail.bot.feeBps),
      slippageBps: String(detail.bot.slippageBps),
      maxDailyLossPct: String(detail.bot.maxDailyLossPct),
      cooldownMinutes: String(detail.bot.cooldownMinutes),
    });
    setBotError(null);
    setBotDialogOpen(true);
    return true;
  }

  function openBotDetail(id: string) {
    setDetailBotId(id);
    setDetailOpen(true);
  }

  function closeBotDetail() {
    setDetailOpen(false);
  }

  function closeBotDialog() {
    setBotDialogOpen(false);
    setBotError(null);
    setDuplicateOfBotId(null);
  }

  function openEditBotFromDetail(bot: BotSummary) {
    void openEditBot(bot);
  }

  function submitBot() {
    setBotError(null);
    if (!botForm.name.trim()) {
      setBotError('Укажите название робота.');
      return;
    }
    const template = templates.find((item) => item.key === botForm.strategyKey);
    if (!template) {
      setBotError('Выберите стратегию.');
      return;
    }
    if (botForm.tokenAssetIds.length === 0) {
      setBotError('Выберите хотя бы один токен.');
      return;
    }
    const budget = Number(botForm.budgetUsd);
    if (!editingBot && (!Number.isFinite(budget) || budget < 100 || budget % 100 !== 0)) {
      setBotError('Бюджет должен быть от $100 и кратен $100.');
      return;
    }

    let strategyParams: Record<string, unknown>;
    try {
      strategyParams = formToParams(template.paramFields, botForm.strategyParams);
    } catch (error) {
      setBotError(error instanceof Error ? error.message : 'Некорректные параметры стратегии');
      return;
    }

    const common = {
      name: botForm.name.trim(),
      strategyKey: template.key,
      strategyParams,
      tokenAssetIds: botForm.tokenAssetIds,
      maxPositions: Number(botForm.maxPositions),
      positionSizePct: Number(botForm.positionSizePct),
      feeBps: Number(botForm.feeBps),
      slippageBps: Number(botForm.slippageBps),
      maxDailyLossPct: Number(botForm.maxDailyLossPct),
      cooldownMinutes: Number(botForm.cooldownMinutes),
    };

    if (editingBot) {
      updateBotMutation.mutate({ id: editingBot.id, body: common });
      return;
    }

    createBotMutation.mutate({
      ...common,
      budgetUsd: botForm.budgetUsd,
      ...(duplicateOfBotId ? { duplicateOfBotId } : {}),
    });
  }

  const busy =
    startMutation.isPending ||
    stopMutation.isPending ||
    closePositionsMutation.isPending ||
    archiveMutation.isPending;

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      <WorkspaceMenu
        label="Сортировка"
        icon={<SortIcon />}
        value={sort}
        options={sortOptions}
        onChange={setSort}
      />
      <Input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Поиск робота по названию"
        aria-label="Поиск роботов"
        className="h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[300px] xl:w-[340px]"
      />
    </div>
  );

  const tabActions = <Button onClick={openCreateBot}>Добавить робота</Button>;

  const filters = (
    <FilterTabs
      value={statusFilter}
      onChange={setStatusFilter}
      ariaLabel="Фильтр роботов"
      options={statusFilterOptions.map((item) => ({
        ...item,
        icon: statusFilterIcons[item.value],
        testId: `robots-tab-${item.value}`,
        count: allBots.filter((bot) => item.value === 'all' || bot.status === item.value).length,
      }))}
    />
  );

  const notice = actionError ? (
    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      {actionError}
    </div>
  ) : null;

  const listContent = (
    <>
      {bots.isPending ? (
        <LoadingRows rows={6} />
      ) : bots.isError ? (
        <ErrorState
          message={toRussianError(bots.error, 'Не удалось загрузить роботов')}
          onRetry={() => void bots.refetch()}
        />
      ) : allBots.length === 0 ? (
        signal ? (
          <Card className="st-panel">
            <div className="st-empty">
              <span className="st-empty-icon" aria-hidden="true">
                <OmIcon name="shield-check" className="h-5 w-5" />
              </span>
              <b>Роботов пока нет</b>
              <span>Добавьте робота, выберите встроенную стратегию, токены и бюджет.</span>
              <Button className="mt-2 h-9 px-3.5 text-xs" onClick={openCreateBot}>
                Добавить робота
              </Button>
            </div>
          </Card>
        ) : (
          <Card>
            <CardTitle>Роботов пока нет</CardTitle>
            <CardDescription>
              Добавьте робота, выберите встроенную стратегию, токены и бюджет.
            </CardDescription>
            <Button className="mt-4" onClick={openCreateBot}>
              Добавить робота
            </Button>
          </Card>
        )
      ) : sortedBots.length === 0 ? (
        signal ? (
          <Card className="st-panel">
            <div className="st-empty">
              <b>Ничего не найдено.</b>
              <span>Измените поисковый запрос или выберите другой фильтр.</span>
            </div>
          </Card>
        ) : (
          <Card>
            <p className="text-sm text-zinc-600">Ничего не найдено.</p>
          </Card>
        )
      ) : (
        <div className={signal ? 'st-bots-grid' : 'space-y-2'}>
          {sortedBots.map((bot) => (
            <BotCard
              key={bot.id}
              bot={bot}
              busy={busy}
              onOpen={() => openBotDetail(bot.id)}
              onEdit={() => void openEditBot(bot)}
              onDuplicate={() => void openDuplicateBot(bot)}
              onStart={() => startMutation.mutate(bot.id)}
              onStop={() => stopMutation.mutate(bot.id)}
            />
          ))}
        </div>
      )}
    </>
  );

  return (
    <>
      {signal ? (
        <SignalPageFrame
          active="robots"
          title="Роботы"
          actions={
            <button type="button" className="fa-btn primary" onClick={openCreateBot}>
              <SignalIcon name="plus" size={14} /> Добавить робота
            </button>
          }
        >
          {notice ? (
            <div className="fa-inline-note warn" role="alert">
              <SignalIcon name="info" size={14} />
              <span>{actionError}</span>
            </div>
          ) : null}
          <div className="fa-summary-strip">
            <div className="fa-kpi">
              <small>Роботов</small>
              <b>{allBots.length}</b>
              <span className="sub">
                {botsKpi.running} работают · {botsKpi.stopped} остановлены
              </span>
            </div>
            <div className="fa-kpi">
              <small>Бюджет</small>
              <b>{fmt(num(botsKpi.budget.toString()), 0)} $</b>
              <span className="sub">суммарный лимит</span>
            </div>
            <div className="fa-kpi">
              <small>Капитал</small>
              <b>{fmt(num(botsKpi.capital.toString()))} $</b>
              <span className="sub">текущая оценка</span>
            </div>
            <div className="fa-kpi">
              <small>PL за всё время</small>
              <b className={botsKpi.pnl.gt(0) ? 'pos' : botsKpi.pnl.lt(0) ? 'neg' : undefined}>
                {signed(num(botsKpi.pnl.toString()))} $
              </b>
              <span className="sub">бумажный результат</span>
            </div>
          </div>
          <div className="fa-toolbar">
            <div className="fa-pill-row">
              {statusFilterOptions.map((item) => {
                const count = allBots.filter(
                  (bot) => item.value === 'all' || bot.status === item.value,
                ).length;
                return (
                  <button
                    key={item.value}
                    type="button"
                    className={`fa-pill${statusFilter === item.value ? ' active' : ''}`}
                    aria-pressed={statusFilter === item.value}
                    data-testid={`robots-tab-${item.value}`}
                    onClick={() => setStatusFilter(item.value)}
                  >
                    {item.label}
                    <span className="c">{count}</span>
                  </button>
                );
              })}
            </div>
            <span className="fa-spacer" />
            <SignalSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Поиск робота или стратегии…"
              ariaLabel="Поиск роботов"
            />
            <select
              className="fa-select"
              aria-label="Сортировка роботов"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
            >
              {signalSortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {bots.isPending ? (
            <div className="fa-bot-grid">
              <div className="fa-empty" style={{ gridColumn: '1 / -1' }}>
                Загрузка роботов…
              </div>
            </div>
          ) : bots.isError ? (
            <div className="fa-bot-grid">
              <div className="fa-empty" role="alert" style={{ gridColumn: '1 / -1' }}>
                <b>Не удалось загрузить роботов</b>
                {toRussianError(bots.error, 'Повторите позже')}{' '}
                <button type="button" className="text-link" onClick={() => void bots.refetch()}>
                  Повторить
                </button>
              </div>
            </div>
          ) : (
            <div className="fa-bot-grid">
              {sortedBots.map((bot) => {
                const running = bot.status === 'running';
                const stopped = bot.status === 'stopped';
                const today = num(bot.todayStats.plUsd);
                const total = num(bot.stats.totalPnlUsd);
                const budget = num(bot.budgetUsd);
                const todayReturnPct = budget > 0 ? (today / budget) * 100 : 0;
                const tokens = tokensByBotId.get(bot.id) ?? [];
                const timeout = bot.evaluationTimeframe || '1h';
                const statusLabel = running ? 'работает' : stopped ? 'остановлен' : 'черновик';
                return (
                  <div key={bot.id} className="fa-bot-card">
                    <div className="head">
                      <span
                        className={`fa-ic-square ${running ? 'mint' : stopped ? 'rose' : 'lav'}`}
                        style={{ width: 36, height: 36 }}
                      >
                        <SignalIcon name="robot" size={17} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <h4>{bot.name}</h4>
                        <small>
                          {bot.strategy.name} · {statusLabel} · {timeout} ·{' '}
                          <BotUptimeText startedAt={bot.startedAt} running={running} />
                        </small>
                      </div>
                      <div className="pl">
                        <b className={today >= 0 ? 'pos' : 'neg'}>{signed(today)} $</b>
                        <small>сегодня · {signed(todayReturnPct)}%</small>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {tokens.map((symbol) => (
                        <span
                          key={symbol}
                          className="fa-pill"
                          style={{ height: 25, pointerEvents: 'none' }}
                        >
                          <SignalTokenAvatar symbol={symbol} color={tokenColor(symbol)} /> {symbol}
                        </span>
                      ))}
                      <span className="fa-badge neutral" style={{ marginLeft: 'auto' }}>
                        {timeout}
                      </span>
                    </div>
                    <div className="metric-row">
                      <div>
                        <small>Бюджет</small>
                        <b>{fmt(budget, 0)} $</b>
                      </div>
                      <div>
                        <small>Капитал</small>
                        <b>{fmt(num(bot.stats.equityUsd))} $</b>
                      </div>
                      <div>
                        <small>PL всего</small>
                        <b className={total >= 0 ? 'pos' : 'neg'}>{signed(total)} $</b>
                      </div>
                      <div>
                        <small>PF</small>
                        <b>
                          {bot.stats.profitFactor !== null ? fmt(num(bot.stats.profitFactor)) : '—'}
                        </b>
                      </div>
                      <div>
                        <small>Позиций</small>
                        <b>{bot.stats.openPositions}</b>
                      </div>
                      <div>
                        <small>Сделок</small>
                        <b>{bot.stats.tradesCount}</b>
                      </div>
                      <div>
                        <small>Доля прибыльных</small>
                        <b>
                          {bot.stats.winRate !== null ? `${fmt(num(bot.stats.winRate))}%` : '—'}
                        </b>
                      </div>
                      <div>
                        <small>Сеть</small>
                        <b>BSC</b>
                      </div>
                    </div>
                    <div className="fa-main-action-bar">
                      <button
                        type="button"
                        className="fa-btn sm"
                        aria-label={`Открыть робота ${bot.name}`}
                        onClick={() => openBotDetail(bot.id)}
                      >
                        Открыть
                      </button>
                      <button
                        type="button"
                        className="fa-btn sm"
                        onClick={() => void openEditBot(bot)}
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        className={`fa-btn sm ${running ? '' : 'soft'}`}
                        disabled={busy}
                        onClick={() =>
                          running ? stopMutation.mutate(bot.id) : startMutation.mutate(bot.id)
                        }
                      >
                        {running ? 'Остановить' : 'Запустить'}
                      </button>
                      <span className="fa-spacer" style={{ flex: 1 }} />
                      <span className={`fa-badge ${running ? 'pos' : stopped ? 'neg' : 'lav'}`}>
                        {running ? 'Работает' : stopped ? 'Остановлен' : 'Черновик'}
                      </span>
                    </div>
                  </div>
                );
              })}
              {sortedBots.length === 0 ? (
                <div className="fa-empty" style={{ gridColumn: '1 / -1' }}>
                  {allBots.length === 0 ? (
                    <>
                      <b>Роботов пока нет</b>
                      Добавьте робота, выберите встроенную стратегию, токены и бюджет.
                    </>
                  ) : (
                    <>
                      <b>Роботы не найдены</b>
                      Измените фильтр или создайте нового paper-робота.
                    </>
                  )}
                </div>
              ) : null}
            </div>
          )}

          <div className="fa-inline-note">
            <SignalIcon name="info" size={14} />
            <span>
              Paper-торговля использует только сохранённые котировки и не отправляет ордера на
              биржу. Запуск и остановка робота меняют только локальное paper-состояние.
            </span>
          </div>
        </SignalPageFrame>
      ) : ui2 ? (
        <TradingSectionLayout
          pageTitle="Роботы"
          sectionTabs={sectionTabs}
          headerActions={headerActions}
          tabActions={tabActions}
          filters={filters}
        >
          <div className="space-y-4">
            {notice}
            {signal && allBots.length > 0 ? (
              <div className="st-bots-kpi">
                <div className="st-bot-kpi-card">
                  <small>Роботов</small>
                  <b>{allBots.length}</b>
                  <span>
                    {botsKpi.running} работают · {botsKpi.stopped} остановлены
                  </span>
                </div>
                <div className="st-bot-kpi-card">
                  <small>Бюджет</small>
                  <b>{formatUsd(botsKpi.budget.toFixed(2))}</b>
                  <span>суммарный лимит</span>
                </div>
                <div className="st-bot-kpi-card">
                  <small>Капитал</small>
                  <b>{formatUsd(botsKpi.capital.toFixed(2))}</b>
                  <span>текущая оценка</span>
                </div>
                <div className="st-bot-kpi-card">
                  <small>PL за всё время</small>
                  <b
                    className={
                      botsKpi.pnl.gt(0) ? 'st-pos' : botsKpi.pnl.lt(0) ? 'st-neg' : undefined
                    }
                  >
                    {formatSignedUsd(botsKpi.pnl.toFixed(2))}
                  </b>
                  <span>бумажный результат</span>
                </div>
              </div>
            ) : null}
            {listContent}
            {signal ? (
              <div className="st-inline-note">
                <OmIcon name="info" className="h-4 w-4" />
                <span>
                  Paper-торговля использует только сохранённые котировки и не отправляет ордера на
                  биржу. Запуск и остановка робота меняют только локальное paper-состояние.
                </span>
              </div>
            ) : null}
          </div>
        </TradingSectionLayout>
      ) : (
        <div className="space-y-4">
          <PageHeader title="Trading" actions={headerActions} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0">{sectionTabs}</div>
            <div className="ml-auto flex flex-wrap items-center gap-2">{tabActions}</div>
          </div>
          {notice}
          {filters}
          {listContent}
        </div>
      )}

      <BotDetailDrawer
        botId={detailBotId}
        open={detailOpen}
        onClose={closeBotDetail}
        onEdit={openEditBotFromDetail}
        onDuplicate={openDuplicateBotFromDetail}
        onStart={(id) => startMutation.mutate(id)}
        onStop={(id) => stopMutation.mutate(id)}
        onClosePositions={async (id) => {
          if (
            await confirm({
              title: 'Закрыть все позиции?',
              description:
                'Позиции будут закрыты по текущим котировкам. Бот остановится, сделки сохранятся.',
              confirmLabel: 'Закрыть позиции',
              variant: 'danger',
            })
          ) {
            closePositionsMutation.mutate(id);
          }
        }}
        onArchive={async (id) => {
          if (
            await confirm({
              title: 'Удалить робота?',
              description:
                'Бот будет удалён вместе с историей сделок, событий и телеметрией. Восстановить его нельзя.',
              confirmLabel: 'Удалить',
              variant: 'danger',
            })
          ) {
            archiveMutation.mutate(id);
          }
        }}
        onShowStrategy={(template) => setStrategyDetail(template)}
        busy={busy}
      />

      <BotFormDrawer
        open={botDialogOpen}
        editingBot={editingBot}
        form={botForm}
        setForm={setBotForm}
        templates={templates}
        selectedTemplate={selectedTemplate}
        presetId={presetId}
        presetOptions={(promotedPresets.data?.presets ?? []).map((preset) => ({
          id: preset.id,
          name: preset.name,
        }))}
        onPresetChange={applyPreset}
        groups={groups}
        groupName={groupName}
        tokenGroupId={tokenGroupId}
        onTokenGroupChange={(id) => {
          setTokenGroupId(id);
          setTokenGroupInitialized(true);
        }}
        tokensInGroup={tokensInGroup}
        allTokens={allTokenEntries}
        tokenLoading={tokenLoading}
        tokenError={tokenError}
        onShowStrategy={(template) => setStrategyDetail(template)}
        staticProjection={staticProjection}
        error={botError}
        saving={createBotMutation.isPending || updateBotMutation.isPending}
        onSubmit={submitBot}
        onClose={closeBotDialog}
      />

      <Drawer
        open={Boolean(strategyDetail)}
        onClose={() => setStrategyDetail(null)}
        title={strategyDetail?.name ?? 'Стратегия'}
        titleIcon={
          strategyDetail ? (
            <StrategyIcon icon={strategyDetail.icon} className="h-8 w-8" />
          ) : undefined
        }
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setStrategyDetail(null)}>
            Готово
          </Button>
        }
      >
        {strategyDetail ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={strategyDetail.kind === 'system' ? 'info' : 'warning'}>
                {strategyDetail.kind === 'system' ? 'Системная' : 'Кастомная'}
              </Badge>
              <span className="font-mono text-xs text-zinc-500">{strategyDetail.key}</span>
            </div>
            <Card>
              <CardTitle>Что это</CardTitle>
              <p className="mt-1 text-sm text-zinc-700">{strategyDetail.description}</p>
            </Card>
            <Card>
              <CardTitle>Как работает</CardTitle>
              <p className="mt-1 text-sm leading-6 text-zinc-700">{strategyDetail.guide}</p>
            </Card>
            <Card>
              <CardTitle>Когда лучше использовать</CardTitle>
              <p className="mt-1 text-sm leading-6 text-zinc-700">{strategyDetail.bestFor}</p>
            </Card>
            <Card className="border-amber-200/80 bg-amber-50/50">
              <CardTitle>Риски</CardTitle>
              <p className="mt-1 text-sm leading-6 text-zinc-700">{strategyDetail.risks}</p>
            </Card>
            <Card>
              <CardTitle>Параметры по умолчанию</CardTitle>
              <div className="mt-2 space-y-2">
                {strategyDetail.paramFields.map((field) => {
                  const value = strategyDetail.defaultParams[field.key];
                  return (
                    <div
                      key={field.key}
                      className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-2 last:border-0 last:pb-0"
                    >
                      <div className="text-sm text-zinc-700">
                        {field.label}
                        {field.hint ? (
                          <div className="text-[11px] text-zinc-500">{field.hint}</div>
                        ) : null}
                      </div>
                      <div className="shrink-0 font-mono text-sm text-zinc-900">
                        {formatStrategyParamValue(field, value)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
            <p className="text-xs leading-5 text-zinc-500">
              Стратегия встроена в приложение и не редактируется. Все числовые параметры задаются
              отдельно для каждого робота и для исторического прогона песочницы.
            </p>
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
