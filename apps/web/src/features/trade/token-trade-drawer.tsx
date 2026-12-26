import { Drawer } from '@/components/ui/drawer';
import { TokenIcon } from '@/components/token-icon';
import {
  ApiError,
  buildSwap,
  buildSwapApproval,
  cancelSwap,
  cancelSwapSigning,
  createPendingOrder,
  fetchPortfolioAsset,
  fetchSwapBalances,
  fetchSwapConfig,
  fetchSwapOrder,
  fetchTradeGroup,
  markSwapSigning,
  previewSwap,
  quoteSwap,
  readySwap,
  recoverSwap,
  stepUp,
  submitSwap,
  submitSwapApproval,
  writeOffTradeGroupDust,
  type SwapBuildResponse,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import {
  formatPrice,
  formatTokenAmountCompact,
  formatUsd,
  formatUsdTight,
  normalizeDecimalInput,
} from '@/lib/format';
import { roundTokenAmount } from '@/lib/token-amount';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useWallet } from '@/lib/wallet-context';
import { useRuntimeSettings } from '../settings/use-settings';
import { canWriteOffDust as isDustRemainder, dustRemainingValue } from './dust-writeoff';
import { ManualOrderForm } from './manual-order-form';
import {
  isBuildRetryable,
  isStepUpRequired,
  parseProtectionPct,
  phaseAfterExecutionFailure,
} from './swap-execution';
import {
  nextPhaseFromOrder,
  shouldPollSwapOrder,
  type SwapExecutionPhase,
} from './swap-order-state';
import { AmountSection } from './token-trade-drawer/amount-section';
import { DrawerFooter } from './token-trade-drawer/drawer-footer';
import { QuoteSection } from './token-trade-drawer/quote-section';
import { StatusSection } from './token-trade-drawer/status-section';
import { StepUpDialog } from './token-trade-drawer/step-up-dialog';
import { TradeChannelTabs } from './token-trade-drawer/trade-channel-tabs';
import { TradeDetailsSection } from './token-trade-drawer/trade-details-section';
import { TradeSetupCard } from './token-trade-drawer/trade-setup-card';
import {
  chainIdFor,
  isPositiveDecimal,
  orderPrice,
  priceDifference,
  quoteAssetOptions,
  swapTokenAddress,
  type Mode,
} from './token-trade-drawer/helpers';
import {
  trackWalletRequest,
  WALLET_RESPONSE_TIMEOUT_MS,
  type TrackedWalletRequest,
} from './wallet-request';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Asset, SwapOrderDetail, SwapQuoteRequest, TradeGroupDetail } from '@nexter/contracts';

