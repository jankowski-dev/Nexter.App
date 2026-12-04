import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Select } from '@/components/ui/select';
import { TokenIcon } from '@/components/token-icon';
import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import {
  ApiError,
  buildSwap,
  buildSwapApproval,
  cancelSwap,
  createPendingOrder,
  cancelSwapSigning,
  fetchSwapBalances,
  fetchSwapConfig,
  fetchPortfolioAsset,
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
  updateTradeGroupProtection,
  writeOffTradeGroupDust,
  type SwapBuildResponse,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useConfirm } from '@/lib/confirm';
import {
  formatDate,
  formatPct,
  formatPrice,
  formatSignedUsdTight,
  formatTokenAmount,
  formatTokenAmountCompact,
  formatUsd,
  formatUsdTight,
  normalizeDecimalInput,
  pnlTone,
} from '@/lib/format';
import { useWallet } from '@/lib/wallet-context';
import { useRuntimeSettings } from '../settings/use-settings';
import { ManualOrderForm } from './manual-order-form';
import { StablecoinSelect } from './stablecoin-select';
import { canWriteOffDust as isDustRemainder, dustRemainingValue } from './dust-writeoff';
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
import {
  trackWalletRequest,
  WALLET_RESPONSE_TIMEOUT_MS,
  type TrackedWalletRequest,
} from './wallet-request';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Asset,
  SwapConfigResponse,
  SwapOrderDetail,
  SwapPreview,
  SwapQuoteRequest,
  TradeGroupDetail,
} from '@nexter/contracts';

type Mode = 'buy' | 'sell';
type Phase = SwapExecutionPhase;

function isPositiveDecimal(value: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(value) && Number(value) > 0;
}

/** Ledger amounts are stored with 18 decimals; never truncate a sell amount to 8. */
function tokenAmountDigits(token: Asset): number {
  return Math.min(Math.max(token.decimals, 0), 18);
}

function chainIdFor(code: 'bsc' | 'ethereum'): number {
  return code === 'ethereum' ? 1 : 56;
}

function swapTokenAddress(asset: Asset, config: SwapConfigResponse | undefined): string | null {
  const chain = config?.chains.find((item) => item.code === asset.chainCode);
  if (!chain) return null;

  if (asset.contractAddress) {
    const token = chain.tokens.find(
      (item) => !item.native && item.address.toLowerCase() === asset.contractAddress?.toLowerCase(),
    );
    return token?.address ?? null;
  }

  return chain.tokens.find((item) => item.native && item.symbol === asset.symbol)?.address ?? null;
}

function quoteAssetOptions(config: SwapConfigResponse | undefined, chainCode: string) {
  const chain = config?.chains.find((item) => item.code === chainCode);
  const stable = chain?.tokens.filter(
    (item) => !item.native && (item.symbol === 'USDC' || item.symbol === 'USDT'),
  );
  return stable && stable.length > 0
    ? stable
    : (chain?.tokens.filter((item) => !item.native) ?? []);
}

function orderPrice(order: SwapPreview | SwapOrderDetail, mode: Mode): string | null {
  try {
    if (mode === 'buy') {
      if (!order.amountOut || new Decimal(order.amountOut).lte(0)) return null;
      const usd = order.amountInUsd ? new Decimal(order.amountInUsd) : new Decimal(order.amountIn);
      return usd.div(order.amountOut).toFixed(12);
    }

    if (!order.amountIn || new Decimal(order.amountIn).lte(0)) return null;
    const usd = order.amountOutUsd ? new Decimal(order.amountOutUsd) : new Decimal(order.amountOut);
    return usd.div(order.amountIn).toFixed(12);
  } catch {
    return null;
  }
}

