import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { TokenIcon } from '@/components/token-icon';
import {
  ApiError,
  buildSwap,
  buildSwapApproval,
  cancelSwap,
  createPendingOrder,
  cancelSwapSigning,
  fetchAssets,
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
  type SwapBuildResponse,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useConfirm } from '@/lib/confirm';
import {
  formatPrice,
  formatSignedUsdTight,
  formatUsd,
  formatUsdTight,
  normalizeDecimalInput,
  pnlTone,
} from '@/lib/format';
import { useWallet } from '@/lib/wallet-context';
import { formatTokenAmountForPrice, roundTokenAmount } from '@/lib/token-amount';
import { ManualOrderForm } from './manual-order-form';
import { resolveOnchainAvailability } from './trade-availability';
import { quoteAndBuildWithRecovery } from './trade-build';
import { isPositivePrice } from './trade-amount';
import {
  clampDelayedShift,
  delayedTriggerPrice,
  syncBuyFromToken,
  syncBuyFromUsd,
  syncSellFromToken,
  syncSellFromUsd,
} from './trade-fields';
import { swapPhaseAction } from './trade-action';
import {
  BorderlessAmountField,
  TradeAutomationBlock,
  TradeDataPanel,
  TradeDrawerHeaderInfo,
  TradeModeToggle,
  TradeShiftControls,
} from './trade-drawer-ui';
import { TradeCurrencySelect } from './stablecoin-select';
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
  const [mode, setMode] = useState<Mode>(initialMode);
  const [channel, setChannel] = useState<'onchain' | 'manual'>('onchain');
  const [automationEnabled, setAutomationEnabled] = useState(false);
  const [stopLossPct, setStopLossPct] = useState('');
  const [takeProfitPct, setTakeProfitPct] = useState('');
  const [delayed, setDelayed] = useState(false);
  const [delayedShiftPct, setDelayedShiftPct] = useState(5);
  const [buyUsd, setBuyUsd] = useState('');
  const [buyTokens, setBuyTokens] = useState('');
  const buyLastEdited = useRef<'usd' | 'token'>('usd');
  const [sellTokens, setSellTokens] = useState('');
  const [sellUsd, setSellUsd] = useState('');
  const sellLastEdited = useRef<'token' | 'usd'>('token');
  const prefilledSellTradeRef = useRef<string | null>(null);
  const [manualQuoteAssetId, setManualQuoteAssetId] = useState('');
  const [manualPending, setManualPending] = useState(false);
  const [quoteSymbol, setQuoteSymbol] = useState('USDC');
  const [slippageBps, setSlippageBps] = useState<number | null>(null);
  const manualAssets = useQuery({
    queryKey: ['assets'],
    queryFn: fetchAssets,
    enabled: channel === 'manual',
  });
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
  const stopLoss = automationEnabled
    ? parseProtectionPct(stopLossPct, 1, 90, 'Стоп-лосс')
    : { value: null, error: null };
  const takeProfit = automationEnabled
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
  const availability = config.data
    ? resolveOnchainAvailability({
        enabled: config.data.enabled,
        chainCode: token.chainCode,
        chainSupported: Boolean(chain),
        chainExecutionEnabled: Boolean(chain?.executionEnabled),
        hasContract: Boolean(token.contractAddress),
        hasAssetAddress: Boolean(assetAddress),
      })
    : { available: false, reason: null };
  const onchainConfigured = availability.available;
  const onchainReason = availability.reason;
  const quoteOptions = chainCode ? quoteAssetOptions(config.data, chainCode) : [];
  const quoteAsset = quoteOptions.find((item) => item.symbol === quoteSymbol) ?? quoteOptions[0];
  const quoteDisplay = quoteAsset?.symbol ?? quoteSymbol;
  const manualCashAssets = (manualAssets.data?.assets ?? []).filter(
    (asset) => asset.isCashEquivalent && asset.chainCode === token.chainCode,
  );
  const manualQuoteAsset =
    manualCashAssets.find((asset) => asset.id === manualQuoteAssetId) ??
    manualCashAssets.find((asset) => asset.symbol === 'USDT') ??
    manualCashAssets.find((asset) => asset.symbol === 'USDC') ??
    manualCashAssets[0] ??
    null;
  const sourceSymbol = channel === 'manual' ? (manualQuoteAsset?.symbol ?? 'USDC') : quoteDisplay;
  const sourceLogoUrl = channel === 'manual' ? (manualQuoteAsset?.logoUrl ?? null) : null;
  const sourceDecimals =
    channel === 'manual' ? (manualQuoteAsset?.decimals ?? 6) : (quoteAsset?.decimals ?? 6);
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
  const delayedReferencePrice = delayedTriggerPrice(effectiveMarketPrice, delayedShiftPct);
  const quoteAmount = mode === 'buy' ? buyUsd : sellTokens;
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
    if (mode !== 'sell' || trades.length === 0) return;
    const key = trades.map((item) => item.group.id).join(',');
    if (prefilledSellTradeRef.current === key) return;
    prefilledSellTradeRef.current = key;
    const remaining = trades.reduce(
      (sum, item) => sum.plus(item.group.remainingAmount),
      new Decimal(0),
    );
    const raw = normalizeDecimalInput(
      remaining.toFixed(tokenAmountDigits(token)),
      tokenAmountDigits(token),
    );
    setSellTokens(raw);
    setSellUsd(syncSellFromToken(raw, effectiveMarketPrice).usdAmount);
  }, [mode, trades, effectiveMarketPrice, token]);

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
      const raw = normalizeDecimalInput(
        total.toFixed(tokenAmountDigits(token)),
        tokenAmountDigits(token),
      );
      prefilledSellTradeRef.current = details.map((detail) => detail.group.id).join(',');
      setSellTokens(raw);
      setSellUsd(syncSellFromToken(raw, effectiveMarketPrice).usdAmount);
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
    isStale: () => boolean,
  ): Promise<{ quoted: SwapOrderDetail; built: SwapBuildResponse }> {
    return quoteAndBuildWithRecovery<SwapOrderDetail, SwapBuildResponse>({
      quote: () => quoteSwap(request),
      build: (quoted) => buildSwap(quoted.id, wallet.address as string),
      cancel: (quoted) => cancelSwap(quoted.id),
      isStale,
      isStepUpRequired: (err) => err instanceof ApiError && isStepUpRequired(err.code),
      isBuildRetryable: (err) => err instanceof ApiError && isBuildRetryable(err.code),
      askStepUp,
      onQuoted: setOrder,
      onBuilding: () => setPhase('building'),
    });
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

      const quotedResult = await buildWithRecovery(request, isStale);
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
  const previewData = preview.data;
  const kyberPrice = previewData ? orderPrice(previewData, mode) : null;
  const fieldPrice = effectiveMarketPrice ?? kyberPrice;
  const difference = priceDifference(effectiveMarketPrice, kyberPrice);
  const previewStale = previewAmount !== quoteAmount;
  const showPreview = channel === 'onchain' && !delayed && !sellExceedsRemaining && !previewStale;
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
  const sellProceedsUsd =
    showPreview && previewData
      ? previewData.amountOutUsd
        ? new Decimal(previewData.amountOutUsd)
        : new Decimal(previewData.amountOut)
      : enteredAmount && effectiveMarketPrice
        ? enteredAmount.mul(effectiveMarketPrice)
        : null;
  const sellPnl =
    !isBuy && sellCostBasis && sellProceedsUsd ? sellProceedsUsd.minus(sellCostBasis) : null;
  const canSubmit =
    Boolean(config.data?.enabled) &&
    Boolean(chain?.executionEnabled) &&
    Boolean(tokenIn && tokenOut) &&
    Boolean(wallet.connected) &&
    isPositiveDecimal(quoteAmount) &&
    !sellExceedsRemaining &&
    !protectionError &&
    (mode === 'buy' || tradeGroupIds.length > 0) &&
    !executing &&
    !pendingSubmit;

  const buyAmountUsd =
    delayed || channel === 'manual'
      ? Number(buyUsd)
      : previewData?.amountInUsd
        ? Number(previewData.amountInUsd)
        : Number(buyUsd);

  function buyTargetHint(pct: string, direction: 1 | -1): string | undefined {
    const reference =
      delayed && delayedReferencePrice ? delayedReferencePrice : effectiveMarketPrice;
    const value = Number(pct);
    if (!reference || !pct.trim() || !Number.isFinite(value) || value <= 0) {
      return undefined;
    }
    const target = new Decimal(reference).mul(1 + (direction * value) / 100);
    const result =
      Number.isFinite(buyAmountUsd) && buyAmountUsd > 0 ? buyAmountUsd * (value / 100) : null;
    return `Цель ${formatPrice(target.toFixed(18))}${
      result !== null ? ` · ${direction > 0 ? '+' : '−'}${formatUsd(result.toFixed(2))}` : ''
    }`;
  }

  const headerAction = isBuy
    ? 'Создание ордера'
    : isMultiClose
      ? `Закрытие ${trades.length} ордеров`
      : 'Закрытие ордера';
  const idleLabel = isBuy ? `Купить ${assetSymbol}` : `Продать ${assetSymbol}`;
  const phaseAction = swapPhaseAction(phase, idleLabel);
  const effectiveSlippageBps = slippageBps ?? config.data?.defaultSlippageBps ?? 50;
  const slippageOptions = Array.from(
    new Set([config.data?.defaultSlippageBps ?? 50, 10, 50, 100, 200]),
  )
    .filter((value) => value <= (config.data?.maxSlippageBps ?? 200))
    .sort((left, right) => left - right);
  const onchainUnavailable = Boolean(config.data) && !onchainConfigured;
  const previewErrorMessage =
    channel === 'onchain' && preview.isError
      ? toRussianError(preview.error, 'Не удалось получить котировку')
      : null;

  function protectionSummary(
    takeProfitValue: string | number | null | undefined,
    stopLossValue: string | number | null | undefined,
  ): string | null {
    const parts: string[] = [];
    const take = Number(takeProfitValue);
    const stop = Number(stopLossValue);
    if (
      takeProfitValue !== null &&
      takeProfitValue !== undefined &&
      Number.isFinite(take) &&
      take > 0
    ) {
      parts.push(`+${take}%`);
    }
    if (
      stopLossValue !== null &&
      stopLossValue !== undefined &&
      Number.isFinite(stop) &&
      stop > 0
    ) {
      parts.push(`−${stop}%`);
    }
    return parts.length > 0 ? parts.join(' / ') : null;
  }

  function tokenQuantityText(value: string | null | undefined): string {
    return value && isPositiveDecimal(value)
      ? `${formatTokenAmountForPrice(value, effectiveMarketPrice)} ${assetSymbol}`
      : '—';
  }

  function priceValueText(value: string | null | undefined): string {
    return value && isPositiveDecimal(value) ? formatPrice(value) : '—';
  }

  function usdValueText(value: string | null | undefined): string {
    return value && isPositiveDecimal(value) ? formatUsdTight(value) : '—';
  }

  const closeRemaining =
    mode === 'sell'
      ? (remainingForSell ?? (trade ? new Decimal(trade.group.remainingAmount) : null))
      : null;
  const closeRemainingText = closeRemaining
    ? `${formatTokenAmountForPrice(closeRemaining.toString(), effectiveMarketPrice)} ${assetSymbol}`
    : null;
  const tradeProtectionLabel = protectionSummary(
    trade?.group.takeProfitPct,
    trade?.group.stopLossPct,
  );
  const activeProtectionLabel = protectionSummary(takeProfit.value, stopLoss.value);
  const displayBuyTokens =
    !delayed && channel === 'onchain' && showPreview && amountOut ? amountOut : buyTokens;
  const buyOutputValue =
    displayBuyTokens && isPositiveDecimal(displayBuyTokens)
      ? formatTokenAmountForPrice(displayBuyTokens, effectiveMarketPrice)
      : '—';
  const buyPrice = delayed
    ? delayedReferencePrice
    : channel === 'manual'
      ? effectiveMarketPrice
      : (kyberPrice ?? effectiveMarketPrice);
  const preliminaryRows: Array<{
    label: string;
    value: string;
    tone?: 'positive' | 'negative' | 'default';
  }> = [
    { label: 'Курс покупки', value: priceValueText(buyPrice) },
    { label: 'Токены', value: tokenQuantityText(displayBuyTokens) },
    { label: 'Инвестиции', value: usdValueText(buyUsd) },
    ...(activeProtectionLabel ? [{ label: 'Тейки и стоп', value: activeProtectionLabel }] : []),
  ];
  const delayedRows: Array<{
    label: string;
    value: string;
    tone?: 'positive' | 'negative' | 'default';
  }> = [
    { label: 'Курс покупки', value: priceValueText(delayedReferencePrice) },
    { label: 'Сдвиг', value: `−${clampDelayedShift(delayedShiftPct)}%` },
    { label: 'Токены', value: tokenQuantityText(buyTokens) },
    { label: 'Инвестиции', value: usdValueText(buyUsd) },
    ...(activeProtectionLabel ? [{ label: 'Тейки и стоп', value: activeProtectionLabel }] : []),
  ];
  const displaySellUsd = channel === 'onchain' && showPreview && amountOut ? amountOut : sellUsd;
  const sellOutputValue =
    displaySellUsd && isPositiveDecimal(displaySellUsd)
      ? formatTokenAmountForPrice(displaySellUsd, outputPrice)
      : '—';
  const sellRows: Array<{
    label: string;
    value: string;
    tone?: 'positive' | 'negative' | 'default';
  }> = [
    {
      label: 'PL по продаже',
      value: sellPnl ? formatSignedUsdTight(sellPnl.toFixed(2)) : '—',
      tone: sellPnl?.gt(0) ? 'positive' : sellPnl?.lt(0) ? 'negative' : 'default',
    },
    {
      label: 'Инвестиции',
      value: sellCostBasis ? formatUsdTight(sellCostBasis.toFixed(2)) : '—',
    },
    { label: 'Токены', value: closeRemainingText ?? '—' },
    { label: 'Курс', value: priceValueText(effectiveMarketPrice) },
    ...(tradeProtectionLabel ? [{ label: 'Тейки и стоп', value: tradeProtectionLabel }] : []),
  ];
  const sellExtra =
    trade && !isMultiClose ? (
      <div className="text-[10px] text-zinc-500">
        Реализовано{' '}
        <span className={pnlTone(trade.group.realizedPnlUsd)}>
          {formatSignedUsdTight(trade.group.realizedPnlUsd)}
        </span>
        {' · '}В остатке{' '}
        <span className={pnlTone(trade.group.unrealizedPnlUsd)}>
          {trade.group.unrealizedPnlUsd ? formatSignedUsdTight(trade.group.unrealizedPnlUsd) : '—'}
        </span>
      </div>
    ) : undefined;

  useEffect(() => {
    if (mode !== 'buy' || delayed || channel !== 'onchain' || buyLastEdited.current !== 'usd') {
      return;
    }
    if (!showPreview || !amountOut || !isPositiveDecimal(amountOut)) return;
    const next = normalizeDecimalInput(amountOut, tokenAmountDigits(token));
    if (next && next !== buyTokens) setBuyTokens(next);
  }, [mode, delayed, channel, showPreview, amountOut, token, buyTokens]);

  const metrics =
    channel === 'onchain' && !delayed
      ? {
          minimum: minimumOut
            ? `${formatTokenAmountForPrice(minimumOut, outputPrice)} ${
                isBuy ? assetSymbol : sourceSymbol
              }`
            : null,
          gasUsd: previewData?.gasUsd,
          priceImpactBps: previewData?.priceImpactBps,
          slippageBps: effectiveSlippageBps,
          slippageOptions,
          onSlippageChange: setSlippageBps,
          slippageDisabled: executing || pendingSubmit || stepUpOpen,
        }
      : null;

  const manualSourceOptions = manualCashAssets.map((asset) => ({
    symbol: asset.symbol,
    name: asset.name,
    logoUrl: asset.logoUrl ?? null,
  }));
  const onchainSourceOptions = quoteOptions.map((item) => ({
    symbol: item.symbol,
    name: item.name,
    logoUrl: null,
    balance: balanceBySymbol.get(item.symbol) ?? null,
  }));

  function changeBuyUsd(value: string): void {
    setBuyUsd(value);
    buyLastEdited.current = 'usd';
    const price = delayed ? delayedReferencePrice : fieldPrice;
    if (!(channel === 'manual' && !isPositivePrice(price))) {
      setBuyTokens(syncBuyFromUsd(value, price).tokenAmount);
    }
    setError(null);
  }

  function changeBuyTokens(value: string): void {
    setBuyTokens(value);
    buyLastEdited.current = 'token';
    const price = delayed ? delayedReferencePrice : fieldPrice;
    if (!(channel === 'manual' && !isPositivePrice(price))) {
      setBuyUsd(syncBuyFromToken(value, price, sourceDecimals).amountUsd);
    }
    setError(null);
  }

  function changeSellTokens(value: string): void {
    setSellTokens(value);
    sellLastEdited.current = 'token';
    if (!(channel === 'manual' && !isPositivePrice(fieldPrice))) {
      setSellUsd(syncSellFromToken(value, fieldPrice).usdAmount);
    }
    setError(null);
  }

  function changeSellUsd(value: string): void {
    setSellUsd(value);
    sellLastEdited.current = 'usd';
    if (!(channel === 'manual' && !isPositivePrice(fieldPrice))) {
      setSellTokens(syncSellFromUsd(value, fieldPrice).tokenAmount);
    }
    setError(null);
  }

  function changeDelayedMode(next: boolean): void {
    setDelayed(next);
    setError(null);
    const price = next ? delayedTriggerPrice(effectiveMarketPrice, delayedShiftPct) : fieldPrice;
    if (buyLastEdited.current === 'token') {
      setBuyUsd(syncBuyFromToken(buyTokens, price, sourceDecimals).amountUsd);
    } else {
      setBuyTokens(syncBuyFromUsd(buyUsd, price).tokenAmount);
    }
  }

  function changeDelayedShift(next: number): void {
    const clamped = clampDelayedShift(next);
    setDelayedShiftPct(clamped);
    const price = delayedTriggerPrice(effectiveMarketPrice, clamped);
    if (buyLastEdited.current === 'token') {
      setBuyUsd(syncBuyFromToken(buyTokens, price, sourceDecimals).amountUsd);
    } else {
      setBuyTokens(syncBuyFromUsd(buyUsd, price).tokenAmount);
    }
    setError(null);
  }

  function setSellPercent(pct: number): void {
    if (!remainingForSell) return;
    const value =
      pct === 100
        ? normalizeDecimalInput(remainingForSell.toString(), tokenAmountDigits(token))
        : roundTokenAmount(
            remainingForSell.mul(pct).div(100).toFixed(tokenAmountDigits(token)),
            fieldPrice,
          );
    setSellTokens(value);
    sellLastEdited.current = 'token';
    if (!(channel === 'manual' && !isPositivePrice(fieldPrice))) {
      setSellUsd(syncSellFromToken(value, fieldPrice).usdAmount);
    }
    setError(null);
  }

  function toggleChannel(): void {
    if (modeToggleDisabled) return;
    const next = channel === 'onchain' ? 'manual' : 'onchain';
    setChannel(next);
    if (next === 'manual' && delayed) {
      setDelayed(false);
      const decimals = manualQuoteAsset?.decimals ?? 6;
      if (buyLastEdited.current === 'token') {
        setBuyUsd(syncBuyFromToken(buyTokens, fieldPrice, decimals).amountUsd);
      } else {
        setBuyTokens(syncBuyFromUsd(buyUsd, fieldPrice).tokenAmount);
      }
    }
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
      return;
    }
    onClose();
  }

  const delayedReady = Boolean(
    delayed && delayedReferencePrice && isPositiveDecimal(buyUsd) && !protectionError,
  );
  const createPendingMutation = useMutation({
    mutationFn: () => {
      if (protectionError) throw new Error(protectionError);
      if (!delayedReferencePrice || !isPositiveDecimal(buyUsd)) {
        throw new Error('Заполните сумму отложенной покупки.');
      }
      return createPendingOrder({
        assetId: token.id,
        amountUsd: buyUsd.trim(),
        triggerPriceUsd: delayedReferencePrice,
        stopLossPct: stopLoss.value,
        takeProfitPct: takeProfit.value,
      });
    },
    onSuccess: () => {
      onCompletedRef.current?.();
      onClose();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось создать отложенную покупку')),
  });
  const modeToggleDisabled =
    executing ||
    pendingSubmit ||
    stepUpOpen ||
    manualPending ||
    isMultiClose ||
    createPendingMutation.isPending;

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
                  disabled={createPendingMutation.isPending || !delayedReady}
                >
                  {createPendingMutation.isPending ? <ButtonSpinner /> : null}
                  {createPendingMutation.isPending ? 'Создаю…' : 'Создать отложенную покупку'}
                </Button>
              </div>
            </div>
          ) : channel === 'manual' ? (
            <div className="w-full space-y-2">
              {isBuy && protectionError ? (
                <p role="alert" className="text-xs text-red-700">
                  {protectionError}
                </p>
              ) : null}
              <div className="flex w-full items-center gap-3">
                <Button variant="secondary" onClick={onClose} disabled={manualPending}>
                  Отмена
                </Button>
                <Button
                  type="submit"
                  form="manual-order-form"
                  className="flex-1"
                  disabled={manualPending || (isBuy && Boolean(protectionError))}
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
                {!wallet.connected && phase === 'idle' && !onchainUnavailable ? (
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
          <div
            data-testid="trade-controls-row"
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            {channel === 'manual' ? (
              <TradeCurrencySelect
                options={manualSourceOptions}
                value={manualQuoteAsset?.symbol ?? ''}
                onChange={(symbol) => {
                  const found = manualCashAssets.find((asset) => asset.symbol === symbol);
                  if (found) setManualQuoteAssetId(found.id);
                  setError(null);
                }}
                disabled={manualPending}
                ariaLabel="Счёт USD"
              />
            ) : (
              <TradeCurrencySelect
                options={onchainSourceOptions}
                value={quoteDisplay}
                onChange={(symbol) => {
                  setQuoteSymbol(symbol);
                  setError(null);
                }}
                disabled={executing || pendingSubmit || manualPending}
                ariaLabel={isBuy ? 'Счёт USD' : 'Валюта получения'}
              />
            )}
            {isBuy ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-zinc-700">
                    Автоматика{' '}
                    <span className="text-[10px] font-normal text-zinc-400">стоп и тейки</span>
                  </span>
                  <Switch
                    label="Включить Автоматика"
                    checked={automationEnabled}
                    onChange={(checked) => {
                      setAutomationEnabled(checked);
                      setError(null);
                    }}
                    disabled={executing || pendingSubmit || manualPending || stepUpOpen}
                  />
                </div>
                {channel === 'onchain' ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-zinc-700">
                      Отложенная{' '}
                      <span className="text-[10px] font-normal text-zinc-400">
                        купить когда курс будет
                      </span>
                    </span>
                    <Switch
                      label="Включить Отложенная"
                      checked={delayed}
                      onChange={changeDelayedMode}
                      disabled={
                        executing || pendingSubmit || stepUpOpen || createPendingMutation.isPending
                      }
                    />
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          {isBuy && automationEnabled ? (
            <TradeAutomationBlock
              takeProfitPct={takeProfitPct}
              stopLossPct={stopLossPct}
              onTakeProfitChange={(value) => {
                setTakeProfitPct(value);
                setError(null);
              }}
              onStopLossChange={(value) => {
                setStopLossPct(value);
                setError(null);
              }}
              takeProfitHint={buyTargetHint(takeProfitPct, 1)}
              stopLossHint={buyTargetHint(stopLossPct, -1)}
              takeProfitError={takeProfit.error}
              stopLossError={stopLoss.error}
              disabled={executing || pendingSubmit || manualPending || stepUpOpen}
            />
          ) : null}

          {isBuy ? (
            <TradeDataPanel
              outputLabel={`Получите ${assetSymbol}`}
              outputValue={buyOutputValue}
              difference={channel === 'onchain' && !delayed ? difference : null}
              metrics={metrics}
              subblockTitle={delayed ? 'Отложенная сделка' : 'Предварительная сделка'}
              subblockRows={delayed ? delayedRows : preliminaryRows}
              previewError={previewErrorMessage}
              previewFetching={preview.isFetching}
              onRetryPreview={() => void preview.refetch()}
              delayed={delayed}
            />
          ) : (
            <TradeDataPanel
              outputLabel={`Получите ${sourceSymbol}`}
              outputValue={sellOutputValue}
              difference={channel === 'onchain' ? difference : null}
              metrics={metrics}
              subblockTitle="Текущая сделка"
              subblockRows={sellRows}
              subblockExtra={sellExtra}
              previewError={previewErrorMessage}
              previewFetching={preview.isFetching}
              onRetryPreview={() => void preview.refetch()}
            />
          )}

          {isBuy ? (
            <div data-testid="trade-fields" className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <BorderlessAmountField
                  icon={
                    <TokenIcon
                      logoUrl={sourceLogoUrl}
                      symbol={sourceSymbol}
                      className="h-10 w-10 text-sm"
                    />
                  }
                  value={buyUsd}
                  onValueChange={changeBuyUsd}
                  disabled={executing || pendingSubmit || manualPending || stepUpOpen}
                  ariaLabel={`Сумма покупки, ${sourceSymbol}`}
                  testId="trade-usd-input"
                />
              </div>
              <div className="min-w-0">
                <BorderlessAmountField
                  icon={
                    <TokenIcon
                      logoUrl={token.logoUrl}
                      symbol={assetSymbol}
                      className="h-10 w-10 text-sm"
                    />
                  }
                  value={buyTokens}
                  onValueChange={changeBuyTokens}
                  disabled={executing || pendingSubmit || manualPending || stepUpOpen}
                  ariaLabel={`Количество ${assetSymbol}`}
                  testId="trade-token-input"
                  highlight={delayed}
                />
                {delayed ? (
                  <div className="mt-2 sm:pl-[50px]">
                    <TradeShiftControls
                      shiftPct={delayedShiftPct}
                      onChange={changeDelayedShift}
                      disabled={
                        executing || pendingSubmit || stepUpOpen || createPendingMutation.isPending
                      }
                    />
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div data-testid="trade-fields" className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <BorderlessAmountField
                  icon={
                    <TokenIcon
                      logoUrl={token.logoUrl}
                      symbol={assetSymbol}
                      className="h-10 w-10 text-sm"
                    />
                  }
                  value={sellTokens}
                  onValueChange={changeSellTokens}
                  disabled={executing || pendingSubmit || isMultiClose}
                  ariaLabel={`Количество ${assetSymbol}`}
                  testId="trade-token-input"
                />
                {!isMultiClose ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 sm:pl-[50px]">
                    {[10, 25, 50, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50"
                        onClick={() => setSellPercent(pct)}
                        disabled={executing || pendingSubmit || !remainingForSell}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                ) : null}
                {sellExceedsRemaining && trade ? (
                  <p className="mt-1.5 text-xs text-red-700 sm:pl-[50px]">
                    Нельзя продать больше остатка:{' '}
                    {formatTokenAmountForPrice(
                      remainingForSell?.toString() ?? '0',
                      effectiveMarketPrice,
                    )}{' '}
                    {assetSymbol}.
                  </p>
                ) : null}
              </div>
              <div className="min-w-0">
                <BorderlessAmountField
                  icon={
                    <TokenIcon
                      logoUrl={sourceLogoUrl}
                      symbol={sourceSymbol}
                      className="h-10 w-10 text-sm"
                    />
                  }
                  value={sellUsd}
                  onValueChange={changeSellUsd}
                  disabled={executing || pendingSubmit || isMultiClose}
                  ariaLabel={`Сумма получения, ${sourceSymbol}`}
                  testId="trade-usd-input"
                />
              </div>
            </div>
          )}

          <div
            className={
              channel === 'manual' ? 'rounded-xl border border-zinc-200 bg-white p-3' : 'hidden'
            }
          >
            <ManualOrderForm
              key={`${mode}-${token.id}-${tradeGroupIds.join('-') || 'new'}`}
              token={token}
              side={mode}
              trade={trade}
              marketPriceUsd={effectiveMarketPrice}
              onSaved={() => onCompletedRef.current?.()}
              onClose={onClose}
              onPendingChange={setManualPending}
              tokenAmount={isBuy ? buyTokens : sellTokens}
              quoteAmount={isBuy ? buyUsd : sellUsd}
              quoteAssetId={manualQuoteAsset?.id ?? ''}
              stopLossPct={stopLoss.value}
              takeProfitPct={takeProfit.value}
              protectionError={isBuy ? protectionError : null}
            />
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