type Phase = SwapExecutionPhase;
export function TokenTradeDrawer({
  token,
  initialMode = 'buy',
  tradeGroupId: initialTradeGroupId = null,
  tradeGroupIds: initialTradeGroupIds,
  marketPriceUsd = null,
  placement = 'right',
  onClose,
  onCompleted,
}: {
  token: Asset;
  initialMode?: Mode;
  tradeGroupId?: string | null;
  tradeGroupIds?: string[];
  marketPriceUsd?: string | null;
  placement?: 'right' | 'beside';
  onClose: () => void;
  onCompleted?: () => void;
}) {
  const queryClient = useQueryClient();
  const wallet = useWallet();
  const confirm = useConfirm();
  const config = useQuery({ queryKey: ['swap-config'], queryFn: fetchSwapConfig });
  const balances = useQuery({
    queryKey: ['swap-balances', wallet.chain, wallet.address],
    queryFn: () => fetchSwapBalances({ chain: wallet.chain, wallet: wallet.address as string }),
    enabled: Boolean(wallet.connected && wallet.address),
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const balanceBySymbol = new Map(
    (balances.data?.balances ?? []).map((item) => [item.symbol, item.balance]),
  );
  const runtime = useRuntimeSettings();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [channel, setChannel] = useState<'onchain' | 'manual'>('onchain');
  const [stopLossPct, setStopLossPct] = useState('');
  const [takeProfitPct, setTakeProfitPct] = useState('');
  const [delayed, setDelayed] = useState(false);
  const [delayedAmountUsd, setDelayedAmountUsd] = useState(runtime.tradeDefaultBuyAmountUsd);
  const [delayedTriggerPrice, setDelayedTriggerPrice] = useState('');
  const [delayedQuantity, setDelayedQuantity] = useState('');
  const [manualQuoteAmount, setManualQuoteAmount] = useState('');
  const delayedLastEdited = useRef<'price' | 'quantity' | 'amount'>('price');
  const [manualPending, setManualPending] = useState(false);
  const [quoteSymbol, setQuoteSymbol] = useState('USDC');
  const [amount, setAmount] = useState('');
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const requestedGroupIds =
    initialTradeGroupIds && initialTradeGroupIds.length > 0
      ? initialTradeGroupIds
      : initialTradeGroupId
        ? [initialTradeGroupId]
        : [];
  const requestedGroupKey = requestedGroupIds.join(',');
  const [tradeGroupIds, setTradeGroupIds] = useState<string[]>(requestedGroupIds);
  const [trades, setTrades] = useState<TradeGroupDetail[]>([]);
  const trade = trades[0] ?? null;
  const [order, setOrder] = useState<SwapOrderDetail | null>(null);
  const [, setBuild] = useState<SwapBuildResponse | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [stalledKind, setStalledKind] = useState<'approval' | 'swap'>('swap');
  const [recovering, setRecovering] = useState(false);
  const [writingOffDust, setWritingOffDust] = useState(false);
  const [dustDone, setDustDone] = useState(false);
  const recoveryInFlightRef = useRef(false);
  const walletRequestRef = useRef<TrackedWalletRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpCode, setStepUpCode] = useState('');
  const [stepUpError, setStepUpError] = useState<string | null>(null);
  const stepUpResolver = useRef<{
    resolve: () => void;
    reject: (error: Error) => void;
  } | null>(null);
  const mountedRef = useRef(true);
  const onCompletedRef = useRef(onCompleted);
  const handledOrderRef = useRef<string | null>(null);
  const cancelWaitRef = useRef(false);
  const recoveredRef = useRef(false);
  const stopLoss = parseProtectionPct(stopLossPct, 1, 90, 'Стоп-лосс');
  const takeProfit = parseProtectionPct(takeProfitPct, 1, 1000, 'Тейк-профит');
  const protectionError = stopLoss.error ?? takeProfit.error;

  useEffect(() => {
    onCompletedRef.current = onCompleted;
  }, [onCompleted]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 12_000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const chainCode =
    token.chainCode === 'bsc' || token.chainCode === 'ethereum' ? token.chainCode : null;
  const chain =
    chainCode && config.data?.chains.find((item) => item.code === chainCode)
      ? config.data.chains.find((item) => item.code === chainCode)!
      : null;
  const assetAddress = swapTokenAddress(token, config.data);
  const onchainConfigured = Boolean(config.data?.enabled && assetAddress);
  const onchainReason = !config.data?.enabled
    ? 'Ончейн-свопы отключены на сервере'
    : !chain
      ? `Сеть ${token.chainCode} не поддерживается для ончейн-свопов`
      : !token.contractAddress
        ? 'У токена не указан контракт — ончейн-своп невозможен'
        : !assetAddress
          ? 'Токен ещё не в swap-allowlist. Проверьте группу «Избранное», переключатель «Ончейн-свопы» и подождите до минуты.'
          : null;
  const quoteOptions = chainCode ? quoteAssetOptions(config.data, chainCode) : [];
  const quoteAsset = quoteOptions.find((item) => item.symbol === quoteSymbol) ?? quoteOptions[0];
  const quoteAddress = quoteAsset?.address ?? null;
  const tokenIn = mode === 'buy' ? quoteAddress : assetAddress;
  const tokenOut = mode === 'buy' ? assetAddress : quoteAddress;
  const explorerUrl = wallet.address
    ? chainCode === 'ethereum'
      ? `https://etherscan.io/address/${wallet.address}`
      : `https://bscscan.com/address/${wallet.address}`
    : null;
  const allowlistRequired = config.data?.walletAllowlistConfigured ?? false;
  const previewAmount = useDebouncedValue(amount, 800);
  const previewSettled = amount === previewAmount;
  const isMultiClose = trades.length > 1;
  const remainingForSell =
    mode === 'sell' && trades.length > 0
      ? trades.reduce((total, item) => total.plus(item.group.remainingAmount), new Decimal(0))
      : null;
  const enteredAmount = isPositiveDecimal(amount) ? new Decimal(amount) : null;
  const sellExceedsRemaining = Boolean(
    remainingForSell && enteredAmount && enteredAmount.gt(remainingForSell),
  );
  const pendingSubmit = phase === 'submit_failed';
  const executing = !['idle', 'success', 'submit_failed'].includes(phase);
  const closeBlocked = executing || pendingSubmit || stepUpOpen;

  const preview = useQuery({
    queryKey: [
      'token-trade-preview',
      chainCode,
      tokenIn,
      tokenOut,
      previewAmount,
      slippageBps,
      wallet.address,
    ],
    queryFn: ({ signal }) =>
      previewSwap(
        {
          chain: chainCode as 'bsc' | 'ethereum',
          tokenIn: tokenIn as string,
          tokenOut: tokenOut as string,
          amountIn: previewAmount,
          slippageBps: slippageBps ?? config.data?.defaultSlippageBps ?? 50,
          walletAddress: wallet.address ?? undefined,
          ...(mode === 'buy'
            ? {
                stopLossPct: stopLoss.value,
                takeProfitPct: takeProfit.value,
              }
            : {}),
        },
        signal,
      ),
    enabled: Boolean(
      !delayed &&
      phase === 'idle' &&
      channel === 'onchain' &&
      config.data?.enabled &&
      chainCode &&
      tokenIn &&
      tokenOut &&
      isPositiveDecimal(previewAmount) &&
      !sellExceedsRemaining &&
      !protectionError &&
      (!allowlistRequired || wallet.address) &&
      !executing &&
      !pendingSubmit,
    ),
    // No idle polling: every Kyber request counts against a low shared quota.
    // The owner can refresh explicitly, and the API applies a cooldown after 429.
    refetchInterval: false,
    refetchIntervalInBackground: false,
    staleTime: 9_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  useEffect(() => {
    if (previewSettled) return;
    void queryClient.cancelQueries({ queryKey: ['token-trade-preview'] });
  }, [previewSettled, queryClient]);

  const fallbackMarket = useQuery({
    queryKey: ['token-market-price', token.id],
    queryFn: async () => {
      const detail = await fetchPortfolioAsset(token.id);
      return (
        detail.position?.priceUsd ?? detail.quote?.priceUsd ?? detail.prices[0]?.priceUsd ?? null
      );
    },
    refetchInterval: 15_000,
  });
  const effectiveMarketPrice = marketPriceUsd ?? fallbackMarket.data ?? null;

  const remainingValue = trade
    ? dustRemainingValue(
        trade.group.remainingAmount,
        effectiveMarketPrice,
        trade.group.remainingCostBasisUsd,
      )
    : null;
  const canWriteOffDust = Boolean(
    mode !== 'buy' &&
    trade &&
    trades.length === 1 &&
    (trade.group.status === 'open' || trade.group.status === 'partial') &&
    isDustRemainder(
      trade.group.remainingAmount,
      effectiveMarketPrice,
      trade.group.remainingCostBasisUsd,
    ),
  );

  const liveOrder = useQuery({
    queryKey: ['token-trade-order', order?.id],
    queryFn: () => fetchSwapOrder(order!.id),
    // The hash may be attached in the recovery panel on the orders page. Poll
    // while stalled as well, otherwise the drawer never learns about it.
    enabled: shouldPollSwapOrder(phase, order?.id),
    refetchInterval: (query) => {
      if (phase === 'waiting_network') return 2_000;
      if (phase === 'not_found') return 30_000;
      if (phase === 'signing' || phase === 'approval') return 3_000;
      const status = query.state.data?.status;
      if (status === 'SUBMITTED' || status === 'PENDING') return 3_000;
      if (status === 'CONFIRMED' && !query.state.data?.accountingTransactionId) return 2_000;
      return false;
    },
  });

  useEffect(() => {
    const current = liveOrder.data;
    if (!current) return;
    if (
      ![
        'waiting_network',
        'submitting',
        'submit_failed',
        'confirming',
        'accounting',
        'not_found',
        'action_required',
      ].includes(phase)
    )
      return;
    setOrder(current);

    const next = nextPhaseFromOrder(phase, current);

    if (next === 'success') {
      if (handledOrderRef.current === current.id) return;
      handledOrderRef.current = current.id;
      setPhase('success');
      if (mode === 'buy' && current.tradeGroupId) {
        setTradeGroupIds([current.tradeGroupId]);
        void loadTrades([current.tradeGroupId]);
      } else if (mode === 'sell' && tradeGroupIds.length > 0) {
        void loadTrades(tradeGroupIds);
      }
      void queryClient.invalidateQueries({ queryKey: ['positions'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
      void queryClient.invalidateQueries({ queryKey: ['trade-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['operations'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio-asset'] });
      onCompletedRef.current?.();
      return;
    }

    if (next === 'confirming') {
      // The transaction was submitted from another tab or the wallet finally
      // answered. Drop the stalled hash form and continue with confirmation.
      setPhase('confirming');
      setTxHash(current.txHash ?? null);
      setStalledKind('swap');
      setError(null);
      return;
    }

    if (
      next === 'waiting_network' ||
      next === 'accounting' ||
      next === 'not_found' ||
      next === 'action_required'
    ) {
      setPhase(next);
      setTxHash(current.txHash ?? null);
      return;
    }

    if (next === 'idle') {
      if (handledOrderRef.current === current.id) return;
      handledOrderRef.current = current.id;
      setPhase('idle');
      setError(`Своп ${current.status === 'FAILED' ? 'не выполнен' : 'отменён'}.`);
    }
  }, [liveOrder.data, phase, queryClient, mode, tradeGroupIds]);

  useEffect(() => {
    const ids = requestedGroupKey ? requestedGroupKey.split(',') : [];
    if (ids.length > 0) {
      setTradeGroupIds(ids);
      void loadTrades(ids);
    }
  }, [requestedGroupKey]);

  useEffect(() => {
    setDustDone(false);
    setWritingOffDust(false);
  }, [trade?.group.id]);

  useEffect(() => {
    if (mode === 'sell' && trade && !amount) {
      setAmount(roundTokenAmount(trade.group.remainingAmount, effectiveMarketPrice));
    }
  }, [mode, trade, amount, effectiveMarketPrice]);

  useEffect(() => {
    if (tradeGroupIds.length === 0) return;
    const timer = window.setInterval(() => {
      void Promise.all(tradeGroupIds.map((id) => fetchTradeGroup(id)))
        .then((details) => {
          if (mountedRef.current) setTrades(details);
        })
        .catch(() => undefined);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [tradeGroupIds]);

  useEffect(() => {
    if (!config.isPending && !onchainConfigured) setChannel('manual');
  }, [config.isPending, onchainConfigured]);

  useEffect(() => {
    if (isMultiClose) setChannel('onchain');
  }, [isMultiClose]);

  function replaceTrade(detail: TradeGroupDetail): void {
    setTrades((current) => {
      if (current.length === 0) return [detail];
      if (!current.some((item) => item.group.id === detail.group.id)) return current;
      return current.map((item) => (item.group.id === detail.group.id ? detail : item));
    });
  }

  async function loadTrades(groupIds: string[]): Promise<void> {
    try {
      const details = await Promise.all(groupIds.map((id) => fetchTradeGroup(id)));
      if (!mountedRef.current) return;
      setTrades(details);
      setMode('sell');
      const total = details.reduce(
        (sum, detail) => sum.plus(detail.group.remainingAmount),
        new Decimal(0),
      );
      setAmount(roundTokenAmount(total.toString(), effectiveMarketPrice));
    } catch (err) {
      if (mountedRef.current) {
        setError(toRussianError(err, 'Не удалось загрузить данные сделки'));
      }
    }
  }

  function askStepUp(): Promise<void> {
    setStepUpCode('');
    setStepUpError(null);
    setStepUpOpen(true);
    return new Promise((resolve, reject) => {
      stepUpResolver.current = { resolve, reject };
    });
  }

  async function withStepUp<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SWAP_STEP_UP_REQUIRED') {
        await askStepUp();
        return action();
      }
      throw err;
    }
  }

  async function confirmStepUp(): Promise<void> {
    setStepUpError(null);
    try {
      await stepUp(stepUpCode);
      setStepUpOpen(false);
      stepUpResolver.current?.resolve();
      stepUpResolver.current = null;
    } catch (err) {
      setStepUpError(toRussianError(err, 'Не удалось подтвердить TOTP'));
    }
  }

  function cancelStepUp(): void {
    setStepUpOpen(false);
    stepUpResolver.current?.reject(new Error('Подтверждение TOTP отменено'));
    stepUpResolver.current = null;
  }

  async function buildWithRecovery(
    request: SwapQuoteRequest,
  ): Promise<{ quoted: SwapOrderDetail; built: SwapBuildResponse }> {
    let quoted = await quoteSwap(request);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!mountedRef.current) throw new Error('Окно закрыто');
      setOrder(quoted);
      setPhase('building');

      try {
        return { quoted, built: await buildSwap(quoted.id, wallet.address as string) };
      } catch (err) {
        const requiresStepUp = err instanceof ApiError && isStepUpRequired(err.code);
        const retryable = err instanceof ApiError && isBuildRetryable(err.code);
        if (!retryable || attempt === 1) {
          await cancelSwap(quoted.id).catch(() => undefined);
          throw err;
        }

        if (requiresStepUp) {
          try {
            await askStepUp();
          } catch (stepUpError) {
            await cancelSwap(quoted.id).catch(() => undefined);
            throw stepUpError;
          }
        }
        await cancelSwap(quoted.id).catch(() => undefined);
        quoted = await quoteSwap(request);
      }
    }

    throw new Error('Не удалось собрать обмен');
  }

  async function walletHash(request: Promise<string>, kind: 'approval' | 'swap'): Promise<string> {
    const tracked = trackWalletRequest(request, {
      timeoutMs: WALLET_RESPONSE_TIMEOUT_MS,
      onStalled: () => {
        if (!mountedRef.current || recoveredRef.current) return;
        setStalledKind(kind);
        setPhase('waiting_network');
      },
    });
    walletRequestRef.current = tracked;

    try {
      const outcome = await tracked.outcome;
      if (outcome.status === 'error') throw outcome.error;
      return outcome.hash;
    } finally {
      if (walletRequestRef.current === tracked) walletRequestRef.current = null;
    }
  }

  const recoverOnChain = useCallback(
    async (manual: boolean): Promise<void> => {
      if (!order?.id || recoveryInFlightRef.current) return;
      recoveryInFlightRef.current = true;
      if (manual) {
        setRecovering(true);
        setError(null);
      }
      try {
        const recovered = await recoverSwap(order.id);
        if (!mountedRef.current) return;
        setOrder(recovered);
        if (recovered.txHash) {
          setTxHash(recovered.txHash);
          // The wallet RPC may never return the hash after broadcasting. Settle
          // the original wait with the on-chain hash so the execution path does
          // not stay suspended behind the "waiting for wallet" UI.
          if (phase === 'signing' || (phase === 'waiting_network' && stalledKind === 'swap')) {
            walletRequestRef.current?.submitManualHash(recovered.txHash);
          }
        }
        if (['SUBMITTED', 'PENDING', 'CONFIRMED'].includes(recovered.status)) {
          recoveredRef.current = true;
          setPhase('confirming');
          setError(null);
        } else if (manual) {
          setError(
            'Транзакция пока не найдена в сети. Подождите — система проверит её автоматически.',
          );
        }
      } catch (err) {
        if (manual && mountedRef.current) {
          const notFound = err instanceof ApiError && err.code === 'SWAP_RECOVERY_NOT_FOUND';
          setError(
            notFound
              ? 'Транзакция пока не найдена в сети. Подождите — система проверит её автоматически.'
              : toRussianError(err, 'Не удалось найти транзакцию в сети'),
          );
        }
      } finally {
        recoveryInFlightRef.current = false;
        if (mountedRef.current) setRecovering(false);
      }
    },
    [order?.id, phase, stalledKind],
  );

  useEffect(() => {
    const active = phase === 'signing' || (phase === 'waiting_network' && stalledKind === 'swap');
    if (!active || !order?.id) return;
    let cancelled = false;
    // The wallet can broadcast before its RPC response arrives. Check the chain
    // quickly so a confirmed transaction never leaves the wallet-wait UI up.
    const first = window.setTimeout(() => {
      if (!cancelled) void recoverOnChain(false);
    }, 2_000);
    const interval = window.setInterval(() => {
      if (!cancelled) void recoverOnChain(false);
    }, 4_000);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [phase, stalledKind, order?.id, recoverOnChain]);

  async function writeOffDust(): Promise<void> {
    if (!trade || !canWriteOffDust || !remainingValue) return;
    const approved = await confirm({
      title: 'Списать остаток?',
      description: `Остаток ${formatTokenAmountCompact(
        trade.group.remainingAmount,
        8,
      )} ${assetSymbol} стоит около ${formatUsdTight(
        remainingValue.toFixed(2),
      )}. Через KyberSwap его продать нельзя. Списание закроет сделку и учтёт остаточную стоимость как убыток.`,
      confirmLabel: 'Списать остаток',
      variant: 'danger',
    });
    if (!approved) return;

    setWritingOffDust(true);
    setError(null);
    try {
      const updated = await writeOffTradeGroupDust(trade.group.id);
      if (!mountedRef.current) return;
      replaceTrade(updated);
      setDustDone(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['trade-groups'] }),
        queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] }),
        queryClient.invalidateQueries({ queryKey: ['positions'] }),
        queryClient.invalidateQueries({ queryKey: ['operations'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      onCompletedRef.current?.();
    } catch (err) {
      if (mountedRef.current) {
        setError(toRussianError(err, 'Не удалось списать остаток'));
      }
    } finally {
      if (mountedRef.current) setWritingOffDust(false);
    }
  }

  async function execute(): Promise<void> {
    if (!chainCode || !chain || !tokenIn || !tokenOut || !isPositiveDecimal(amount)) {
      setError('Заполните сумму и проверьте сеть.');
      return;
    }
    if (!wallet.connected || !wallet.address) {
      setError('Сначала подключите кошелёк в шапке.');
      return;
    }
    if (!config.data?.enabled || !chain.executionEnabled) {
      setError('On-chain исполнение для этой сети сейчас выключено.');
      return;
    }
    if (protectionError) {
      setError(protectionError);
      return;
    }
    if (mode === 'sell' && tradeGroupIds.length === 0) {
      setError('Не выбрана сделка для продажи.');
      return;
    }

    handledOrderRef.current = null;
    cancelWaitRef.current = false;
    recoveredRef.current = false;
    walletRequestRef.current = null;
    setError(null);
    setPhase('quoting');
    setBuild(null);
    setTxHash(null);

    let activeOrder: SwapOrderDetail | null = null;
    let broadcastHash: string | null = null;

    try {
      const request: SwapQuoteRequest = {
        chain: chainCode,
        tokenIn,
        tokenOut,
        amountIn: amount,
        slippageBps: slippageBps ?? config.data.defaultSlippageBps,
        walletAddress: wallet.address,
        ...(mode === 'sell' && tradeGroupIds.length > 0 ? { closeGroupIds: tradeGroupIds } : {}),
        ...(mode === 'buy'
          ? {
              stopLossPct: stopLoss.value,
              takeProfitPct: takeProfit.value,
            }
          : {}),
      };

      const quotedResult = await buildWithRecovery(request);
      const quoted = quotedResult.quoted;
      let built = quotedResult.built;
      activeOrder = quoted;
      if (!mountedRef.current) return;
      setOrder(quoted);

      if (built.approvalRequired) {
        setPhase('approval');
        try {
          const prepared = await withStepUp(() => buildSwapApproval(quoted.id));
          if (!mountedRef.current) return;
          let approvalHash: string;

          try {
            approvalHash = await walletHash(
              wallet.sendTransaction({
                chainId: chainIdFor(quoted.chain as 'bsc' | 'ethereum'),
                to: prepared.to,
                data: prepared.calldata,
                value: prepared.value,
                gas: prepared.gasLimit ?? undefined,
              }),
              'approval',
            );
          } catch (err) {
            await cancelSwap(quoted.id).catch(() => undefined);
            throw err;
          }

          cancelWaitRef.current = false;
          await submitSwapApproval(prepared.approval.id, approvalHash);
          await wallet.waitForReceipt(approvalHash);
          if (!mountedRef.current) return;
          built = await withStepUp(() => readySwap(quoted.id));
          if (!mountedRef.current) return;
        } catch (err) {
          if (err instanceof ApiError && err.code === 'SWAP_APPROVAL_NOT_REQUIRED') {
            built = await withStepUp(() => readySwap(quoted.id));
          } else {
            throw err;
          }
        }
      }

      if (built.status !== 'READY') {
        built = await withStepUp(() => readySwap(quoted.id));
      }
      if (!built.routerAddress || !built.calldata) {
        throw new Error('Сборка не содержит calldata для подписи');
      }
      if (!mountedRef.current) return;
      setBuild(built);

      setPhase('signing');
      await withStepUp(() => markSwapSigning(quoted.id));
      if (!mountedRef.current) return;

      let hash: string;
      try {
        hash = await walletHash(
          wallet.sendTransaction({
            chainId: chainIdFor(quoted.chain as 'bsc' | 'ethereum'),
            to: built.routerAddress,
            data: built.calldata,
            value: built.transactionValue ?? '0',
            gas: built.gasLimit ?? undefined,
          }),
          'swap',
        );
      } catch (err) {
        await cancelSwapSigning(quoted.id).catch(() => undefined);
        throw err;
      }

      cancelWaitRef.current = false;
      if (!mountedRef.current) return;
      if (recoveredRef.current) {
        // Recovery already adopted the on-chain transaction; do not submit a
        // second time from a late wallet response.
        setPhase('confirming');
        return;
      }
      broadcastHash = hash;
      setTxHash(hash);
      setPhase('submitting');
      await withStepUp(() => submitSwap(quoted.id, hash));
      if (!mountedRef.current) return;
      setPhase('confirming');
    } catch (err) {
      if (!mountedRef.current) return;
      if (recoveredRef.current && activeOrder) {
        setPhase('confirming');
        return;
      }
      if (err instanceof ApiError && err.code === 'SWAP_RATE_LIMITED') {
        if (activeOrder) void cancelSwap(activeOrder.id).catch(() => undefined);
        setPhase('idle');
        const previewRateLimited =
          preview.error instanceof ApiError && preview.error.code === 'SWAP_RATE_LIMITED';
        if (!previewRateLimited) {
          setError(toRussianError(err, 'Провайдер временно ограничил запросы'));
        }
        return;
      }
      const nextPhase = phaseAfterExecutionFailure(Boolean(broadcastHash && activeOrder));
      if (nextPhase === 'submit_failed' && broadcastHash && activeOrder) {
        setTxHash(broadcastHash);
        setOrder(activeOrder);
      } else if (activeOrder) {
        void cancelSwap(activeOrder.id).catch(() => undefined);
      }
      setPhase(nextPhase);
      setError(toRussianError(err, 'Не удалось выполнить обмен'));
    }
  }

  async function cancelWalletWait(): Promise<void> {
    if (
      !(await confirm({
        title: 'Отменить ожидание кошелька?',
        description:
          'Подтвердите, только если запрос отклонён в кошельке. Если транзакция уже подписана, не отменяйте ожидание.',
        confirmLabel: 'Отменить ожидание',
        variant: 'danger',
      }))
    ) {
      return;
    }

    cancelWaitRef.current = true;
    setPhase('idle');
    setError('Ожидание ответа кошелька отменено. Если запрос ещё висит в кошельке, отклоните его.');

    // A signature request has not broadcast anything yet, so it is safe to put the
    // order back to READY. An approval request may already be broadcast; leave it
    // alone and let the wallet response (or expiry/supersede) decide.
    if (order && (phase === 'signing' || (phase === 'waiting_network' && stalledKind === 'swap'))) {
      await cancelSwapSigning(order.id).catch(() => undefined);
    }
  }

  async function retrySubmit(): Promise<void> {
    if (!order || !txHash) return;

    setError(null);
    setPhase('submitting');

    try {
      await withStepUp(() => submitSwap(order.id, txHash));
      if (!mountedRef.current) return;
      setPhase('confirming');
    } catch (err) {
      if (!mountedRef.current) return;

      // The previous submit may have succeeded with a lost response.
      try {
        const current = await fetchSwapOrder(order.id);
        if (mountedRef.current) {
          setOrder(current);
          if (['SUBMITTED', 'PENDING', 'CONFIRMED'].includes(current.status)) {
            setError(null);
            setPhase('confirming');
            return;
          }
          if (['CANCELLED', 'FAILED'].includes(current.status)) {
            setPhase('idle');
            setError('Своп завершился без принятия подписи. Можно начать заново.');
            return;
          }
        }
      } catch {
        // Keep the retry state; the order may still be recoverable.
      }

      if (!mountedRef.current) return;
      setPhase('submit_failed');
      setError(toRussianError(err, 'Не удалось отправить подпись в сеть'));
    }
  }

  const isBuy = mode === 'buy';
  const assetSymbol = token.symbol;
  const quoteDisplay = quoteAsset?.symbol ?? quoteSymbol;
  const previewData = preview.data;
  const kyberPrice = previewData ? orderPrice(previewData, mode) : null;
  const difference = priceDifference(effectiveMarketPrice, kyberPrice);
  const previewStale = previewAmount !== amount;
  const showPreview = !sellExceedsRemaining && !previewStale;
  const amountOut = showPreview ? previewData?.amountOut : undefined;
  const minimumOut = showPreview ? previewData?.minOut : undefined;
  const outputPrice = mode === 'sell' ? '1' : effectiveMarketPrice;
  const closeCostBasisUsd = trades.reduce(
    (total, item) => total.plus(item.group.remainingCostBasisUsd),
    new Decimal(0),
  );
  const sellCostBasis =
    remainingForSell && enteredAmount && remainingForSell.gt(0) && trades.length > 0
      ? closeCostBasisUsd.mul(enteredAmount).div(remainingForSell)
      : null;
  const sellProceedsUsd = showPreview
    ? previewData
      ? previewData.amountOutUsd
        ? new Decimal(previewData.amountOutUsd)
        : new Decimal(previewData.amountOut)
      : enteredAmount && effectiveMarketPrice
        ? enteredAmount.mul(effectiveMarketPrice)
        : null
    : null;
  const sellPnl =
    !isBuy && sellCostBasis && sellProceedsUsd ? sellProceedsUsd.minus(sellCostBasis) : null;
  const canSubmit =
    Boolean(config.data?.enabled) &&
    Boolean(chain?.executionEnabled) &&
    Boolean(tokenIn && tokenOut) &&
    Boolean(wallet.connected) &&
    isPositiveDecimal(amount) &&
    !sellExceedsRemaining &&
    !protectionError &&
    (mode === 'buy' || tradeGroupIds.length > 0) &&
    !executing &&
    !pendingSubmit;

  function quantityFor(amountUsd: string, price: string): string {
    if (!isPositiveDecimal(amountUsd) || !isPositiveDecimal(price)) return '';
    return normalizeDecimalInput(new Decimal(amountUsd).div(price).toFixed(8));
  }

  function priceFor(amountUsd: string, quantity: string): string {
    if (!isPositiveDecimal(amountUsd) || !isPositiveDecimal(quantity)) return '';
    return normalizeDecimalInput(new Decimal(amountUsd).div(quantity).toFixed(12));
  }

  function changeDelayedAmount(value: string): void {
    setDelayedAmountUsd(value);
    if (delayedLastEdited.current === 'quantity' && delayedQuantity) {
      setDelayedTriggerPrice(priceFor(value, delayedQuantity));
    } else if (delayedTriggerPrice) {
      setDelayedQuantity(quantityFor(value, delayedTriggerPrice));
    }
  }

  function changeDelayedPrice(value: string): void {
    setDelayedTriggerPrice(value);
    delayedLastEdited.current = 'price';
    setDelayedQuantity(quantityFor(delayedAmountUsd, value));
  }

  function changeDelayedQuantity(value: string): void {
    setDelayedQuantity(value);
    delayedLastEdited.current = 'quantity';
    setDelayedTriggerPrice(priceFor(delayedAmountUsd, value));
  }

  const buyAmountUsd = delayed
    ? Number(delayedAmountUsd)
    : channel === 'manual'
      ? Number(manualQuoteAmount)
      : previewData?.amountInUsd
        ? Number(previewData.amountInUsd)
        : Number(amount);

  function buyTargetHint(pct: string, direction: 1 | -1): string | undefined {
    const value = Number(pct);
    if (!effectiveMarketPrice || !pct.trim() || !Number.isFinite(value) || value <= 0) {
      return undefined;
    }
    const target = new Decimal(effectiveMarketPrice).mul(1 + (direction * value) / 100);
    const result =
      Number.isFinite(buyAmountUsd) && buyAmountUsd > 0 ? buyAmountUsd * (value / 100) : null;
    return `Цель ${formatPrice(target.toFixed(18))}${
      result !== null ? ` · ${direction > 0 ? '+' : '−'}${formatUsd(result.toFixed(2))}` : ''
    }`;
  }

  const delayedDiff =
    isPositiveDecimal(delayedTriggerPrice) && effectiveMarketPrice
      ? new Decimal(delayedTriggerPrice).div(effectiveMarketPrice).minus(1).times(100)
      : null;

  const createPendingMutation = useMutation({
    mutationFn: () =>
      createPendingOrder({
        assetId: token.id,
        amountUsd: delayedAmountUsd,
        triggerPriceUsd: delayedTriggerPrice,
        stopLossPct: stopLoss.value,
        takeProfitPct: takeProfit.value,
      }),
    onSuccess: () => {
      onCompletedRef.current?.();
      onClose();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось создать отложенную покупку')),
  });
  return (
    <>
      <Drawer
        open
        onClose={onClose}
        closeDisabled={closeBlocked}
        title={
          delayed
            ? `Отложенная покупка · ${assetSymbol}`
            : `${isBuy ? 'Создание ордера' : isMultiClose ? `Закрытие ${trades.length} ордеров` : 'Закрытие ордера'} · ${assetSymbol}`
        }
        titleIcon={
          <TokenIcon logoUrl={token.logoUrl} symbol={token.symbol} className="h-7 w-7 text-xs" />
        }
        description={`${token.name} · ${token.chainCode.toUpperCase()}`}
        size="lg"
        placement={placement}
        bodyClassName="p-4"
        footer={
          <DrawerFooter
            delayed={delayed}
            onClose={onClose}
            onCreatePending={() => createPendingMutation.mutate()}
            createPending={createPendingMutation.isPending}
            delayedAmountUsd={delayedAmountUsd}
            delayedTriggerPrice={delayedTriggerPrice}
            channel={channel}
            manualPending={manualPending}
            isBuy={isBuy}
            pendingSubmit={pendingSubmit}
            phase={phase}
            retrySubmit={retrySubmit}
            closeBlocked={closeBlocked}
            canSubmit={canSubmit}
            execute={execute}
            executing={executing}
            assetSymbol={assetSymbol}
          />
        }
      >
        <div className="space-y-3">
          <TradeDetailsSection
            trade={trade}
            trades={trades}
            isMultiClose={isMultiClose}
            mode={mode}
            dustDone={dustDone}
            canWriteOffDust={canWriteOffDust}
            writingOffDust={writingOffDust}
            remainingValue={remainingValue}
            assetSymbol={assetSymbol}
            effectiveMarketPrice={effectiveMarketPrice}
            writeOffDust={writeOffDust}
            replaceTrade={replaceTrade}
          />

          {isBuy ? (
            <TradeSetupCard
              delayed={delayed}
              setDelayed={setDelayed}
              takeProfitPct={takeProfitPct}
              setTakeProfitPct={setTakeProfitPct}
              stopLossPct={stopLossPct}
              setStopLossPct={setStopLossPct}
              setError={setError}
              buyTargetHint={buyTargetHint}
              protectionError={protectionError}
              delayedAmountUsd={delayedAmountUsd}
              delayedTriggerPrice={delayedTriggerPrice}
              delayedQuantity={delayedQuantity}
              changeDelayedAmount={changeDelayedAmount}
              changeDelayedPrice={changeDelayedPrice}
              changeDelayedQuantity={changeDelayedQuantity}
              effectiveMarketPrice={effectiveMarketPrice}
              delayedDiff={delayedDiff}
              assetSymbol={assetSymbol}
            />
          ) : null}

          {delayed || isMultiClose ? null : (
            <TradeChannelTabs
              value={channel}
              onChange={setChannel}
              disabled={executing || pendingSubmit || manualPending}
              onchainConfigured={onchainConfigured}
              onchainReason={onchainReason}
            />
          )}

          <div className={!delayed && channel === 'onchain' ? 'space-y-4' : 'hidden'}>
            <AmountSection
              isBuy={isBuy}
              quoteDisplay={quoteDisplay}
              assetSymbol={assetSymbol}
              amount={amount}
              setAmount={setAmount}
              effectiveMarketPrice={effectiveMarketPrice}
              executing={executing}
              isMultiClose={isMultiClose}
              sellExceedsRemaining={sellExceedsRemaining}
              trade={trade}
              remainingForSell={remainingForSell}
              token={token}
              quoteOptions={quoteOptions}
              setQuoteSymbol={setQuoteSymbol}
              chain={chain}
              chainCode={chainCode}
              balanceBySymbol={balanceBySymbol}
            />

            <QuoteSection
              isBuy={isBuy}
              assetSymbol={assetSymbol}
              quoteDisplay={quoteDisplay}
              amountOut={amountOut}
              minimumOut={minimumOut}
              outputPrice={outputPrice}
              difference={difference}
              sellPnl={sellPnl}
              showPreview={showPreview}
              sellCostBasis={sellCostBasis}
              previewData={previewData}
              config={config.data}
              slippageBps={slippageBps}
              setSlippageBps={setSlippageBps}
              executing={executing}
              effectiveMarketPrice={effectiveMarketPrice}
              remainingForSell={remainingForSell}
            />

            <StatusSection
              wallet={wallet}
              config={config.data}
              chain={chain}
              chainCode={chainCode}
              assetAddress={assetAddress}
              preview={preview}
              error={error}
              phase={phase}
              stalledKind={stalledKind}
              recovering={recovering}
              explorerUrl={explorerUrl}
              setChannel={setChannel}
              recoverOnChain={recoverOnChain}
              cancelWalletWait={cancelWalletWait}
              mode={mode}
              isMultiClose={isMultiClose}
              trade={trade}
              assetSymbol={assetSymbol}
              effectiveMarketPrice={effectiveMarketPrice}
            />
          </div>

          <div className={!delayed && channel === 'manual' ? '' : 'hidden'}>
            <ManualOrderForm
              key={`${mode}-${token.id}-${tradeGroupIds.join('-') || 'new'}`}
              token={token}
              side={mode}
              trade={trade}
              marketPriceUsd={effectiveMarketPrice}
              onSaved={() => onCompletedRef.current?.()}
              onClose={onClose}
              onPendingChange={setManualPending}
              stopLossPct={stopLoss.value}
              takeProfitPct={takeProfit.value}
              onQuoteAmountChange={setManualQuoteAmount}
            />
          </div>
        </div>
      </Drawer>

      {stepUpOpen ? (
        <StepUpDialog
          stepUpCode={stepUpCode}
          stepUpError={stepUpError}
          setStepUpCode={setStepUpCode}
          confirmStepUp={confirmStepUp}
          cancelStepUp={cancelStepUp}
        />
      ) : null}
    </>
  );
}