function priceDifference(market: string | null | undefined, kyber: string | null): number | null {
  if (!market || !kyber) return null;
  const marketValue = Number(market);
  const kyberValue = Number(kyber);
  if (!Number.isFinite(marketValue) || !Number.isFinite(kyberValue) || marketValue <= 0)
    return null;
  return ((kyberValue - marketValue) / marketValue) * 100;
}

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
      setAmount(normalizeDecimalInput(trade.group.remainingAmount, tokenAmountDigits(token)));
    }
  }, [mode, trade, amount]);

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
      setAmount(
        normalizeDecimalInput(total.toFixed(tokenAmountDigits(token)), tokenAmountDigits(token)),
      );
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
        size="third"
        placement={placement}
        footer={
          delayed ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Отмена
              </Button>
              <Button
                onClick={() => createPendingMutation.mutate()}
                disabled={
                  createPendingMutation.isPending ||
                  !isPositiveDecimal(delayedAmountUsd) ||
                  !isPositiveDecimal(delayedTriggerPrice)
                }
              >
                {createPendingMutation.isPending ? 'Создаю…' : 'Создать отложенную покупку'}
              </Button>
            </div>
          ) : channel === 'manual' ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" onClick={onClose} disabled={manualPending}>
                Отмена
              </Button>
              <Button type="submit" form="manual-order-form" disabled={manualPending}>
                {manualPending ? 'Сохраняю…' : isBuy ? 'Сохранить покупку' : 'Сохранить продажу'}
              </Button>
            </div>
          ) : (
            <div className="w-full">
              {pendingSubmit ? (
                <div className="space-y-2">
                  <Button className="w-full" onClick={() => void retrySubmit()}>
                    Повторить отправку подписи
                  </Button>
                  <p className="text-xs text-amber-700">
                    Транзакция уже подписана. Повторная отправка использует тот же hash и не создаёт
                    дубль.
                  </p>
                </div>
              ) : phase === 'success' ? (
                <div className="flex w-full justify-end">
                  <Button onClick={onClose}>Готово</Button>
                </div>
              ) : (
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <Button variant="secondary" onClick={onClose} disabled={closeBlocked}>
                    Отмена
                  </Button>
                  <Button className="flex-1" onClick={() => void execute()} disabled={!canSubmit}>
                    {executing
                      ? phase === 'quoting'
                        ? 'Получаю котировку…'
                        : phase === 'building'
                          ? 'Проверяю сборку…'
                          : phase === 'approval'
                            ? 'Подтверждаю approval…'
                            : phase === 'signing'
                              ? 'Подписываю…'
                              : phase === 'waiting_network'
                                ? 'Проверяю сеть…'
                                : phase === 'submitting'
                                  ? 'Отправляю…'
                                  : 'Ожидаю подтверждение…'
                      : isBuy
                        ? `Купить ${assetSymbol}`
                        : `Продать ${assetSymbol}`}
                  </Button>
                </div>
              )}
            </div>
          )
        }
      >
        <div className="space-y-5">
          {trade ? (
            <>
              {isMultiClose ? (
                <MultiTradeSummary trades={trades} currentPrice={effectiveMarketPrice} />
              ) : (
                <TradeSummary trade={trade} currentPrice={effectiveMarketPrice} />
              )}
              {isMultiClose ? null : dustDone ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                  Остаток списан, сделка закрыта.
                </div>
              ) : canWriteOffDust ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <div className="font-medium">Остаток — пыль</div>
                  <p className="mt-1 text-xs text-amber-800">
                    {formatTokenAmountCompact(trade.group.remainingAmount, 8)} {assetSymbol} ≈{' '}
                    {formatUsdTight(remainingValue?.toFixed(2))}. Продать его через KyberSwap
                    нельзя; можно списать и закрыть сделку.
                  </p>
                  <Button
                    variant="secondary"
                    className="mt-2 h-8 px-3 text-xs"
                    onClick={() => void writeOffDust()}
                    disabled={writingOffDust}
                  >
                    {writingOffDust ? 'Списываю…' : 'Списать остаток'}
                  </Button>
                </div>
              ) : null}
              {isMultiClose ? null : (
                <ProtectionEditor
                  trade={trade}
                  currentPrice={effectiveMarketPrice}
                  onUpdated={replaceTrade}
                />
              )}
            </>
          ) : mode === 'sell' ? (
            <div className="h-24 animate-pulse rounded-xl bg-zinc-100" />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
            <div>
              <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                Рынок
              </div>
              <div className="font-mono text-lg font-semibold text-zinc-900">
                {formatPrice(effectiveMarketPrice)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-zinc-500">KyberSwap</div>
              <div className="font-mono text-sm font-semibold text-zinc-900">
                {kyberPrice ? formatPrice(kyberPrice) : '—'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-zinc-500">Разница</div>
              <div className={`font-mono text-sm ${pnlTone(difference?.toString())}`}>
                {difference === null ? '—' : formatPct(difference.toFixed(2))}
              </div>
            </div>
          </div>

          {isBuy ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                    Защита и отложенная покупка
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Только для этого ордера. 0 или пусто отключают защиту.
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-700">
                  <input
                    type="checkbox"
                    checked={delayed}
                    onChange={(event) => setDelayed(event.target.checked)}
                  />
                  Отложенная покупка
                </label>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <ProtectionInputCard
                  tone="sky"
                  title="Тейк-профит"
                  value={takeProfitPct}
                  onChange={(value) => {
                    setTakeProfitPct(value);
                    setError(null);
                  }}
                  onBlur={() => {
                    if (takeProfitPct.trim() && Number(takeProfitPct) <= 0) setTakeProfitPct('');
                  }}
                  direction={1}
                  hint={buyTargetHint(takeProfitPct, 1)}
                />
                <ProtectionInputCard
                  tone="rose"
                  title="Стоп-лосс"
                  value={stopLossPct}
                  onChange={(value) => {
                    setStopLossPct(value);
                    setError(null);
                  }}
                  onBlur={() => {
                    if (stopLossPct.trim() && Number(stopLossPct) <= 0) setStopLossPct('');
                  }}
                  direction={-1}
                  hint={buyTargetHint(stopLossPct, -1)}
                />
              </div>
              {protectionError ? (
                <p className="mt-1 text-[11px] text-red-700">{protectionError}</p>
              ) : null}
              {delayed ? (
                <div className="mt-2 space-y-2 rounded-lg border border-zinc-200 bg-white/70 p-2">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="text-[11px] text-zinc-600">
                      Сумма, USD
                      <Input
                        className="mt-1 h-8 text-xs"
                        inputMode="decimal"
                        value={delayedAmountUsd}
                        onChange={(event) => changeDelayedAmount(event.target.value)}
                      />
                    </label>
                    <label className="text-[11px] text-zinc-600">
                      Цена покупки
                      <Input
                        className="mt-1 h-8 text-xs"
                        inputMode="decimal"
                        value={delayedTriggerPrice}
                        onChange={(event) => changeDelayedPrice(event.target.value)}
                      />
                    </label>
                    <label className="text-[11px] text-zinc-600">
                      Количество {assetSymbol}
                      <Input
                        className="mt-1 h-8 text-xs"
                        inputMode="decimal"
                        value={delayedQuantity}
                        onChange={(event) => changeDelayedQuantity(event.target.value)}
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>Текущий курс: {formatPrice(effectiveMarketPrice)}</span>
                    {delayedDiff !== null ? (
                      <span className={pnlTone(delayedDiff.toString())}>
                        К рынку: {formatPct(delayedDiff.toFixed(2))}
                      </span>
                    ) : null}
                    {delayedQuantity ? (
                      <span>
                        Получите ~{delayedQuantity} {assetSymbol}
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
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

          <div className={!delayed && channel === 'onchain' ? 'space-y-5' : 'hidden'}>
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <label className="block text-sm text-zinc-600">
                {isBuy ? `Сколько ${quoteDisplay} потратить` : `Сколько ${assetSymbol} продать`}
                <Input
                  className="mt-1 font-mono"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0.00"
                  disabled={executing || isMultiClose}
                  aria-invalid={sellExceedsRemaining}
                  title={
                    isMultiClose
                      ? 'При массовом закрытии продаётся весь остаток выбранных ордеров'
                      : undefined
                  }
                />
                {isMultiClose ? (
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Закрываются все выбранные ордера целиком — количество изменить нельзя.
                  </p>
                ) : null}
                {!isBuy && remainingForSell && !isMultiClose ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {[10, 25, 50, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 hover:border-emerald-300 hover:text-emerald-700"
                        onClick={() =>
                          setAmount(
                            normalizeDecimalInput(
                              remainingForSell.mul(pct).div(100).toFixed(tokenAmountDigits(token)),
                              tokenAmountDigits(token),
                            ),
                          )
                        }
                        disabled={executing}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                ) : null}
                {sellExceedsRemaining && trade ? (
                  <p className="mt-1 text-xs text-red-700">
                    Нельзя продать больше остатка:{' '}
                    {formatTokenAmountCompact(remainingForSell?.toString() ?? '0', 8)} {assetSymbol}
                    .
                  </p>
                ) : null}
              </label>
              <div className="block text-sm text-zinc-600">
                {isBuy ? 'Плачу' : 'Получаю'}
                <StablecoinSelect
                  options={quoteOptions}
                  value={quoteDisplay}
                  onChange={setQuoteSymbol}
                  balances={balanceBySymbol}
                  disabled={executing}
                />
              </div>
              <div className="block text-sm text-zinc-600">
                Сеть
                <div
                  className="mt-1 flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50"
                  title={chain?.name ?? 'Сеть'}
                  role="img"
                  aria-label={chain?.name ?? 'Сеть'}
                >
                  {chainCode === 'bsc' ? (
                    <BnbIcon />
                  ) : chainCode === 'ethereum' ? (
                    <EthIcon />
                  ) : (
                    <span className="text-[10px] text-zinc-400">—</span>
                  )}
                </div>
              </div>
            </div>

            <div className={`grid gap-2 ${!isBuy ? 'sm:grid-cols-2' : ''}`}>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                  {isBuy ? `Получите ${assetSymbol}` : `Получите ${quoteDisplay}`}
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-emerald-900">
                  {amountOut ? `${formatTokenAmount(amountOut, 8)}` : '—'}
                </div>
                {minimumOut ? (
                  <div className="mt-1 text-xs text-emerald-700">
                    Минимум с учётом проскальзывания: {formatTokenAmountCompact(minimumOut, 8)}
                  </div>
                ) : null}
              </div>
              {!isBuy ? (
                <div
                  className={`rounded-xl border p-3 ${
                    sellPnl?.gt(0)
                      ? 'border-emerald-200 bg-emerald-50'
                      : sellPnl?.lt(0)
                        ? 'border-red-200 bg-red-50'
                        : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    P&L по продаже
                  </div>
                  <div
                    className={`mt-1 font-mono text-2xl font-semibold ${
                      sellPnl?.gt(0)
                        ? 'text-emerald-900'
                        : sellPnl?.lt(0)
                          ? 'text-red-900'
                          : 'text-zinc-800'
                    }`}
                  >
                    {sellPnl ? formatSignedUsdTight(sellPnl.toFixed(2)) : '—'}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    Вложено:{' '}
                    {showPreview && sellCostBasis ? formatUsdTight(sellCostBasis.toFixed(2)) : '—'}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div className="rounded-lg border border-zinc-200 p-2">
                <div className="text-[10px] text-zinc-500">Газ</div>
                <div className="font-mono text-xs text-zinc-800">
                  {previewData?.gasUsd ? formatUsd(previewData.gasUsd) : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-200 p-2">
                <div className="text-[10px] text-zinc-500">Price impact</div>
                <div className="font-mono text-xs text-zinc-800">
                  {previewData?.priceImpactBps == null
                    ? '—'
                    : formatPct((previewData.priceImpactBps / 100).toFixed(2))}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-200 p-2">
                <div className="text-[10px] text-zinc-500">Проскальзывание</div>
                <Select
                  className="mt-1 h-8 border-0 bg-transparent px-0 pr-6 font-mono text-xs"
                  value={String(slippageBps ?? config.data?.defaultSlippageBps ?? 50)}
                  onChange={(event) => setSlippageBps(Number(event.target.value))}
                  disabled={executing}
                >
                  {Array.from(new Set([config.data?.defaultSlippageBps ?? 50, 10, 50, 100, 200]))
                    .filter((value) => value <= (config.data?.maxSlippageBps ?? 200))
                    .sort((left, right) => left - right)
                    .map((value) => (
                      <option key={value} value={value}>
                        {(value / 100).toFixed(2)}%
                      </option>
                    ))}
                </Select>
              </div>
              <div className="rounded-lg border border-zinc-200 p-2">
                <div className="text-[10px] text-zinc-500">{isBuy ? 'Мин. выход' : 'Остаток'}</div>
                <div className="font-mono text-xs text-zinc-800">
                  {isBuy
                    ? minimumOut
                      ? `${formatTokenAmountCompact(minimumOut, 8)} ${assetSymbol}`
                      : '—'
                    : remainingForSell
                      ? `${formatTokenAmountCompact(remainingForSell.toString(), 8)} ${assetSymbol}`
                      : '—'}
                </div>
              </div>
            </div>

            {!wallet.connected ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Подключите кошелёк в шапке, чтобы подписать сделку.
                <Button
                  className="ml-2"
                  variant="secondary"
                  onClick={() => void wallet.connect()}
                  disabled={wallet.connecting || wallet.restoring || !wallet.projectId}
                >
                  {wallet.restoring
                    ? 'Восстанавливаю…'
                    : wallet.connecting
                      ? 'Подключаю…'
                      : 'Подключить'}
                </Button>
              </div>
            ) : null}

            {!config.data?.enabled || !chain?.executionEnabled ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p>On-chain исполнение для этой сети выключено. Используйте вкладку «Вручную».</p>
                <Button
                  className="mt-2 h-8 px-3 text-xs"
                  variant="secondary"
                  onClick={() => setChannel('manual')}
                >
                  Перейти к ручному вводу
                </Button>
              </div>
            ) : null}

            {config.data && chainCode && !assetAddress ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p>Токен не входит в on-chain allowlist. Доступна вкладка «Вручную».</p>
                <Button
                  className="mt-2 h-8 px-3 text-xs"
                  variant="secondary"
                  onClick={() => setChannel('manual')}
                >
                  Перейти к ручному вводу
                </Button>
              </div>
            ) : null}

            {preview.isError ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p>{toRussianError(preview.error, 'Не удалось получить котировку')}</p>
                {config.data?.providerMode === 'fallback' ? (
                  <p className="mt-1 text-xs text-amber-700">
                    Публичный KyberSwap работает без API-ключа и имеет общий лимит запросов.
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    className="h-8 px-3 text-xs"
                    variant="secondary"
                    onClick={() => void preview.refetch()}
                    disabled={preview.isFetching}
                  >
                    {preview.isFetching ? 'Обновляю…' : 'Обновить котировку'}
                  </Button>
                  <Button
                    className="h-8 px-3 text-xs"
                    variant="ghost"
                    onClick={() => setChannel('manual')}
                  >
                    Ручной ввод
                  </Button>
                </div>
              </div>
            ) : null}

            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            ) : null}

            {phase === 'waiting_network' ? (
              <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p>
                  Кошелёк не ответил. Проверяем сеть автоматически — можно закрыть окно. Если
                  операция уже прошла, она попадёт в учёт без ручного хеша.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {stalledKind === 'swap' ? (
                    <Button
                      variant="secondary"
                      className="h-8 px-3 text-xs"
                      onClick={() => void recoverOnChain(true)}
                      disabled={recovering}
                    >
                      {recovering ? 'Проверяю сеть…' : 'Проверить в сети'}
                    </Button>
                  ) : null}
                  {explorerUrl ? (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-emerald-700 underline-offset-2 hover:underline"
                    >
                      История кошелька
                    </a>
                  ) : null}
                  <Button
                    variant="ghost"
                    className="h-8 px-3 text-xs"
                    onClick={() => void cancelWalletWait()}
                  >
                    Я отклонил запрос
                  </Button>
                </div>
                <p className="text-xs text-amber-700">
                  Не отправляйте новую транзакцию, пока сеть не подтвердит, что предыдущая не
                  прошла.
                </p>
              </div>
            ) : phase === 'signing' || phase === 'approval' ? (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p>Ожидаю ответ кошелька. Если вы отклонили запрос, нажмите «Отменить ожидание».</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    onClick={() => void cancelWalletWait()}
                  >
                    Отменить ожидание
                  </Button>
                  {phase === 'signing' ? (
                    <Button
                      variant="secondary"
                      className="h-8 px-3 text-xs"
                      onClick={() => void recoverOnChain(true)}
                      disabled={recovering}
                    >
                      {recovering ? 'Ищу в сети…' : 'Проверить в сети'}
                    </Button>
                  ) : null}
                </div>
                {phase === 'signing' ? (
                  <p className="text-xs text-amber-700">
                    Если кошелёк уже отправил транзакцию, хеш можно не искать: нажмите «Проверить в
                    сети».
                  </p>
                ) : null}
              </div>
            ) : null}

            {phase === 'not_found' ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Транзакция не найдена. Средства не списаны — можно повторить сделку.
              </div>
            ) : null}

            {phase === 'action_required' ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Сделка исполнена, но учёт требует проверки. Система уже разбирается; ручной хеш не
                нужен.
              </div>
            ) : null}

            {phase === 'success' ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                {mode === 'buy' ? 'Покупка учтена.' : 'Продажа учтена.'}{' '}
                {isMultiClose
                  ? 'Выбранные ордера закрыты.'
                  : trade
                    ? trade.group.status === 'closed'
                      ? 'Позиция закрыта.'
                      : `Остаток: ${formatTokenAmountCompact(trade.group.remainingAmount, 8)} ${assetSymbol}.`
                    : 'Операция записана в журнал.'}
              </div>
            ) : null}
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
        <div className="dialog-overlay-enter fixed inset-0 z-[70] flex items-center justify-center bg-zinc-900/40 p-4">
          <div className="dialog-panel-enter w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
            <h3 className="text-lg font-semibold text-zinc-900">Подтвердите TOTP</h3>
            <p className="mt-1 text-sm text-zinc-500">
              Для этой суммы нужен свежий код двухфакторной аутентификации.
            </p>
            <Input
              className="mt-3 font-mono tracking-[0.3em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={stepUpCode}
              onChange={(event) => setStepUpCode(event.target.value.replace(/\D/g, ''))}
              aria-label="Код TOTP"
            />
            {stepUpError ? <p className="mt-2 text-sm text-red-700">{stepUpError}</p> : null}
            <div className="mt-4 flex gap-2">
              <Button onClick={() => void confirmStepUp()} disabled={stepUpCode.length !== 6}>
                Подтвердить
              </Button>
              <Button variant="ghost" onClick={cancelStepUp}>
                Отмена
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function TradeChannelTabs({
  value,
  onChange,
  disabled,
  onchainConfigured,
  onchainReason,
}: {
  value: 'onchain' | 'manual';
  onChange: (value: 'onchain' | 'manual') => void;
  disabled: boolean;
  onchainConfigured: boolean;
  onchainReason: string | null;
}) {
  return (
    <SegmentedControl
      value={value}
      onChange={onChange}
      ariaLabel="Способ сделки"
      role="tablist"
      stretch
      options={[
        {
          value: 'onchain',
          label: 'Ончейн',
          disabled,
          title: onchainConfigured
            ? undefined
            : (onchainReason ?? 'On-chain исполнение недоступно'),
        },
        { value: 'manual', label: 'Вручную', disabled },
      ]}
    />
  );
}

function ProtectionInputCard({
  tone,
  title,
  value,
  onChange,
  onBlur,
  direction,
  hint,
}: {
  tone: 'sky' | 'rose';
  title: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  direction: 1 | -1;
  hint?: string;
}) {
  const styles =
    tone === 'sky'
      ? {
          card: 'border-sky-200 bg-sky-50/70',
          label: 'text-sky-800',
          button: 'border-sky-200 text-sky-800 hover:bg-sky-100',
          hint: 'text-sky-800/70',
        }
      : {
          card: 'border-red-200 bg-red-50/70',
          label: 'text-red-800',
          button: 'border-red-200 text-red-800 hover:bg-red-100',
          hint: 'text-red-800/70',
        };

  return (
    <div className={`rounded-xl border p-2.5 ${styles.card}`}>
      <div className="flex items-center justify-between gap-2">
        <div className={`text-[11px] font-semibold uppercase tracking-wide ${styles.label}`}>
          {title}
        </div>
        <span className={`text-[10px] ${styles.hint}`}>%</span>
      </div>
      <Input
        className="mt-1 h-8 text-xs"
        type="number"
        min={1}
        placeholder="не задан"
        aria-label={title}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      <div className="mt-1.5 flex flex-wrap gap-1">
        {[5, 10, 20, 50].map((pct) => (
          <button
            key={pct}
            type="button"
            className={`rounded-md border bg-white/60 px-1.5 py-0.5 text-[10px] font-medium ${styles.button}`}
            onClick={() => onChange(String(pct))}
          >
            {direction > 0 ? '+' : '−'}
            {pct}%
          </button>
        ))}
      </div>
      {hint ? <div className={`mt-1 text-[10px] ${styles.hint}`}>{hint}</div> : null}
    </div>
  );
}

function ProtectionEditor({
  trade,
  currentPrice,
  onUpdated,
}: {
  trade: TradeGroupDetail;
  currentPrice: string | null | undefined;
  onUpdated: (trade: TradeGroupDetail) => void;
}) {
  const queryClient = useQueryClient();
  const group = trade.group;
  const [stopPct, setStopPct] = useState(group.stopLossPct ?? '');
  const [takePct, setTakePct] = useState(group.takeProfitPct ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const valuesRef = useRef({ stopPct, takePct });
  valuesRef.current = { stopPct, takePct };
  const savedRef = useRef(`${group.stopLossPct ?? ''}|${group.takeProfitPct ?? ''}`);
  const savingRef = useRef(false);

  useEffect(() => {
    if (group.status === 'closed') return;
    setStopPct(group.stopLossPct ?? '');
    setTakePct(group.takeProfitPct ?? '');
    savedRef.current = `${group.stopLossPct ?? ''}|${group.takeProfitPct ?? ''}`;
    // Only reset the draft when the edited order changes, not on each poll.
  }, [group.id]);

  const saveNow = useCallback(async () => {
    const current = valuesRef.current;
    const key = `${current.stopPct}|${current.takePct}`;
    if (key === savedRef.current || savingRef.current) return;
    const stop = parseProtectionPct(current.stopPct, 1, 90, 'Стоп-лосс');
    const take = parseProtectionPct(current.takePct, 1, 1000, 'Тейк-профит');
    const validationError = stop.error ?? take.error;
    if (validationError) {
      setStatus('error');
      setError(validationError);
      return;
    }
    savingRef.current = true;
    setStatus('saving');
    setError(null);
    let saved = false;
    try {
      const updated = await updateTradeGroupProtection(group.id, {
        stopLossPct: stop.value,
        takeProfitPct: take.value,
      });
      savedRef.current = key;
      saved = true;
      onUpdated(updated);
      setStatus('saved');
      void queryClient.invalidateQueries({ queryKey: ['trade-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
    } catch (err) {
      setStatus('error');
      setError(toRussianError(err, 'Не удалось сохранить защиту'));
    } finally {
      savingRef.current = false;
      const latest = valuesRef.current;
      if (saved && `${latest.stopPct}|${latest.takePct}` !== savedRef.current) {
        void saveNow();
      }
    }
  }, [group.id, onUpdated, queryClient]);

  useEffect(() => {
    const key = `${stopPct}|${takePct}`;
    if (key === savedRef.current) return;
    const timer = window.setTimeout(() => void saveNow(), 700);
    return () => window.clearTimeout(timer);
  }, [stopPct, takePct, saveNow]);

  useEffect(
    () => () => {
      const current = valuesRef.current;
      const key = `${current.stopPct}|${current.takePct}`;
      if (key === savedRef.current) return;
      const stop = parseProtectionPct(current.stopPct, 1, 90, 'Стоп-лосс');
      const take = parseProtectionPct(current.takePct, 1, 1000, 'Тейк-профит');
      if (stop.error || take.error) return;
      void updateTradeGroupProtection(group.id, {
        stopLossPct: stop.value,
        takeProfitPct: take.value,
      }).catch(() => undefined);
    },
    [group.id],
  );

  if (group.status === 'closed') return null;

  const remaining = new Decimal(group.remainingAmount);
  const cost = new Decimal(group.remainingCostBasisUsd);
  const average = remaining.gt(0) ? cost.div(remaining) : null;
  const reference = average ?? (currentPrice ? new Decimal(currentPrice) : null);

  function targetHint(pct: string, direction: 1 | -1): string | undefined {
    const value = Number(pct);
    if (!reference || !pct.trim() || !Number.isFinite(value) || value <= 0) return undefined;
    const target = reference.mul(1 + (direction * value) / 100);
    if (!remaining.gt(0)) return `Цель ${formatPrice(target.toFixed(18))}`;
    const diff = remaining.mul(target.minus(reference));
    return `Цель ${formatPrice(target.toFixed(18))} · ${
      diff.gte(0) ? '+' : '−'
    }${formatUsd(diff.abs().toFixed(2))}`;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
          Защита этой сделки
        </div>
        <div className="text-[10px] text-zinc-400">
          {status === 'saving'
            ? 'Сохраняю…'
            : status === 'error'
              ? error
              : status === 'saved' && !stopPct && !takePct
                ? 'Защита отключена'
                : status === 'saved'
                  ? 'Сохранено'
                  : 'Сохраняется автоматически'}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <ProtectionInputCard
          tone="sky"
          title="Тейк-профит"
          value={takePct}
          onChange={(value) => {
            setTakePct(value);
            setStatus('idle');
          }}
          onBlur={() => void saveNow()}
          direction={1}
          hint={targetHint(takePct, 1)}
        />
        <ProtectionInputCard
          tone="rose"
          title="Стоп-лосс"
          value={stopPct}
          onChange={(value) => {
            setStopPct(value);
            setStatus('idle');
          }}
          onBlur={() => void saveNow()}
          direction={-1}
          hint={targetHint(stopPct, -1)}
        />
      </div>
    </div>
  );
}

function TradeSummary({
  trade,
  currentPrice,
}: {
  trade: TradeGroupDetail;
  currentPrice: string | null | undefined;
}) {
  const group = trade.group;
  const originalAmount =
    trade.lots.reduce((total, lot) => total.plus(lot.amount), new Decimal(0)) || new Decimal(0);
  const buyPrice = originalAmount.gt(0) ? new Decimal(group.buyUsd).div(originalAmount) : null;
  const pnl = group.totalPnlUsd;
  const pnlValue = pnl ? Number(pnl) : 0;
  const surface =
    pnlValue > 0
      ? 'tone-surface tone-surface-emerald border-emerald-200'
      : pnlValue < 0
        ? 'tone-surface tone-surface-rose border-rose-200'
        : 'border-zinc-200 bg-zinc-50';

  return (
    <div className={`rounded-2xl border p-3.5 ${surface}`}>
      <div className="mb-2 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
        Текущая сделка
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <TokenIcon
            logoUrl={group.asset.logoUrl}
            symbol={group.asset.symbol}
            className="h-10 w-10 text-[10px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-base font-semibold text-zinc-900">
                {group.asset.symbol}
              </span>
              <Badge tone={group.status === 'closed' ? 'neutral' : 'info'}>
                {group.status === 'closed'
                  ? 'Закрыта'
                  : group.status === 'partial'
                    ? 'Частично'
                    : 'Открыта'}
              </Badge>
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {group.asset.name} · {group.asset.chainCode.toUpperCase()}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Результат сделки
          </div>
          <div className={`font-mono text-2xl font-semibold tracking-tight ${pnlTone(pnl)}`}>
            {pnl ? formatSignedUsdTight(pnl) : '—'}
          </div>
          <div className={`text-[11px] font-medium ${pnlTone(group.returnPct)}`}>
            {group.returnPct ? formatPct(group.returnPct) : '—'}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Куплено по
          </div>
          <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {buyPrice ? formatPrice(buyPrice.toFixed(12)) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Сейчас
          </div>
          <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatPrice(currentPrice)}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Остаток
          </div>
          <div className="mt-0.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatTokenAmountCompact(group.remainingAmount, 8)} {group.asset.symbol}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            {group.status === 'closed' ? 'Вложено всего' : 'Вложено в остаток'}
          </div>
          <div className="mt-0.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatUsdTight(group.status === 'closed' ? group.buyUsd : group.remainingCostBasisUsd)}
          </div>
          {group.status !== 'closed' ? (
            <div className="mt-0.5 text-[10px] text-zinc-500">
              всего {formatUsdTight(group.buyUsd)}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500">
        <span>
          Реализовано{' '}
          <span className={pnlTone(group.realizedPnlUsd)}>
            {formatSignedUsdTight(group.realizedPnlUsd)}
          </span>
          {' · '}В остатке{' '}
          <span className={pnlTone(group.unrealizedPnlUsd)}>
            {group.unrealizedPnlUsd ? formatSignedUsdTight(group.unrealizedPnlUsd) : '—'}
          </span>
        </span>
        <span>
          Открыта {formatDate(group.openedAt)} · {group.holdingDays} дн. в сделке
        </span>
      </div>
    </div>
  );
}

function MultiTradeSummary({
  trades,
  currentPrice,
}: {
  trades: TradeGroupDetail[];
  currentPrice: string | null | undefined;
}) {
  const sum = (pick: (trade: TradeGroupDetail) => string): Decimal =>
    trades.reduce((total, trade) => total.plus(pick(trade) || '0'), new Decimal(0));
  const group = trades[0].group;
  const remaining = sum((trade) => trade.group.remainingAmount);
  const remainingCost = sum((trade) => trade.group.remainingCostBasisUsd);
  const buyUsd = sum((trade) => trade.group.buyUsd);
  const realized = sum((trade) => trade.group.realizedPnlUsd);
  const hasUnrealized = trades.every((trade) => trade.group.unrealizedPnlUsd !== null);
  const unrealized = hasUnrealized ? sum((trade) => trade.group.unrealizedPnlUsd as string) : null;
  const totalPnl = unrealized === null ? null : realized.plus(unrealized);
  const returnPct = totalPnl && buyUsd.gt(0) ? totalPnl.div(buyUsd).mul(100).toFixed(2) : null;
  const originalAmount = trades.reduce(
    (total, trade) =>
      total.plus(trade.lots.reduce((lots, lot) => lots.plus(lot.amount), new Decimal(0))),
    new Decimal(0),
  );
  const buyPrice = originalAmount.gt(0) ? buyUsd.div(originalAmount) : null;
  const pnlValue = totalPnl ? Number(totalPnl) : 0;
  const surface =
    pnlValue > 0
      ? 'tone-surface tone-surface-emerald border-emerald-200'
      : pnlValue < 0
        ? 'tone-surface tone-surface-rose border-rose-200'
        : 'border-zinc-200 bg-zinc-50';

  return (
    <div className={`rounded-2xl border p-3.5 ${surface}`}>
      <div className="mb-2 text-[10px] font-medium uppercase tracking-wide text-zinc-500">
        Выбранные ордера · {trades.length}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <TokenIcon
            logoUrl={group.asset.logoUrl}
            symbol={group.asset.symbol}
            className="h-10 w-10 text-[10px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-base font-semibold text-zinc-900">
                {group.asset.symbol}
              </span>
              <Badge tone="info">Выбрано: {trades.length}</Badge>
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {group.asset.name} · {group.asset.chainCode.toUpperCase()}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Суммарный результат
          </div>
          <div
            className={`font-mono text-2xl font-semibold tracking-tight ${pnlTone(totalPnl?.toString())}`}
          >
            {totalPnl ? formatSignedUsdTight(totalPnl.toFixed(2)) : '—'}
          </div>
          <div className={`text-[11px] font-medium ${pnlTone(returnPct)}`}>
            {returnPct ? formatPct(returnPct) : '—'}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Куплено по
          </div>
          <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {buyPrice ? formatPrice(buyPrice.toFixed(12)) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Сейчас
          </div>
          <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatPrice(currentPrice)}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Остаток
          </div>
          <div className="mt-0.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatTokenAmountCompact(remaining.toString(), 8)} {group.asset.symbol}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
            Вложено в остаток
          </div>
          <div className="mt-0.5 break-words font-mono text-[14px] font-semibold tabular-nums text-zinc-900">
            {formatUsdTight(remainingCost.toFixed(2))}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-500">
            всего {formatUsdTight(buyUsd.toFixed(2))}
          </div>
        </div>
      </div>

      <div className="mt-2 space-y-1 rounded-lg border border-white/60 bg-white/50 p-2 text-[11px]">
        {trades.map((trade, index) => (
          <div key={trade.group.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-zinc-600">
              Ордер #{index + 1} · {formatTokenAmountCompact(trade.group.remainingAmount, 8)}{' '}
              {group.asset.symbol}
            </span>
            <span className={`shrink-0 font-mono ${pnlTone(trade.group.totalPnlUsd)}`}>
              {formatSignedUsdTight(trade.group.totalPnlUsd)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500">
        <span>
          Реализовано{' '}
          <span className={pnlTone(realized.toString())}>
            {formatSignedUsdTight(realized.toFixed(2))}
          </span>
          {' · '}В остатке{' '}
          <span className={pnlTone(unrealized?.toString())}>
            {unrealized ? formatSignedUsdTight(unrealized.toFixed(2)) : '—'}
          </span>
        </span>
        <span>{trades.length} сделок закроются одной продажей</span>
      </div>
    </div>
  );
}
