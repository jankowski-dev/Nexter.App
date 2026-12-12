import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { FilterIcon, SortIcon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Textarea } from '@/components/ui/textarea';
import { TokenIcon } from '@/components/token-icon';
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
import { formatPrice, formatUsd } from '@/lib/format';
import { useConfirm } from '@/lib/confirm';
import { useRuntimeSettings, useTokenSettings } from '../settings/use-settings';
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { filterBySearch } from '@/lib/search';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { compressTokenIcon } from '@/lib/image';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  BotCreateRequest,
  BotStrategyTemplate,
  BotSummary,
  BotToken,
  BotUpdateRequest,
} from '@nexter/contracts';
import { BotDetailDrawer } from './bot-detail-drawer';
import { fetchSandboxPresets } from '../sandbox/sandbox-api';
import { BotCard } from './bot-card';
import { BotIcon } from './bot-icon';
import { BotStrategyTabs } from './bot-strategy-tabs';
import { StrategyIcon } from './strategy-icon';
import { StrategyParamInputs } from './strategy-param-inputs';
import { formatStrategyParamValue, formToParams, paramsToForm } from './strategy-params';

type Sort = 'pnl' | 'equity' | 'profitFactor';

type BotFormState = {
  name: string;
  description: string;
  icon: string | null;
  strategyKey: string;
  strategyParams: Record<string, string>;
  tokenAssetIds: string[];
  budgetUsd: string;
  maxPositions: string;
  positionSizePct: string;
  feeBps: string;
  slippageBps: string;
  maxDailyLossPct: string;
  cooldownMinutes: string;
};

const sortOptions: Array<{ value: Sort; label: string }> = [
  { value: 'pnl', label: 'По P&L' },
  { value: 'equity', label: 'По капиталу' },
  { value: 'profitFactor', label: 'По профит-фактору' },
];

type BotStatusFilter = 'all' | 'running' | 'stopped' | 'draft';

