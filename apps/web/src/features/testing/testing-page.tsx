import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BotCreateRequest,
  BotStrategyTemplate,
  BotStatsPeriod,
  BotSummary,
  BotToken,
  BotUpdateRequest,
} from '@nexter/contracts';
import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { compressTokenIcon } from '@/lib/image';
import { fetchSandboxPresets } from '@/lib/sandbox-presets-api';
import { filterBySearch } from '@/lib/search';
import { formToParams, paramsToForm } from '@/lib/strategy-params';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import {
  closeTradingBotPositions,
  createTradingBot,
  deleteTradingBot,
  fetchBotStrategies,
  fetchTradingBot,
  fetchTradingBotStats,
  fetchTradingBots,
  fetchWatchlist,
  fetchWatchlistGroups,
  startTradingBot,
  stopTradingBot,
  updateTradingBot,
} from '@/lib/api';
import { useRuntimeSettings, useTokenSettings } from '../settings/use-settings';
import { BotStatsCards } from './bot-stats-cards';
import { BotDetailSection } from './testing-page/bot-detail-section';
import { BotFormDrawer } from './testing-page/bot-form-drawer';
import { BotsSection } from './testing-page/bots-section';
import {
  compareBots,
  defaultParams,
  emptyBotForm,
  type BotFormState,
  type BotTokenOption,
  type Sort,
  type StaticProjection,
} from './testing-page/helpers';
import { StrategyDetailDrawer } from './testing-page/strategy-detail-drawer';

export function TestingPage() {
  const runtime = useRuntimeSettings();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [sort, setSort] = useState<Sort>('pnl');
  const [statsPeriod, setStatsPeriod] = useState<BotStatsPeriod>('today');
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
    queryKey: ['trading-bots', statsPeriod],
    queryFn: () => fetchTradingBots(false, statsPeriod),
    refetchInterval: 15_000,
  });
  const botStats = useQuery({
    queryKey: ['trading-bots-stats', statsPeriod],
    queryFn: () => fetchTradingBotStats(statsPeriod),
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
  const tokenOptions: BotTokenOption[] = [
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
  const sortedBots = [...(bots.data?.data ?? [])].sort((a, b) => compareBots(a, b, sort));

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
    void queryClient.invalidateQueries({ queryKey: ['trading-bots-stats'] });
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
    <div className="space-y-6">
      <BotStatsCards
        stats={botStats.data}
        period={statsPeriod}
        onPeriodChange={setStatsPeriod}
        loading={botStats.isPending}
        error={
          botStats.isError
            ? toRussianError(botStats.error, 'Не удалось загрузить статистику роботов')
            : undefined
        }
        onRetry={() => void botStats.refetch()}
      />

      {actionError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {actionError}
        </div>
      ) : null}

      <BotsSection
        sort={sort}
        onSortChange={setSort}
        botsPending={bots.isPending}
        botsIsError={bots.isError}
        botsError={bots.error}
        onRetry={() => void bots.refetch()}
        sortedBots={sortedBots}
        busy={busy}
        onCreateBot={openCreateBot}
        onOpenBotDetail={openBotDetail}
        onEditBot={(bot) => void openEditBot(bot)}
        onDuplicateBot={(bot) => void openDuplicateBot(bot)}
        onStartBot={(id) => startMutation.mutate(id)}
        onStopBot={(id) => stopMutation.mutate(id)}
      />

      <BotFormDrawer
        open={botDialogOpen}
        onClose={closeBotDialog}
        editingBot={editingBot}
        botForm={botForm}
        setBotForm={setBotForm}
        presetId={presetId}
        onPresetChange={applyPreset}
        presets={promotedPresets.data?.presets ?? []}
        templates={templates}
        selectedTemplate={selectedTemplate}
        onChangeStrategy={changeStrategy}
        iconUploading={iconUploading}
        botIconInputRef={botIconInputRef}
        onBotIconFile={(file) => void handleBotIconFile(file)}
        onOpenStrategyDetail={setStrategyDetail}
        staticProjection={staticProjection}
        robotGroup={robotGroup}
        tokenSearch={tokenSearch}
        onTokenSearchChange={setTokenSearch}
        watchlistGroupsPending={watchlistGroups.isPending}
        watchlistPending={watchlist.isPending}
        watchlistGroupsIsError={watchlistGroups.isError}
        watchlistIsError={watchlist.isError}
        watchlistGroupsError={watchlistGroups.error}
        watchlistError={watchlist.error}
        tokenOptions={tokenOptions}
        visibleTokenEntries={visibleTokenEntries}
        botError={botError}
        createPending={createBotMutation.isPending}
        updatePending={updateBotMutation.isPending}
        onSubmit={submitBot}
      />

      <StrategyDetailDrawer strategy={strategyDetail} onClose={() => setStrategyDetail(null)} />

      <BotDetailSection
        botId={detailBotId}
        open={detailOpen}
        onClose={closeBotDetail}
        onEdit={openEditBotFromDetail}
        onDuplicate={openDuplicateBotFromDetail}
        onStart={(id) => startMutation.mutate(id)}
        onStop={(id) => stopMutation.mutate(id)}
        onClosePositions={(id) => closePositionsMutation.mutate(id)}
        onArchive={(id) => archiveMutation.mutate(id)}
        busy={busy}
      />
    </div>
  );
}
