import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { TokenIcon } from '@/components/token-icon';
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
  formatTokenAmountCompact,
  formatUsd,
  formatUsdTight,
  normalizeDecimalInput,
  pnlTone,
} from '@/lib/format';
import { useWallet } from '@/lib/wallet-context';
import { cn } from '@/lib/utils';
import { formatTokenAmountForPrice, roundTokenAmount } from '@/lib/token-amount';
import { useRuntimeSettings } from '../settings/use-settings';
import { ManualOrderForm } from './manual-order-form';
import { buyAmountIn, convertTradeInput, type TradeInputUnit } from './trade-amount';
import { swapPhaseAction } from './trade-action';
import {
  BorderlessAmountField,
  TradeCollapsibleBlock,
  TradeDrawerHeaderInfo,
  TradeModeToggle,
  TradeProtectionBlock,
  TradeReceiveCard,
} from './trade-drawer-ui';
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
import { createPortal } from 'react-dom';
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
  const [stopLossEnabled, setStopLossEnabled] = useState(false);
  const [takeProfitEnabled, setTakeProfitEnabled] = useState(false);
  const [stopLossPct, setStopLossPct] = useState('');
  const [takeProfitPct, setTakeProfitPct] = useState('');
  const [delayed, setDelayed] = useState(false);
  const [delayedInputUnit, setDelayedInputUnit] = useState<TradeInputUnit>('stable');
  const [delayedAmountUsd, setDelayedAmountUsd] = useState(runtime.tradeDefaultBuyAmountUsd);
  const [delayedTriggerPrice, setDelayedTriggerPrice] = useState('');
  const [delayedQuantity, setDelayedQuantity] = useState('');
  const [manualQuoteAmount, setManualQuoteAmount] = useState('');
  const delayedLastEdited = useRef<'price' | 'quantity' | 'amount'>('price');
  const [manualPending, setManualPending] = useState(false);
  const [quoteSymbol, setQuoteSymbol] = useState('USDC');
  const [inputUnit, setInputUnit] = useState<TradeInputUnit>('stable');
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
  const runIdRef = useRef(0);
  const onCompletedRef = useRef(onCompleted);
  const handledOrderRef = useRef<string | null>(null);
  const cancelWaitRef = useRef(false);
  const recoveredRef = useRef(false);
  const stopLoss = stopLossEnabled
    ? parseProtectionPct(stopLossPct, 1, 90, 'Стоп-лосс')
    : { value: null, error: null };
  const takeProfit = takeProfitEnabled
    ? parseProtectionPct(takeProfitPct, 1, 1000, 'Тейк-профит')
    : { value: null, error: null };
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
  const quoteAmount =
    mode === 'buy'
      ? inputUnit === 'stable'
        ? amount
        : (buyAmountIn('token', amount, effectiveMarketPrice, quoteAsset?.decimals ?? 6) ?? '')
      : amount;
  const buyTokenPriceMissing =
    mode === 'buy' && inputUnit === 'token' && isPositiveDecimal(amount) && !effectiveMarketPrice;
  const previewAmount = useDebouncedValue(quoteAmount, 800);
  const previewSettled = quoteAmount === previewAmount;
  const isMultiClose = trades.length > 1;
  const remainingForSell =
    mode === 'sell' && trades.length > 0
      ? trades.reduce((total, item) => total.plus(item.group.remainingAmount), new Decimal(0))
      : null;
  const enteredAmount = isPositiveDecimal(quoteAmount) ? new Decimal(quoteAmount) : null;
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
    if (!chainCode || !chain || !tokenIn || !tokenOut || !isPositiveDecimal(quoteAmount)) {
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

    const runId = ++runIdRef.current;
    const isStale = () => !mountedRef.current || runIdRef.current !== runId;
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
        amountIn: quoteAmount,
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
      if (isStale()) {
        void cancelSwap(quoted.id).catch(() => undefined);
        return;
      }
      setOrder(quoted);

      if (built.approvalRequired) {
        setPhase('approval');
        try {
          const prepared = await withStepUp(() => buildSwapApproval(quoted.id));
          if (isStale()) return;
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
          if (isStale()) return;
          built = await withStepUp(() => readySwap(quoted.id));
          if (isStale()) return;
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
      if (isStale()) return;
      setBuild(built);

      setPhase('signing');
      await withStepUp(() => markSwapSigning(quoted.id));
      if (isStale()) return;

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
      if (isStale()) return;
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
      if (isStale()) return;
      setPhase('confirming');
    } catch (err) {
      if (isStale()) return;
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
  const previewStale = previewAmount !== quoteAmount;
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
    isPositiveDecimal(quoteAmount) &&
    !buyTokenPriceMissing &&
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
        : Number(quoteAmount);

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

  const headerAction = isBuy
    ? 'Создание ордера'
    : isMultiClose
      ? `Закрытие ${trades.length} ордеров`
      : 'Закрытие ордера';
  const modeToggleDisabled =
    executing || pendingSubmit || stepUpOpen || manualPending || isMultiClose;
  const idleLabel = isBuy ? `Купить ${assetSymbol}` : `Продать ${assetSymbol}`;
  const phaseAction = swapPhaseAction(phase, idleLabel);
  const effectiveSlippageBps = slippageBps ?? config.data?.defaultSlippageBps ?? 50;
  const slippageOptions = Array.from(
    new Set([config.data?.defaultSlippageBps ?? 50, 10, 50, 100, 200]),
  )
    .filter((value) => value <= (config.data?.maxSlippageBps ?? 200))
    .sort((left, right) => left - right);
  const receiveLabel = isBuy ? `Получите ${assetSymbol}` : `Получите ${quoteDisplay}`;
  const receiveValue = amountOut ? formatTokenAmountForPrice(amountOut, outputPrice) : '—';
  const minimumText = minimumOut
    ? `${formatTokenAmountForPrice(minimumOut, outputPrice)} ${isBuy ? assetSymbol : quoteDisplay}`
    : null;
  const closeRemaining =
    mode === 'sell'
      ? (remainingForSell ?? (trade ? new Decimal(trade.group.remainingAmount) : null))
      : null;
  const closeRemainingText = closeRemaining
    ? `${formatTokenAmountForPrice(closeRemaining.toString(), effectiveMarketPrice)} ${assetSymbol}`
    : null;
  const previewErrorMessage = preview.isError
    ? toRussianError(preview.error, 'Не удалось получить котировку')
    : null;
  const onchainUnavailable = Boolean(config.data) && !onchainConfigured;

  function toggleInputUnit(): void {
    if (!isBuy) return;
    const next: TradeInputUnit = inputUnit === 'stable' ? 'token' : 'stable';
    if (isPositiveDecimal(amount)) {
      setAmount(
        convertTradeInput(amount, inputUnit, next, effectiveMarketPrice, quoteAsset?.decimals ?? 6),
      );
    }
    setInputUnit(next);
    setError(null);
  }

  function toggleDelayedInputUnit(): void {
    const next: TradeInputUnit = delayedInputUnit === 'stable' ? 'token' : 'stable';
    if (
      next === 'token' &&
      !delayedQuantity &&
      isPositiveDecimal(delayedAmountUsd) &&
      effectiveMarketPrice
    ) {
      setDelayedQuantity(
        convertTradeInput(delayedAmountUsd, 'stable', 'token', effectiveMarketPrice),
      );
    } else if (
      next === 'stable' &&
      !delayedAmountUsd &&
      isPositiveDecimal(delayedQuantity) &&
      effectiveMarketPrice
    ) {
      setDelayedAmountUsd(
        convertTradeInput(delayedQuantity, 'token', 'stable', effectiveMarketPrice),
      );
    }
    setDelayedInputUnit(next);
  }

  function toggleChannel(): void {
    if (modeToggleDisabled) return;
    const next = channel === 'onchain' ? 'manual' : 'onchain';
    setChannel(next);
    if (next === 'manual') setDelayed(false);
    setError(null);
  }

  function handleCancelClick(): void {
    if (phase === 'signing' || phase === 'waiting_network' || phase === 'approval') {
      void cancelWalletWait();
      return;
    }
    if (phase === 'quoting' || phase === 'building') {
      runIdRef.current += 1;
      setPhase('idle');
      setError(null);
      if (order) void cancelSwap(order.id).catch(() => undefined);
      return;
    }
    onClose();
  }

  const sellInfo = !isBuy ? (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
          {isMultiClose ? `Выбранные ордера · ${trades.length}` : 'Текущая сделка'}
        </span>
        {trade ? (
          <span className="text-[10px] text-zinc-500">
            {trade.group.status === 'closed'
              ? 'Закрыта'
              : trade.group.status === 'partial'
                ? 'Частично'
                : 'Открыта'}
            {!isMultiClose ? ` · ${formatDate(trade.group.openedAt)}` : ''}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div>
          <div className="text-[10px] text-zinc-500">PL по продаже</div>
          <div
            className={cn(
              'mt-0.5 font-mono text-sm font-semibold',
              sellPnl?.gt(0) ? 'text-positive' : sellPnl?.lt(0) ? 'text-negative' : 'text-zinc-700',
            )}
          >
            {sellPnl ? formatSignedUsdTight(sellPnl.toFixed(2)) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500">Инвестиции</div>
          <div className="mt-0.5 font-mono text-sm text-zinc-700">
            {showPreview && sellCostBasis ? formatUsdTight(sellCostBasis.toFixed(2)) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500">Токены</div>
          <div className="mt-0.5 font-mono text-sm text-zinc-700">{closeRemainingText ?? '—'}</div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500">Курс</div>
          <div className="mt-0.5 font-mono text-sm text-zinc-700">
            {formatPrice(effectiveMarketPrice)}
          </div>
        </div>
      </div>
      {trade && !isMultiClose ? (
        <div className="text-[10px] text-zinc-500">
          Реализовано{' '}
          <span className={pnlTone(trade.group.realizedPnlUsd)}>
            {formatSignedUsdTight(trade.group.realizedPnlUsd)}
          </span>
          {' · '}В остатке{' '}
          <span className={pnlTone(trade.group.unrealizedPnlUsd)}>
            {trade.group.unrealizedPnlUsd
              ? formatSignedUsdTight(trade.group.unrealizedPnlUsd)
              : '—'}
          </span>
        </div>
      ) : null}
    </div>
  ) : null;

  const buyProtectionBlocks = (
    <>
      <TradeProtectionBlock
        tone="sky"
        title="Тейк-профит"
        checked={takeProfitEnabled}
        onCheckedChange={(checked) => {
          setTakeProfitEnabled(checked);
          if (!checked) setTakeProfitPct('');
          setError(null);
        }}
        value={takeProfitPct}
        onValueChange={(value) => {
          setTakeProfitPct(value);
          setError(null);
        }}
        onBlur={() => {
          if (takeProfitPct.trim() && Number(takeProfitPct) <= 0) setTakeProfitPct('');
        }}
        chips={[5, 10, 20, 50]}
        hint={buyTargetHint(takeProfitPct, 1)}
        error={takeProfit.error}
        disabled={executing || pendingSubmit || manualPending || stepUpOpen}
      />
      <TradeProtectionBlock
        tone="rose"
        title="Стоп-лосс"
        checked={stopLossEnabled}
        onCheckedChange={(checked) => {
          setStopLossEnabled(checked);
          if (!checked) setStopLossPct('');
          setError(null);
        }}
        value={stopLossPct}
        onValueChange={(value) => {
          setStopLossPct(value);
          setError(null);
        }}
        onBlur={() => {
          if (stopLossPct.trim() && Number(stopLossPct) <= 0) setStopLossPct('');
        }}
        chips={[5, 10, 20, 50]}
        hint={buyTargetHint(stopLossPct, -1)}
        error={stopLoss.error}
        disabled={executing || pendingSubmit || manualPending || stepUpOpen}
      />
    </>
  );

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
        title={`${headerAction} · ${assetSymbol}`}
        hideCloseButton
        headerStart={
          <TradeDrawerHeaderInfo
            token={token}
            chainCode={chainCode}
            chainName={chain?.name ?? null}
            actionLabel={headerAction}
          />
        }
        headerActions={
          <TradeModeToggle
            channel={channel}
            onToggle={toggleChannel}
            disabled={modeToggleDisabled}
          />
        }
        size="lg"
        placement={placement}
        bodyClassName="p-4"
        footer={
          delayed ? (
            <div className="w-full space-y-2">
              {error ? (
                <p role="alert" className="text-xs text-red-700">
                  {error}
                </p>
              ) : null}
              <div className="flex w-full items-center gap-3">
                <Button
                  variant="secondary"
                  onClick={onClose}
                  disabled={createPendingMutation.isPending}
                >
                  Отмена
                </Button>
                <Button
                  className="flex-1"
                  onClick={() => createPendingMutation.mutate()}
                  disabled={
                    createPendingMutation.isPending ||
                    !isPositiveDecimal(delayedAmountUsd) ||
                    !isPositiveDecimal(delayedTriggerPrice)
                  }
                >
                  {createPendingMutation.isPending ? <ButtonSpinner /> : null}
                  {createPendingMutation.isPending ? 'Создаю…' : 'Создать отложенную покупку'}
                </Button>
              </div>
            </div>
          ) : channel === 'manual' ? (
            <div className="w-full space-y-2">
              <div className="flex w-full items-center gap-3">
                <Button variant="secondary" onClick={onClose} disabled={manualPending}>
                  Отмена
                </Button>
                <Button
                  type="submit"
                  form="manual-order-form"
                  className="flex-1"
                  disabled={manualPending}
                >
                  {manualPending ? <ButtonSpinner /> : null}
                  {manualPending ? 'Сохраняю…' : isBuy ? 'Сохранить покупку' : 'Сохранить продажу'}
                </Button>
              </div>
            </div>
          ) : phase === 'success' ? (
            <Button className="w-full" onClick={onClose}>
              Готово
            </Button>
          ) : (
            <div className="w-full space-y-2">
              {(phase === 'signing' || phase === 'waiting_network') && order ? (
                <div className="flex items-center gap-3 text-[11px]">
                  {phase === 'signing' ||
                  (phase === 'waiting_network' && stalledKind === 'swap') ? (
                    <button
                      type="button"
                      className="font-medium text-emerald-700 underline-offset-2 hover:underline disabled:opacity-50"
                      onClick={() => void recoverOnChain(true)}
                      disabled={recovering}
                    >
                      {recovering ? '…' : 'Проверить'}
                    </button>
                  ) : null}
                  {explorerUrl ? (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-zinc-500 underline-offset-2 hover:underline"
                      title="История кошелька"
                    >
                      Кошелёк
                    </a>
                  ) : null}
                </div>
              ) : null}
              {error ? (
                <p role="alert" className="text-xs text-red-700">
                  {error}
                </p>
              ) : null}
              {phase === 'not_found' ? (
                <p className="text-xs text-amber-700">
                  Транзакция не найдена. Средства не списаны — можно повторить.
                </p>
              ) : null}
              {phase === 'action_required' ? (
                <p className="text-xs text-amber-700">
                  Сделка исполнена, учёт проверяется автоматически.
                </p>
              ) : null}
              <div className="flex w-full items-center gap-3">
                <Button variant="secondary" onClick={handleCancelClick} disabled={stepUpOpen}>
                  Отмена
                </Button>
                {!wallet.connected && phase === 'idle' ? (
                  <Button
                    className="flex-1"
                    onClick={() => void wallet.connect()}
                    disabled={
                      wallet.connecting ||
                      wallet.restoring ||
                      !wallet.projectId ||
                      onchainUnavailable
                    }
                    title={onchainUnavailable ? (onchainReason ?? undefined) : undefined}
                  >
                    {wallet.connecting || wallet.restoring ? <ButtonSpinner /> : null}
                    {wallet.connecting || wallet.restoring ? 'Подключение…' : 'Подключить кошелёк'}
                  </Button>
                ) : (
                  <Button
                    className="flex-1"
                    onClick={
                      phaseAction.kind === 'retry'
                        ? () => void retrySubmit()
                        : phaseAction.kind === 'submit'
                          ? () => void execute()
                          : undefined
                    }
                    disabled={
                      onchainUnavailable && phase === 'idle'
                        ? true
                        : phaseAction.kind === 'submit'
                          ? !canSubmit || onchainUnavailable
                          : phaseAction.disabled
                    }
                    title={
                      onchainUnavailable && phase === 'idle'
                        ? (onchainReason ?? undefined)
                        : undefined
                    }
                  >
                    {phaseAction.loading ? <ButtonSpinner /> : null}
                    {onchainUnavailable && phase === 'idle' ? 'Недоступно' : phaseAction.label}
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        <div className="space-y-3">
          {!isBuy && trade && (dustDone || canWriteOffDust) ? (
            dustDone ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                Остаток списан, сделка закрыта.
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <div className="font-medium">Остаток — пыль</div>
                <p className="mt-0.5 text-[11px] text-amber-800">
                  {formatTokenAmountCompact(trade.group.remainingAmount, 8)} {assetSymbol} ≈{' '}
                  {formatUsdTight(remainingValue?.toFixed(2))}. Продать его через KyberSwap нельзя;
                  можно списать и закрыть сделку.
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
            )
          ) : null}

          <div className={channel === 'onchain' ? 'space-y-3' : 'hidden'}>
            <div
              data-testid="trade-amount-row"
              className={cn(
                'rounded-2xl border border-zinc-200 bg-zinc-50/70 px-3 py-3 transition',
                delayed && 'opacity-60',
              )}
            >
              <BorderlessAmountField
                icon={
                  <TokenIcon
                    logoUrl={isBuy ? (inputUnit === 'token' ? token.logoUrl : null) : token.logoUrl}
                    symbol={
                      isBuy ? (inputUnit === 'token' ? assetSymbol : quoteDisplay) : assetSymbol
                    }
                    className="h-10 w-10 text-sm"
                  />
                }
                onIconClick={isBuy ? toggleInputUnit : undefined}
                iconLabel={
                  isBuy && inputUnit === 'token'
                    ? `Вводить в ${quoteDisplay}`
                    : `Вводить в ${assetSymbol}`
                }
                iconDisabled={executing || isMultiClose || delayed}
                value={amount}
                onValueChange={(value) => {
                  setAmount(value);
                  setError(null);
                }}
                onBlur={() => {
                  if (!isBuy && isPositiveDecimal(amount)) {
                    setAmount(roundTokenAmount(amount, effectiveMarketPrice));
                  }
                }}
                disabled={executing || isMultiClose || delayed}
                ariaLabel={
                  isBuy
                    ? inputUnit === 'token'
                      ? `Количество ${assetSymbol}`
                      : 'Сумма покупки'
                    : `Количество ${assetSymbol}`
                }
                right={
                  <StablecoinSelect
                    options={quoteOptions}
                    value={quoteDisplay}
                    onChange={(symbol) => {
                      setQuoteSymbol(symbol);
                      setError(null);
                    }}
                    balances={balanceBySymbol}
                    disabled={executing || isMultiClose || delayed}
                  />
                }
              />
              {isBuy && inputUnit === 'token' ? (
                <div className="mt-1.5 pl-[50px] text-[11px] text-zinc-500">
                  {buyTokenPriceMissing
                    ? 'Нет цены токена для пересчёта — переключитесь на ввод в стейблкоине.'
                    : 'Сумма в стейблкоине считается по текущему курсу.'}
                </div>
              ) : null}
              {!isBuy && !isMultiClose ? (
                <div className="mt-1.5 flex flex-wrap gap-1 pl-[50px]">
                  {[10, 25, 50, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50"
                      onClick={() =>
                        setAmount(
                          roundTokenAmount(
                            remainingForSell?.mul(pct).div(100).toFixed(tokenAmountDigits(token)) ??
                              '0',
                            effectiveMarketPrice,
                          ),
                        )
                      }
                      disabled={executing || delayed || !remainingForSell}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              ) : null}
              {sellExceedsRemaining && trade ? (
                <p className="mt-1.5 pl-[50px] text-xs text-red-700">
                  Нельзя продать больше остатка:{' '}
                  {formatTokenAmountForPrice(
                    remainingForSell?.toString() ?? '0',
                    effectiveMarketPrice,
                  )}{' '}
                  {assetSymbol}.
                </p>
              ) : null}
            </div>

            {!delayed ? (
              <TradeReceiveCard
                receiveLabel={receiveLabel}
                receiveValue={receiveValue}
                difference={difference}
                minimum={minimumText}
                gasUsd={previewData?.gasUsd}
                priceImpactBps={previewData?.priceImpactBps}
                slippageBps={effectiveSlippageBps}
                slippageOptions={slippageOptions}
                onSlippageChange={setSlippageBps}
                slippageDisabled={executing || delayed}
                extra={sellInfo ?? undefined}
                previewError={previewErrorMessage}
                previewFetching={preview.isFetching}
                onRetryPreview={() => void preview.refetch()}
              />
            ) : null}

            {isBuy ? (
              <>
                <TradeCollapsibleBlock
                  id="trade-delayed"
                  title="Отложенная покупка"
                  summary={delayed ? 'Верхний ввод отключён' : 'Цена срабатывания и сумма'}
                  checked={delayed}
                  onCheckedChange={(checked) => {
                    setDelayed(checked);
                    setError(null);
                  }}
                  disabled={executing || createPendingMutation.isPending}
                >
                  <div className="space-y-3">
                    <BorderlessAmountField
                      icon={
                        <TokenIcon
                          logoUrl={delayedInputUnit === 'token' ? token.logoUrl : null}
                          symbol={delayedInputUnit === 'token' ? assetSymbol : quoteDisplay}
                          className="h-10 w-10 text-sm"
                        />
                      }
                      onIconClick={toggleDelayedInputUnit}
                      iconLabel={
                        delayedInputUnit === 'token'
                          ? `Вводить в ${quoteDisplay}`
                          : `Вводить в ${assetSymbol}`
                      }
                      value={delayedInputUnit === 'token' ? delayedQuantity : delayedAmountUsd}
                      onValueChange={(value) => {
                        if (delayedInputUnit === 'token') changeDelayedQuantity(value);
                        else changeDelayedAmount(value);
                        setError(null);
                      }}
                      disabled={executing || createPendingMutation.isPending}
                      ariaLabel={
                        delayedInputUnit === 'token'
                          ? `Количество ${assetSymbol} для отложенной покупки`
                          : 'Сумма отложенной покупки'
                      }
                      testId="trade-delayed-amount-input"
                      inputClassName="text-3xl"
                    />
                    <div className="flex items-baseline gap-2 rounded-xl bg-zinc-50 px-3 py-2">
                      <span className="shrink-0 text-[11px] text-zinc-500">
                        Цена срабатывания, $
                      </span>
                      <input
                        data-testid="trade-delayed-trigger-input"
                        aria-label="Цена срабатывания"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={delayedTriggerPrice}
                        onChange={(event) => {
                          changeDelayedPrice(event.target.value);
                          setError(null);
                        }}
                        placeholder="0.00"
                        disabled={executing || createPendingMutation.isPending}
                        className="min-w-0 flex-1 border-0 bg-transparent p-0 text-right font-mono text-2xl font-semibold tracking-tight text-zinc-900 outline-none placeholder:text-zinc-300 disabled:opacity-50"
                      />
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
                </TradeCollapsibleBlock>
                {channel === 'onchain' ? buyProtectionBlocks : null}
              </>
            ) : !isMultiClose && trade && channel === 'onchain' ? (
              <ProtectionEditor
                trade={trade}
                currentPrice={effectiveMarketPrice}
                onUpdated={replaceTrade}
              />
            ) : null}
          </div>

          <div className={channel === 'manual' ? 'space-y-3' : 'hidden'}>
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
            {isBuy && channel === 'manual' ? buyProtectionBlocks : null}
            {!isBuy && !isMultiClose && trade && channel === 'manual' ? (
              <ProtectionEditor
                trade={trade}
                currentPrice={effectiveMarketPrice}
                onUpdated={replaceTrade}
              />
            ) : null}
          </div>
        </div>
      </Drawer>

      {stepUpOpen
        ? createPortal(
            <div className="dialog-overlay-enter fixed inset-0 z-[70] flex items-center justify-center bg-zinc-900/40 p-4">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Подтвердите TOTP"
                className="dialog-panel-enter w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl"
              >
                <h3 className="text-lg font-semibold text-zinc-900">Подтвердите TOTP</h3>
                <p className="mt-1 text-sm text-zinc-500">
                  Для этой суммы нужен свежий код двухфакторной аутентификации.
                </p>
                <Input
                  className="mt-3 font-mono tracking-[0.3em]"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  autoFocus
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
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function ButtonSpinner() {
  return (
    <span
      data-testid="trade-button-spinner"
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
      aria-hidden="true"
    />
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
  const [stopEnabled, setStopEnabled] = useState(Boolean(group.stopLossPct));
  const [takeEnabled, setTakeEnabled] = useState(Boolean(group.takeProfitPct));
  const [stopPct, setStopPct] = useState(group.stopLossPct ?? '');
  const [takePct, setTakePct] = useState(group.takeProfitPct ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const valuesRef = useRef({ stopEnabled, stopPct, takeEnabled, takePct });
  valuesRef.current = { stopEnabled, stopPct, takeEnabled, takePct };
  const savedRef = useRef(`${group.stopLossPct ?? ''}|${group.takeProfitPct ?? ''}`);
  const savingRef = useRef(false);

  function effectiveKey(values: {
    stopEnabled: boolean;
    stopPct: string;
    takeEnabled: boolean;
    takePct: string;
  }): string {
    return `${values.stopEnabled ? values.stopPct : ''}|${values.takeEnabled ? values.takePct : ''}`;
  }

  useEffect(() => {
    if (group.status === 'closed') return;
    setStopEnabled(Boolean(group.stopLossPct));
    setTakeEnabled(Boolean(group.takeProfitPct));
    setStopPct(group.stopLossPct ?? '');
    setTakePct(group.takeProfitPct ?? '');
    savedRef.current = `${group.stopLossPct ?? ''}|${group.takeProfitPct ?? ''}`;
    // Only reset the draft when the edited order changes, not on each poll.
  }, [group.id]);

  const saveNow = useCallback(async () => {
    const current = valuesRef.current;
    const key = effectiveKey(current);
    if (key === savedRef.current || savingRef.current) return;
    const stop = current.stopEnabled
      ? parseProtectionPct(current.stopPct, 1, 90, 'Стоп-лосс')
      : { value: null, error: null };
    const take = current.takeEnabled
      ? parseProtectionPct(current.takePct, 1, 1000, 'Тейк-профит')
      : { value: null, error: null };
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
      if (saved && effectiveKey(valuesRef.current) !== savedRef.current) {
        void saveNow();
      }
    }
  }, [group.id, onUpdated, queryClient]);

  useEffect(() => {
    const key = effectiveKey({ stopEnabled, stopPct, takeEnabled, takePct });
    if (key === savedRef.current) return;
    const timer = window.setTimeout(() => void saveNow(), 700);
    return () => window.clearTimeout(timer);
  }, [stopEnabled, stopPct, takeEnabled, takePct, saveNow]);

  useEffect(
    () => () => {
      const current = valuesRef.current;
      const key = effectiveKey(current);
      if (key === savedRef.current) return;
      const stop = current.stopEnabled
        ? parseProtectionPct(current.stopPct, 1, 90, 'Стоп-лосс')
        : { value: null, error: null };
      const take = current.takeEnabled
        ? parseProtectionPct(current.takePct, 1, 1000, 'Тейк-профит')
        : { value: null, error: null };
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

  const stopParsed = stopEnabled
    ? parseProtectionPct(stopPct, 1, 90, 'Стоп-лосс')
    : { value: null, error: null };
  const takeParsed = takeEnabled
    ? parseProtectionPct(takePct, 1, 1000, 'Тейк-профит')
    : { value: null, error: null };

  return (
    <div className="space-y-2">
      {status === 'saving' ? (
        <div className="text-right text-[10px] text-zinc-400">Сохраняю…</div>
      ) : null}
      {status === 'error' && error ? (
        <div role="alert" className="text-right text-[10px] text-red-700">
          {error}
        </div>
      ) : null}
      <TradeProtectionBlock
        tone="sky"
        title="Тейк-профит"
        checked={takeEnabled}
        onCheckedChange={(checked) => {
          setTakeEnabled(checked);
          if (!checked) setTakePct('');
          setStatus('idle');
        }}
        value={takePct}
        onValueChange={(value) => {
          setTakePct(value);
          setStatus('idle');
        }}
        onBlur={() => void saveNow()}
        chips={[5, 10, 20, 50]}
        hint={targetHint(takePct, 1)}
        error={takeParsed.error}
      />
      <TradeProtectionBlock
        tone="rose"
        title="Стоп-лосс"
        checked={stopEnabled}
        onCheckedChange={(checked) => {
          setStopEnabled(checked);
          if (!checked) setStopPct('');
          setStatus('idle');
        }}
        value={stopPct}
        onValueChange={(value) => {
          setStopPct(value);
          setStatus('idle');
        }}
        onBlur={() => void saveNow()}
        chips={[5, 10, 20, 50]}
        hint={targetHint(stopPct, -1)}
        error={stopParsed.error}
      />
    </div>
  );
}