const statusFilterOptions: Array<{ value: BotStatusFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'running', label: 'Работают' },
  { value: 'stopped', label: 'Остановлены' },
  { value: 'draft', label: 'Черновики' },
];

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
    description: '',
    icon: null,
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
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [sort, setSort] = useState<Sort>('pnl');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BotStatusFilter>('all');
  const [strategyFilter, setStrategyFilter] = useState<string | null>(null);
  const [botDialogOpen, setBotDialogOpen] = useState(false);
  const [presetId, setPresetId] = useState('');
  const [editingBot, setEditingBot] = useState<BotSummary | null>(null);
  const [duplicateOfBotId, setDuplicateOfBotId] = useState<string | null>(null);
  const [botForm, setBotForm] = useState<BotFormState>(emptyBotForm());
  const [editingTokens, setEditingTokens] = useState<BotToken[]>([]);
  const [tokenSearch, setTokenSearch] = useState('');
  const [iconUploading, setIconUploading] = useState(false);
  const botIconInputRef = useRef<HTMLInputElement>(null);
  const [botError, setBotError] = useState<string | null>(null);
  const [strategyDetail, setStrategyDetail] = useState<BotStrategyTemplate | null>(null);
  const [detailBotId, setDetailBotId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [returnToDetailBotId, setReturnToDetailBotId] = useState<string | null>(null);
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
  const watchlistGroups = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
    enabled: botDialogOpen,
  });
  const tokenSettings = useTokenSettings(botDialogOpen);
  const promotedPresets = useQuery({
    queryKey: ['sandbox-presets', 'promoted'],
    queryFn: () => fetchSandboxPresets({ status: 'promoted', includeArchived: false }),
    enabled: botDialogOpen,
    staleTime: 30_000,
  });
  const groups = watchlistGroups.data?.groups ?? [];
  const defaultGroup = groups.find((group) => group.isDefault) ?? groups[0] ?? null;
  const robotGroupId = tokenSettings.data?.robotGroupId ?? defaultGroup?.id ?? null;
  const robotGroup = groups.find((group) => group.id === robotGroupId) ?? defaultGroup ?? null;
  const watchlist = useQuery({
    queryKey: ['trading-bot-tokens', robotGroupId],
    queryFn: () => fetchWatchlist(false, undefined, robotGroupId ?? undefined, 100),
    enabled: Boolean(robotGroupId) && botDialogOpen,
  });

  const templates = strategies.data?.data ?? [];
  const tokenEntries = watchlist.data?.data ?? [];
  const tokenOptions = [
    ...tokenEntries.map((entry) => ({
      assetId: entry.asset.id,
      symbol: entry.asset.symbol,
      name: entry.asset.name,
      chainCode: entry.asset.chainCode,
      logoUrl: entry.logoUrl ?? entry.asset.logoUrl,
      outsideGroup: false,
    })),
    ...editingTokens
      .filter((token) => !tokenEntries.some((entry) => entry.asset.id === token.assetId))
      .map((token) => ({
        assetId: token.assetId,
        symbol: token.symbol,
        name: token.name,
        chainCode: token.chainCode,
        logoUrl: token.logoUrl,
        outsideGroup: true,
      })),
  ];
  const visibleTokenEntries = filterBySearch(tokenOptions, tokenSearch, (entry) => [
    entry.symbol,
    entry.name,
    entry.chainCode,
  ]);
  const selectedTemplate = templates.find((template) => template.key === botForm.strategyKey);
  const staticProjection = (() => {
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
  const filteredBots = allBots
    .filter((bot) => statusFilter === 'all' || bot.status === statusFilter)
    .filter((bot) => strategyFilter === null || bot.strategy.key === strategyFilter);
  const sortedBots = filterBySearch(filteredBots, search, (bot) => [bot.name]).sort((a, b) =>
    compareBots(a, b, sort),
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
      setReturnToDetailBotId(null);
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
      setReturnToDetailBotId(null);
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
    setReturnToDetailBotId(null);
    if (strategies.isError) {
      notify(toRussianError(strategies.error, 'Не удалось загрузить стратегии'), true);
      return;
    }
    setEditingBot(null);
    setEditingTokens([]);
    setDuplicateOfBotId(null);
    setBotForm(emptyBotForm(templates[0], runtime));
    setTokenSearch('');
    setBotError(null);
    setBotDialogOpen(true);
  }

  async function openDuplicateBot(bot: BotSummary): Promise<void> {
    setDetailOpen(false);
    setReturnToDetailBotId(null);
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
    setEditingTokens(detail.tokens);
    setDuplicateOfBotId(bot.id);
    setBotForm({
      name: `${detail.bot.name} (копия)`,
      description: detail.bot.description,
      icon: detail.bot.icon,
      strategyKey: detail.strategy.key,
      strategyParams: paramsToForm(detail.strategyParams),
      tokenAssetIds: detail.tokens.map((token) => token.assetId),
      budgetUsd: detail.bot.budgetUsd,
      maxPositions: String(detail.bot.maxPositions),
      positionSizePct: String(detail.bot.positionSizePct),
      feeBps: String(detail.bot.feeBps),
      slippageBps: String(detail.bot.slippageBps),
      maxDailyLossPct: String(detail.bot.maxDailyLossPct),
      cooldownMinutes: String(detail.bot.cooldownMinutes),
    });
    setTokenSearch('');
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
    setEditingTokens(detail.tokens);
    setDuplicateOfBotId(null);
    setBotForm({
      name: detail.bot.name,
      description: detail.bot.description,
      icon: detail.bot.icon,
      strategyKey: detail.strategy.key,
      strategyParams: paramsToForm(detail.strategyParams),
      tokenAssetIds: detail.tokens.map((token) => token.assetId),
      budgetUsd: detail.bot.budgetUsd,
      maxPositions: String(detail.bot.maxPositions),
      positionSizePct: String(detail.bot.positionSizePct),
      feeBps: String(detail.bot.feeBps),
      slippageBps: String(detail.bot.slippageBps),
      maxDailyLossPct: String(detail.bot.maxDailyLossPct),
      cooldownMinutes: String(detail.bot.cooldownMinutes),
    });
    setTokenSearch('');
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
    setReturnToDetailBotId(null);
  }

  function closeBotDialog() {
    setBotDialogOpen(false);
    setBotError(null);
    setDuplicateOfBotId(null);
    const id = returnToDetailBotId;
    if (id) {
      setReturnToDetailBotId(null);
      window.setTimeout(() => {
        setDetailBotId(id);
        setDetailOpen(true);
      }, 250);
    }
  }

  function openEditBotFromDetail(bot: BotSummary) {
    const id = bot.id;
    setDetailOpen(false);
    setReturnToDetailBotId(id);
    window.setTimeout(() => {
      void openEditBot(bot).then((opened) => {
        if (opened) return;
        setReturnToDetailBotId(null);
        setDetailBotId(id);
        setDetailOpen(true);
      });
    }, 250);
  }

  function changeStrategy(key: string) {
    const template = templates.find((item) => item.key === key);
    setBotForm((current) => ({
      ...current,
      strategyKey: key,
      strategyParams: paramsToForm(template?.defaultParams ?? defaultParams),
    }));
  }

  async function handleBotIconFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setIconUploading(true);
    setBotError(null);
    try {
      const icon = await compressTokenIcon(file);
      setBotForm((current) => ({ ...current, icon }));
    } catch (error) {
      setBotError(error instanceof Error ? error.message : 'Не удалось загрузить иконку');
    } finally {
      setIconUploading(false);
      if (botIconInputRef.current) botIconInputRef.current.value = '';
    }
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
      description: botForm.description.trim(),
      icon: botForm.icon,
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

  return (
    <div className="space-y-4">
      <PageHeader
        title="Trading"
        actions={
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
            <WorkspaceMenu
              label="Фильтр"
              icon={<FilterIcon />}
              value={statusFilter}
              options={statusFilterOptions}
              onChange={setStatusFilter}
            />
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button onClick={openCreateBot}>Добавить робота</Button>
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {actionError}
        </div>
      ) : null}

      <BotStrategyTabs bots={allBots} value={strategyFilter} onChange={setStrategyFilter} />

      {bots.isPending ? (
        <LoadingRows rows={6} />
      ) : bots.isError ? (
        <ErrorState
          message={toRussianError(bots.error, 'Не удалось загрузить роботов')}
          onRetry={() => void bots.refetch()}
        />
      ) : allBots.length === 0 ? (
        <Card>
          <CardTitle>Роботов пока нет</CardTitle>
          <CardDescription>
            Добавьте робота, выберите встроенную стратегию, токены и бюджет.
          </CardDescription>
          <Button className="mt-4" onClick={openCreateBot}>
            Добавить робота
          </Button>
        </Card>
      ) : sortedBots.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600">Ничего не найдено.</p>
        </Card>
      ) : (
        <div className="space-y-2">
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

      <Drawer
        open={botDialogOpen}
        onClose={closeBotDialog}
        title={editingBot ? 'Настройки робота' : 'Новый робот'}
        description="Бумажный портфель. Реальные свопы не выполняются."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeBotDialog}>
              Отмена
            </Button>
            <Button
              onClick={submitBot}
              disabled={
                createBotMutation.isPending ||
                updateBotMutation.isPending ||
                !botForm.name.trim() ||
                botForm.tokenAssetIds.length === 0
              }
            >
              {editingBot ? 'Сохранить' : 'Создать'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-zinc-600">
              Название
              <Input
                className="mt-1"
                value={botForm.name}
                onChange={(event) => setBotForm({ ...botForm, name: event.target.value })}
                placeholder="Momentum BSC"
              />
            </label>
            {!editingBot ? (
              <label className="block text-sm text-zinc-600">
                Пресет из песочницы
                <Select
                  className="mt-1"
                  value={presetId}
                  onChange={(event) => applyPreset(event.target.value)}
                >
                  <option value="">Без пресета</option>
                  {(promotedPresets.data?.presets ?? []).map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </Select>
                <span className="mt-1 block text-[11px] text-zinc-500">
                  Заполняет стратегию и параметры; их можно изменить до создания.
                </span>
              </label>
            ) : null}

            <label className="block text-sm text-zinc-600">
              Стратегия
              <Select
                className="mt-1"
                value={botForm.strategyKey}
                onChange={(event) => changeStrategy(event.target.value)}
              >
                {templates.map((template) => (
                  <option key={template.key} value={template.key}>
                    {template.name}
                  </option>
                ))}
              </Select>
              {selectedTemplate ? (
                <p className="mt-1 text-[11px] leading-4 text-zinc-500">
                  {selectedTemplate.description}
                </p>
              ) : null}
              {selectedTemplate?.key === 'static_limit' ? (
                <p className="mt-1 text-[11px] leading-4 text-amber-700">
                  Для «Статичного лимита» нужен ровно один токен. Цены покупки, стопа и тейка
                  задаются в USD.
                </p>
              ) : null}
            </label>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <BotIcon
                icon={botForm.icon}
                strategyIcon={selectedTemplate?.icon ?? 'beaker'}
                className="h-12 w-12"
                alt=""
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-zinc-800">Иконка робота</div>
                <div className="text-xs text-zinc-500">
                  По умолчанию используется иконка стратегии. Можно загрузить свою.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={() => botIconInputRef.current?.click()}
                  disabled={iconUploading}
                >
                  {iconUploading ? 'Загружаю…' : 'Загрузить иконку'}
                </Button>
                {botForm.icon ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-8 px-3 text-xs"
                    onClick={() => setBotForm((current) => ({ ...current, icon: null }))}
                  >
                    Сбросить
                  </Button>
                ) : null}
              </div>
            </div>
            <input
              ref={botIconInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              aria-label="Файл иконки робота"
              onChange={(event) => void handleBotIconFile(event.target.files?.[0])}
            />
          </div>
          <label className="block text-sm text-zinc-600">
            Описание
            <Textarea
              className="mt-1"
              value={botForm.description}
              onChange={(event) => setBotForm({ ...botForm, description: event.target.value })}
              placeholder="Что тестируем и на каком рынке"
            />
          </label>

          {selectedTemplate ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-medium text-zinc-800">
                  Параметры стратегии · {selectedTemplate.name}
                </div>
                <button
                  type="button"
                  className="text-xs text-emerald-700 hover:underline"
                  onClick={() => setStrategyDetail(selectedTemplate)}
                >
                  Что это за стратегия?
                </button>
              </div>
              <StrategyParamInputs
                template={selectedTemplate}
                values={botForm.strategyParams}
                onChange={(key, value) =>
                  setBotForm((current) => ({
                    ...current,
                    strategyParams: { ...current.strategyParams, [key]: value },
                  }))
                }
              />
              {staticProjection ? (
                <div className="mt-3 rounded-lg border border-zinc-200 bg-white px-3 py-2">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                    Расчёт одной позиции
                  </div>
                  <div className="mt-1 grid gap-1 text-xs sm:grid-cols-3">
                    <div className="text-zinc-600">
                      В позиции:{' '}
                      <span className="font-medium text-zinc-900">
                        {formatUsd(staticProjection.allocation.toFixed(2))}
                      </span>
                    </div>
                    <div className="text-red-700">
                      Стоп: −{formatUsd(staticProjection.loss.toFixed(2))} (−
                      {staticProjection.lossPct.toFixed(2)}%)
                    </div>
                    <div className="text-emerald-700">
                      Тейк: +{formatUsd(staticProjection.profit.toFixed(2))} (+
                      {staticProjection.profitPct.toFixed(2)}%)
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400">
                    Без комиссии и проскальзывания. Цена покупки —{' '}
                    {formatPrice(String(Number(botForm.strategyParams.buyPriceUsd)))}.
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm text-zinc-600">
                Токены из группы «{robotGroup?.name ?? 'Избранное'}»
              </div>
              <div className="text-xs text-zinc-500">Выбрано: {botForm.tokenAssetIds.length}</div>
            </div>
            <Input
              className="mt-2"
              value={tokenSearch}
              onChange={(event) => setTokenSearch(event.target.value)}
              placeholder="Поиск: символ, название или сеть"
              aria-label="Поиск токена"
            />
            <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 p-2">
              {watchlistGroups.isPending || watchlist.isPending ? (
                <p className="text-xs text-zinc-500">Загрузка токенов…</p>
              ) : watchlistGroups.isError || watchlist.isError ? (
                <p className="text-xs text-red-700">
                  {toRussianError(
                    watchlist.error ?? watchlistGroups.error,
                    'Не удалось загрузить Базу токенов',
                  )}
                </p>
              ) : tokenOptions.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  В группе «{robotGroup?.name ?? 'Избранное'}» нет активных токенов.
                </p>
              ) : visibleTokenEntries.length === 0 ? (
                <p className="text-xs text-zinc-500">Ничего не найдено.</p>
              ) : (
                visibleTokenEntries.map((entry) => {
                  const checked = botForm.tokenAssetIds.includes(entry.assetId);
                  return (
                    <label
                      key={entry.assetId}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-zinc-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBotForm((current) => ({
                            ...current,
                            tokenAssetIds: checked
                              ? current.tokenAssetIds.filter((id) => id !== entry.assetId)
                              : [...current.tokenAssetIds, entry.assetId],
                          }))
                        }
                      />
                      <TokenIcon
                        logoUrl={entry.logoUrl}
                        symbol={entry.symbol}
                        className="h-5 w-5 text-[9px]"
                      />
                      <span className="font-medium">{entry.symbol}</span>
                      <span className="truncate text-xs text-zinc-500">{entry.name}</span>
                      {entry.outsideGroup ? <Badge tone="warning">вне группы</Badge> : null}
                      <span className="ml-auto shrink-0 text-xs text-zinc-400">
                        {entry.chainCode}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <p className="mt-1 text-[11px] leading-4 text-zinc-500">
              Если у токена есть открытая позиция, после удаления из робота она останется до
              закрытия, но новые позиции по нему открываться не будут.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm text-zinc-600">
              Бюджет, USD
              <Input
                className="mt-1"
                type="number"
                min={100}
                step={100}
                value={botForm.budgetUsd}
                onChange={(event) => setBotForm({ ...botForm, budgetUsd: event.target.value })}
                disabled={Boolean(editingBot)}
              />
            </label>
            <label className="block text-sm text-zinc-600">
              Макс. позиций
              <Input
                className="mt-1"
                type="number"
                min={1}
                max={20}
                value={botForm.maxPositions}
                onChange={(event) => setBotForm({ ...botForm, maxPositions: event.target.value })}
              />
            </label>
            <label className="block text-sm text-zinc-600">
              Размер позиции, %
              <Input
                className="mt-1"
                type="number"
                min={1}
                max={100}
                value={botForm.positionSizePct}
                onChange={(event) =>
                  setBotForm({ ...botForm, positionSizePct: event.target.value })
                }
              />
            </label>
            <label className="block text-sm text-zinc-600">
              Пауза после сделки, мин
              <Input
                className="mt-1"
                type="number"
                min={0}
                max={1440}
                value={botForm.cooldownMinutes}
                onChange={(event) =>
                  setBotForm({ ...botForm, cooldownMinutes: event.target.value })
                }
              />
              <p className="mt-1 text-[11px] leading-4 text-zinc-500">
                Не даёт докупать токен чаще указанного времени. Продажи не блокирует.
              </p>
            </label>
            <label className="block text-sm text-zinc-600">
              Комиссия, bps
              <Input
                className="mt-1"
                type="number"
                min={0}
                max={500}
                value={botForm.feeBps}
                onChange={(event) => setBotForm({ ...botForm, feeBps: event.target.value })}
              />
            </label>
            <label className="block text-sm text-zinc-600">
              Проскальзывание, bps
              <Input
                className="mt-1"
                type="number"
                min={0}
                max={500}
                value={botForm.slippageBps}
                onChange={(event) => setBotForm({ ...botForm, slippageBps: event.target.value })}
              />
            </label>
            <label className="block text-sm text-zinc-600">
              Дневной лимит убытка, %
              <Input
                className="mt-1"
                type="number"
                min={0}
                max={100}
                value={botForm.maxDailyLossPct}
                onChange={(event) =>
                  setBotForm({ ...botForm, maxDailyLossPct: event.target.value })
                }
              />
            </label>
          </div>
          {botError ? <p className="text-sm text-red-700">{botError}</p> : null}
        </div>
      </Drawer>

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
        busy={busy}
      />
    </div>
  );
}
