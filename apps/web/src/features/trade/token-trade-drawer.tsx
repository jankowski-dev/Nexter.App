import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { OmIcon } from '@/components/ui/om-icons';
import { StatusNotice } from '@/components/ui/status-notice';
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
import { useSignalDesign } from '@/lib/design';
import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import { SignalIcon } from '../workspace/signal-icons';
import { SignalTokenAvatar, tokenColor } from '../trading/signal-trading-ui';
import { SignalOrderModalShell } from './signal-order-modal';
import './signal-order-modal.css';
import { useConfirm } from '@/lib/confirm';
import {
  formatPct,
  formatPrice,
  formatSignedUsdTight,
  formatTokenAmount,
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
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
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

/** Compact display for amount inputs: whole cheap tokens, up to 4 decimals otherwise. */
function compactAmountInput(value: string, digits: number): string {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return value;
  const fixed = new Decimal(trimmed).toDecimalPlaces(digits, Decimal.ROUND_DOWN).toFixed(digits);
  if (!fixed.includes('.')) return fixed;
  return fixed.replace(/\.?0+$/, '') || '0';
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
  const signalDesign = useSignalDesign();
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
  const [manualError, setManualError] = useState<string | null>(null);
  const [focusedAmount, setFocusedAmount] = useState<string | null>(null);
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
  const stopLoss =
    mode === 'buy' && automationEnabled
      ? parseProtectionPct(stopLossPct, 1, 90, 'Стоп-лосс')
      : { value: null, error: null };
  const takeProfit =
    mode === 'buy' && automationEnabled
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
  const assetDetailQuery = useQuery({
    queryKey: ['portfolio-asset', token.id],
    queryFn: () => fetchPortfolioAsset(token.id),
    refetchInterval: 15_000,
  });
  const assetDetail = assetDetailQuery.data ?? null;
  const fallbackMarketPrice =
    assetDetail?.quote?.priceUsd ??
    assetDetail?.position?.priceUsd ??
    assetDetail?.prices[0]?.priceUsd ??
    null;
  const effectiveMarketPrice = marketPriceUsd ?? fallbackMarketPrice;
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

  const buyBalance =
    channel === 'onchain' && quoteDisplay ? (balanceBySymbol.get(quoteDisplay) ?? null) : null;
  const buyBalancePositive = buyBalance && isPositiveDecimal(buyBalance) ? buyBalance : null;
  const buyPercent =
    buyBalancePositive && isPositiveDecimal(buyUsd)
      ? Math.min(
          100,
          Math.max(0, Number(new Decimal(buyUsd).mul(100).div(buyBalancePositive).toFixed(2))),
        )
      : 0;
  const sellPercent =
    remainingForSell && remainingForSell.gt(0) && isPositiveDecimal(sellTokens)
      ? Math.min(
          100,
          Math.max(0, Number(new Decimal(sellTokens).mul(100).div(remainingForSell).toFixed(1))),
        )
      : 0;

  function setBuyPercent(pct: number): void {
    if (!buyBalancePositive || channel !== 'onchain') return;
    const value = normalizeDecimalInput(
      new Decimal(buyBalancePositive).mul(pct).div(100).toFixed(8),
      8,
    );
    changeBuyUsd(value || '0');
  }

  function toggleChannel(): void {
    if (modeToggleDisabled) return;
    const next = channel === 'onchain' ? 'manual' : 'onchain';
    setChannel(next);
    setManualError(null);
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
    mode === 'buy' &&
    delayed &&
    delayedReferencePrice &&
    isPositiveDecimal(buyUsd) &&
    !protectionError,
  );
  const createPendingMutation = useMutation({
    mutationFn: () => {
      if (mode !== 'buy' || !delayed) {
        throw new Error('Отложенная покупка доступна только при покупке.');
      }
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

  const singlePosition =
    mode === 'sell' && !isMultiClose && trade
      ? (() => {
          const remaining = remainingForSell ?? new Decimal(trade.group.remainingAmount);
          const invested = new Decimal(trade.group.remainingCostBasisUsd);
          const currentValue =
            effectiveMarketPrice && isPositiveDecimal(effectiveMarketPrice)
              ? remaining.mul(effectiveMarketPrice)
              : null;
          const unrealized = trade.group.unrealizedPnlUsd
            ? new Decimal(trade.group.unrealizedPnlUsd)
            : currentValue
              ? currentValue.minus(invested)
              : null;
          const pnlPct =
            unrealized && invested.gt(0) ? unrealized.div(invested).mul(100).toFixed(2) : null;
          const average =
            remaining.gt(0) && invested.gt(0) ? invested.div(remaining).toFixed(12) : null;
          return { remaining, invested, currentValue, unrealized, pnlPct, average };
        })()
      : null;

  const recoveryActions =
    (phase === 'signing' || phase === 'waiting_network') && order ? (
      <span className="om-notice-links">
        {phase === 'signing' || (phase === 'waiting_network' && stalledKind === 'swap') ? (
          <button
            type="button"
            className="om-notice-btn"
            onClick={() => void recoverOnChain(true)}
            disabled={recovering}
          >
            {recovering ? '…' : 'Проверить'}
          </button>
        ) : null}
        {explorerUrl ? (
          <a href={explorerUrl} target="_blank" rel="noreferrer" title="История кошелька">
            Кошелёк
          </a>
        ) : null}
      </span>
    ) : null;

  const phaseNoticeText: Partial<Record<Phase, string>> = {
    quoting: 'Получаем котировку…',
    building: 'Готовим транзакцию…',
    approval: 'Подтвердите разрешение в кошельке…',
    signing: 'Подтвердите подпись в кошельке…',
    waiting_network:
      stalledKind === 'approval'
        ? 'Ожидаем подтверждение разрешения…'
        : 'Ожидаем подтверждение в сети…',
    submitting: 'Отправляем транзакцию…',
    confirming: 'Подтверждаем сделку в сети…',
    accounting: 'Обновляем учёт сделки…',
  };

  let footerNotice: ReactNode = null;
  if (error) {
    footerNotice = <StatusNotice tone="error">{error}</StatusNotice>;
  } else if (channel === 'manual' && manualError) {
    footerNotice = <StatusNotice tone="error">{manualError}</StatusNotice>;
  } else if (channel === 'manual' && isBuy && protectionError) {
    footerNotice = <StatusNotice tone="error">{protectionError}</StatusNotice>;
  } else if (phase === 'not_found') {
    footerNotice = (
      <StatusNotice tone="warning">
        Транзакция не найдена. Средства не списаны — можно повторить.
      </StatusNotice>
    );
  } else if (phase === 'action_required') {
    footerNotice = (
      <StatusNotice tone="warning">Сделка исполнена, учёт проверяется автоматически.</StatusNotice>
    );
  } else if (phase === 'success') {
    footerNotice = <StatusNotice tone="success">Сделка исполнена и учтена</StatusNotice>;
  } else if (phaseNoticeText[phase]) {
    footerNotice = (
      <StatusNotice tone="loading" action={recoveryActions}>
        {phaseNoticeText[phase]}
      </StatusNotice>
    );
  } else if (previewErrorMessage && channel === 'onchain' && !delayed) {
    footerNotice = (
      <StatusNotice
        tone="warning"
        action={
          <button
            type="button"
            className="om-notice-btn"
            onClick={() => void preview.refetch()}
            disabled={preview.isFetching}
          >
            {preview.isFetching ? '…' : 'Обновить'}
          </button>
        }
      >
        {previewErrorMessage}
      </StatusNotice>
    );
  } else if (channel === 'onchain' && phase === 'idle' && onchainUnavailable) {
    footerNotice = (
      <StatusNotice tone="warning">
        {onchainReason ?? 'Ончейн-свопы сейчас недоступны'}
      </StatusNotice>
    );
  } else if (
    channel === 'onchain' &&
    phase === 'idle' &&
    !delayed &&
    !wallet.connected &&
    !onchainUnavailable
  ) {
    footerNotice = (
      <StatusNotice tone="info">Подключите кошелёк, чтобы отправить ордер</StatusNotice>
    );
  }

  const tokenDisplayDigits =
    effectiveMarketPrice && isPositiveDecimal(effectiveMarketPrice)
      ? new Decimal(effectiveMarketPrice).lte('0.1')
        ? 0
        : 4
      : 4;
  const buyTokensDisplay =
    focusedAmount === 'buy-token' ? buyTokens : compactAmountInput(buyTokens, tokenDisplayDigits);
  const sellTokensDisplay =
    focusedAmount === 'sell-token'
      ? sellTokens
      : compactAmountInput(sellTokens, tokenDisplayDigits);
  const sellUsdDisplay = focusedAmount === 'sell-usd' ? sellUsd : compactAmountInput(sellUsd, 2);
  const buyBalanceText = buyBalance ? formatTokenAmount(buyBalance, 4) : '—';
  const quoteCurrencySelect = (
    <TradeCurrencySelect
      options={channel === 'manual' ? manualSourceOptions : onchainSourceOptions}
      value={channel === 'manual' ? (manualQuoteAsset?.symbol ?? '') : quoteDisplay}
      onChange={(symbol) => {
        if (channel === 'manual') {
          const found = manualCashAssets.find((asset) => asset.symbol === symbol);
          if (found) setManualQuoteAssetId(found.id);
        } else {
          setQuoteSymbol(symbol);
        }
        setError(null);
      }}
      disabled={channel === 'manual' ? manualPending : executing || pendingSubmit || manualPending}
      ariaLabel={isBuy ? 'Счёт USD' : 'Валюта получения'}
      showBalance={false}
    />
  );

  const staticTokenPill = (
    <span className="om-static-pill">
      <TokenIcon
        logoUrl={token.logoUrl}
        symbol={assetSymbol}
        className="om-token om-token-sm text-[8px]"
      />
      <span>{assetSymbol}</span>
    </span>
  );

  const buySlider = buyBalancePositive ? (
    <div className="om-range-wrap">
      <div className="om-range-head">
        <span>Сумма от баланса</span>
        <b>{buyPercent.toFixed(1)}%</b>
      </div>
      <input
        type="range"
        className="om-range"
        style={{ '--om-fill': `${buyPercent}%` } as CSSProperties}
        min={0}
        max={100}
        step={1}
        value={buyPercent}
        aria-label="Процент от баланса"
        onChange={(event) => setBuyPercent(Number(event.target.value))}
        disabled={executing || pendingSubmit || manualPending || stepUpOpen}
      />
      <div className="om-range-marks">
        {[25, 50, 75, 100].map((pct) => (
          <button
            key={pct}
            type="button"
            onClick={() => setBuyPercent(pct)}
            disabled={executing || pendingSubmit || manualPending || stepUpOpen}
          >
            {pct}%
          </button>
        ))}
      </div>
    </div>
  ) : null;

  const sellSlider = !isMultiClose ? (
    <div className="om-range-wrap">
      <div className="om-range-head">
        <span>Доля позиции</span>
        <b>{Math.round(sellPercent)}%</b>
      </div>
      <input
        type="range"
        className="om-range"
        style={{ '--om-fill': `${sellPercent}%` } as CSSProperties}
        min={0}
        max={100}
        step={1}
        value={sellPercent}
        aria-label="Доля позиции, %"
        onChange={(event) => setSellPercent(Number(event.target.value))}
        disabled={executing || pendingSubmit || !remainingForSell}
      />
      <div className="om-range-marks">
        {[25, 50, 75, 100].map((pct) => (
          <button
            key={pct}
            type="button"
            onClick={() => setSellPercent(pct)}
            disabled={executing || pendingSubmit || !remainingForSell}
          >
            {pct}%
          </button>
        ))}
      </div>
    </div>
  ) : null;

  if (signalDesign) {
    const isSignalBuy = mode === 'buy';
    const signalDelayedActive = isSignalBuy && delayed;
    const signalNetworkName = chainCode === 'ethereum' ? 'Ethereum' : 'BSC';
    const signalUpdatedLabel = (() => {
      const stamp =
        assetDetail?.quote?.priceUpdatedAt ??
        assetDetail?.quote?.priceFetchedAt ??
        assetDetail?.position?.priceUpdatedAt;
      const date = stamp ? new Date(stamp) : new Date();
      if (Number.isNaN(date.getTime()))
        return new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    })();
    const priceWithUnit = (value: string | null | undefined): string =>
      value && isPositiveDecimal(value) ? `${formatPrice(value)} $` : '—';
    const usdWithUnit = (value: Decimal | string | null | undefined): string => {
      if (value === null || value === undefined) return '—';
      const text = typeof value === 'string' ? value : value.toFixed(2);
      return isPositiveDecimal(text) ? formatUsd(text) : '—';
    };
    const tokenQtyWithUnit = (
      value: Decimal | string | null | undefined,
      referencePrice: string | null = effectiveMarketPrice,
    ): string => {
      if (value === null || value === undefined) return '—';
      const text = typeof value === 'string' ? value : value.toString();
      if (!isPositiveDecimal(text)) return '—';
      return `${formatTokenAmountForPrice(text, referencePrice)} ${assetSymbol}`;
    };
    const decimalPct = (value: number): string => `${value.toFixed(2).replace('.', ',')}%`;
    const shortPct = (value: number): string => `${value.toFixed(1).replace('.', ',')}%`;
    const priceTarget = (
      base: string | null | undefined,
      pct: number,
      direction: 1 | -1,
    ): string | null => {
      if (!base || !isPositiveDecimal(base) || !Number.isFinite(pct) || pct <= 0) return null;
      const target = new Decimal(base).mul(1 + (direction * pct) / 100);
      return target.gt(0) ? `${formatPrice(target.toFixed(12))} $` : null;
    };
    const amountEquals = (value: string, target: number): boolean => {
      const parsed = Number(value.trim().replace(',', '.'));
      return Number.isFinite(parsed) && parsed === target;
    };

    const signalSources: Array<{ symbol: string; name: string; balance: string | null }> =
      channel === 'manual'
        ? manualCashAssets.map((asset) => ({
            symbol: asset.symbol,
            name: asset.name,
            balance: null,
          }))
        : (quoteOptions.length > 0
            ? quoteOptions
            : [{ symbol: quoteSymbol, name: quoteSymbol }]
          ).map((item) => ({
            symbol: item.symbol,
            name: item.name,
            balance: balanceBySymbol.get(item.symbol) ?? null,
          }));
    const selectedSourceSymbol =
      channel === 'manual'
        ? (manualQuoteAsset?.symbol ?? '')
        : (quoteAsset?.symbol ?? quoteDisplay);
    const buyFieldsLocked = executing || pendingSubmit || manualPending || stepUpOpen;
    const automationLocked = executing || pendingSubmit || manualPending || stepUpOpen;
    const delayedLocked =
      executing || pendingSubmit || stepUpOpen || createPendingMutation.isPending;
    const sellFieldsLocked = executing || pendingSubmit || isMultiClose;
    const clampedSignalShift = clampDelayedShift(delayedShiftPct);

    const activeSellGroups = (assetDetail?.tradeGroups ?? []).filter(
      (group) => group.status !== 'closed' && new Decimal(group.remainingAmount).gt(0),
    );
    const canSwitchToSell =
      mode === 'sell' ||
      trades.length > 0 ||
      tradeGroupIds.length > 0 ||
      activeSellGroups.length > 0;
    const sellSwitchTitle = isMultiClose
      ? 'Недоступно при закрытии нескольких ордеров'
      : !canSwitchToSell
        ? assetDetailQuery.isPending
          ? 'Загружаем позицию…'
          : 'Нет открытой позиции'
        : undefined;

    function switchSignalMode(next: Mode): void {
      if (next === mode || modeToggleDisabled) return;
      if (next === 'sell') {
        if (!canSwitchToSell) return;
        const ids =
          tradeGroupIds.length > 0 ? tradeGroupIds : activeSellGroups.map((group) => group.id);
        if (ids.length === 0) {
          setError('Нет открытой позиции для продажи.');
          return;
        }
        setDelayed(false);
        setAutomationEnabled(false);
        setTakeProfitPct('');
        setStopLossPct('');
        setError(null);
        if (
          trades.length === 0 ||
          ids.length !== tradeGroupIds.length ||
          ids.some((id, index) => id !== tradeGroupIds[index])
        ) {
          setTradeGroupIds(ids);
          void loadTrades(ids);
        } else {
          setMode('sell');
        }
      } else {
        setError(null);
        setMode('buy');
      }
    }

    function selectSignalSource(symbol: string): void {
      if (buyFieldsLocked || modeToggleDisabled) return;
      if (channel === 'manual') {
        const found = manualCashAssets.find((asset) => asset.symbol === symbol);
        if (found) setManualQuoteAssetId(found.id);
      } else {
        setQuoteSymbol(symbol);
      }
      setError(null);
    }

    function sourceMetaText(source: {
      symbol: string;
      name: string;
      balance: string | null;
    }): string {
      if (channel === 'manual') return source.name;
      if (source.balance === null) {
        return `${source.name} · ${wallet.connected ? 'нет данных баланса' : 'подключите кошелёк'}`;
      }
      return `${source.name} · доступно ${formatUsd(source.balance)}`;
    }

    const change24hRaw =
      assetDetail?.position?.change24hPct ?? assetDetail?.quote?.change24hPct ?? null;
    const change24h = change24hRaw !== null ? Number(change24hRaw) : null;
    const signalHeaderPrice = priceWithUnit(effectiveMarketPrice ?? buyPrice);

    /* ── Buy calculations ─────────────────────────────────────── */
    const signalPrevQty = new Decimal(assetDetail?.position?.amount ?? '0');
    const signalPrevCost = new Decimal(assetDetail?.position?.costBasisUsd ?? '0');
    const signalHasPosition = signalPrevQty.gt(0);
    const signalPositionLabel = signalHasPosition
      ? `позиция ${formatTokenAmountForPrice(signalPrevQty.toString(), effectiveMarketPrice)} ${assetSymbol}`
      : 'новая позиция';
    const signalBuyTokensRaw = displayBuyTokens || buyTokens;
    const signalBuyTokensValue =
      focusedAmount === 'buy-token'
        ? signalBuyTokensRaw
        : compactAmountInput(signalBuyTokensRaw, tokenDisplayDigits).replace('.', ',');
    const signalSellTokensValue =
      focusedAmount === 'sell-token'
        ? sellTokens
        : compactAmountInput(sellTokens, tokenDisplayDigits).replace('.', ',');
    const signalSellUsdValue =
      focusedAmount === 'sell-usd' ? sellUsd : compactAmountInput(sellUsd, 2).replace('.', ',');
    const signalBuyRate = buyPrice;
    const signalDifference = channel === 'onchain' && !delayed ? difference : null;
    const signalBuyAmountPositive = isPositiveDecimal(buyUsd);
    const signalBuyBalanceError =
      channel === 'onchain' &&
      buyBalancePositive &&
      signalBuyAmountPositive &&
      new Decimal(buyUsd).gt(buyBalancePositive)
        ? `Недостаточно ${sourceSymbol}: доступно ${formatUsd(buyBalancePositive)}`
        : null;
    const signalBuyError =
      buyUsd.trim() !== '' && !signalBuyAmountPositive
        ? 'Сумма должна быть больше 0'
        : signalBuyBalanceError;
    const signalBuyAmountDec = signalBuyAmountPositive ? new Decimal(buyUsd) : new Decimal(0);
    const signalBuyQtyDec = isPositiveDecimal(signalBuyTokensRaw)
      ? new Decimal(signalBuyTokensRaw)
      : new Decimal(0);
    const signalBuyNewQty = signalPrevQty.plus(signalBuyQtyDec);
    const signalBuyNewCost = signalPrevCost.plus(signalBuyAmountDec);
    const signalBuyNewAvg = signalBuyNewQty.gt(0) ? signalBuyNewCost.div(signalBuyNewQty) : null;
    const signalImpactText =
      channel === 'onchain' && !delayed && previewData?.priceImpactBps != null
        ? decimalPct(previewData.priceImpactBps / 100)
        : '—';
    const signalGasText =
      channel === 'onchain' &&
      !delayed &&
      previewData?.gasUsd &&
      isPositiveDecimal(previewData.gasUsd)
        ? `≈ ${formatUsd(previewData.gasUsd)}`
        : '—';
    const signalBuyMinText =
      channel === 'onchain' && !delayed && showPreview && minimumOut
        ? `${formatTokenAmountForPrice(minimumOut, effectiveMarketPrice)} ${assetSymbol}`
        : '—';
    const signalProtectionBase =
      delayed && delayedReferencePrice ? delayedReferencePrice : signalBuyRate;
    const signalTpTarget = takeProfit.value
      ? priceTarget(signalProtectionBase, takeProfit.value, 1)
      : null;
    const signalSlTarget = stopLoss.value
      ? priceTarget(signalProtectionBase, stopLoss.value, -1)
      : null;
    const signalDelayedQtyText = tokenQtyWithUnit(
      buyTokens,
      delayedReferencePrice ?? effectiveMarketPrice,
    );

    /* ── Sell calculations ────────────────────────────────────── */
    const signalSellRemaining =
      remainingForSell ?? (trade ? new Decimal(trade.group.remainingAmount) : null);
    const signalSellRemainingPositive = Boolean(signalSellRemaining && signalSellRemaining.gt(0));
    const signalSellInvested = closeCostBasisUsd;
    const signalSellAvg =
      signalSellRemainingPositive && signalSellRemaining
        ? signalSellInvested.div(signalSellRemaining)
        : null;
    const signalSellCurrentValue =
      signalSellRemainingPositive &&
      signalSellRemaining &&
      effectiveMarketPrice &&
      isPositiveDecimal(effectiveMarketPrice)
        ? signalSellRemaining.mul(effectiveMarketPrice)
        : null;
    const signalSellUnrealized = signalSellCurrentValue
      ? signalSellCurrentValue.minus(signalSellInvested)
      : trade?.group.unrealizedPnlUsd
        ? new Decimal(trade.group.unrealizedPnlUsd)
        : null;
    const signalSellUnrealizedPct =
      signalSellUnrealized && signalSellInvested.gt(0)
        ? signalSellUnrealized.div(signalSellInvested).mul(100)
        : null;
    const signalSellTp =
      trade?.group.takeProfitPct != null && Number(trade.group.takeProfitPct) > 0
        ? Number(trade.group.takeProfitPct)
        : null;
    const signalSellSl =
      trade?.group.stopLossPct != null && Number(trade.group.stopLossPct) > 0
        ? Number(trade.group.stopLossPct)
        : null;
    const signalSellTpTarget =
      signalSellTp !== null ? priceTarget(effectiveMarketPrice, signalSellTp, 1) : null;
    const signalSellSlTarget =
      signalSellSl !== null ? priceTarget(effectiveMarketPrice, signalSellSl, -1) : null;
    const signalSellProtectionText =
      signalSellTp !== null || signalSellSl !== null
        ? `${signalSellTp !== null ? `TP +${shortPct(signalSellTp)}` : 'TP —'} / ${
            signalSellSl !== null ? `SL −${shortPct(signalSellSl)}` : 'SL —'
          }`
        : 'не заданы';

    const signalRawLots = trades.flatMap((detail) => detail.lots ?? []);
    let signalLotsLeft = enteredAmount
      ? signalSellRemaining && enteredAmount.gt(signalSellRemaining)
        ? signalSellRemaining
        : enteredAmount
      : new Decimal(0);
    const signalCurrentPriceDec =
      effectiveMarketPrice && isPositiveDecimal(effectiveMarketPrice)
        ? new Decimal(effectiveMarketPrice)
        : null;
    const signalLotRows = signalRawLots
      .filter((lot) => new Decimal(lot.remainingAmount).gt(0))
      .sort((left, right) => left.acquiredAt.localeCompare(right.acquiredAt))
      .map((lot) => {
        const qty = new Decimal(lot.remainingAmount);
        const cost = new Decimal(lot.remainingCostBasisUsd);
        const entry = qty.gt(0) ? cost.div(qty) : null;
        const value = signalCurrentPriceDec ? qty.mul(signalCurrentPriceDec) : null;
        const pl = value ? value.minus(cost) : null;
        const plPct = pl && cost.gt(0) ? pl.div(cost).mul(100) : null;
        let take = new Decimal(0);
        if (signalLotsLeft.gt(0)) {
          take = signalLotsLeft.gt(qty) ? qty : signalLotsLeft;
          signalLotsLeft = signalLotsLeft.minus(take);
        }
        const acquiredDate = new Date(lot.acquiredAt);
        const dateLabel = Number.isNaN(acquiredDate.getTime())
          ? '—'
          : `${acquiredDate.getDate()} ${
              ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'][
                acquiredDate.getMonth()
              ] ?? ''
            }`;
        return { id: lot.id, dateLabel, qty, cost, entry, pl, plPct, take, active: take.gt(0) };
      });
    const signalConsumedLots = signalLotRows.filter((lot) => lot.take.gt(0));
    const signalConsumedCost =
      signalLotRows.length > 0
        ? signalConsumedLots.reduce(
            (sum, lot) => (lot.entry ? sum.plus(lot.entry.mul(lot.take)) : sum),
            new Decimal(0),
          )
        : (sellCostBasis ?? new Decimal(0));
    const signalSellPnl = sellProceedsUsd ? sellProceedsUsd.minus(signalConsumedCost) : null;
    const signalSellPnlPct =
      signalSellPnl && signalConsumedCost.gt(0)
        ? signalSellPnl.div(signalConsumedCost).mul(100)
        : null;
    const signalSellProceedsText = sellProceedsUsd ? formatUsd(sellProceedsUsd.toFixed(2)) : '—';
    const signalSellOutputText =
      displaySellUsd && isPositiveDecimal(displaySellUsd)
        ? `${formatTokenAmountForPrice(displaySellUsd, outputPrice)} ${sourceSymbol}`
        : '—';
    let signalRemainingAfter =
      signalSellRemaining && enteredAmount ? signalSellRemaining.minus(enteredAmount) : null;
    if (signalRemainingAfter && signalRemainingAfter.lt(0)) signalRemainingAfter = new Decimal(0);
    let signalRemainingCostAfter = signalSellInvested.minus(signalConsumedCost);
    if (signalRemainingCostAfter.lt(0)) signalRemainingCostAfter = new Decimal(0);
    const signalRemainingAvg =
      signalRemainingAfter && signalRemainingAfter.gt(0)
        ? signalRemainingCostAfter.div(signalRemainingAfter)
        : null;
    const signalRemainingPnl =
      signalRemainingAfter && signalRemainingAfter.gt(0) && signalCurrentPriceDec
        ? signalRemainingAfter.mul(signalCurrentPriceDec).minus(signalRemainingCostAfter)
        : null;
    const signalSellFull =
      signalSellRemainingPositive &&
      Boolean(enteredAmount && signalSellRemaining && enteredAmount.gte(signalSellRemaining));
    const signalSellPctActive = (pct: number): boolean => {
      if (!signalSellRemainingPositive || !signalSellRemaining || !enteredAmount) return false;
      const target = signalSellRemaining.mul(pct).div(100);
      return Math.abs(Number(enteredAmount.minus(target).toFixed(4))) < 0.01;
    };

    /* ── TOTP notice ──────────────────────────────────────────── */
    const signalTotpThreshold =
      config.data?.stepUpThresholdUsd != null &&
      Number.isFinite(Number(config.data.stepUpThresholdUsd))
        ? Number(config.data.stepUpThresholdUsd)
        : null;
    const signalNotionalUsd = isSignalBuy
      ? signalBuyAmountPositive
        ? Number(buyUsd)
        : 0
      : enteredAmount && effectiveMarketPrice
        ? Number(enteredAmount.mul(effectiveMarketPrice).toFixed(2))
        : 0;
    const signalNeedsTotp =
      channel === 'onchain' &&
      signalTotpThreshold !== null &&
      signalTotpThreshold > 0 &&
      signalNotionalUsd > signalTotpThreshold;
    const signalTotpNotice =
      signalNeedsTotp && signalTotpThreshold !== null
        ? `Потребуется подтверждение TOTP — сумма ${formatUsd(signalNotionalUsd.toFixed(2))} выше порога ${formatUsd(signalTotpThreshold.toFixed(2))}. Код запросим перед исполнением.`
        : null;

    /* ── Footer status ────────────────────────────────────────── */
    let signalFooterStatus: ReactNode = null;
    if (error) {
      signalFooterStatus = (
        <div className="m-foot-status is-error" role="alert">
          <SignalIcon name="warning" size={13} />
          <span>{error}</span>
        </div>
      );
    } else if (channel === 'manual' && manualError) {
      signalFooterStatus = (
        <div className="m-foot-status is-error" role="alert">
          <SignalIcon name="warning" size={13} />
          <span>{manualError}</span>
        </div>
      );
    } else if (channel === 'manual' && isSignalBuy && protectionError) {
      signalFooterStatus = (
        <div className="m-foot-status is-error" role="alert">
          <SignalIcon name="warning" size={13} />
          <span>{protectionError}</span>
        </div>
      );
    } else if (phase === 'not_found') {
      signalFooterStatus = (
        <div className="m-foot-status is-warning" role="status">
          <SignalIcon name="info" size={13} />
          <span>Транзакция не найдена. Средства не списаны — можно повторить.</span>
        </div>
      );
    } else if (phase === 'action_required') {
      signalFooterStatus = (
        <div className="m-foot-status is-warning" role="status">
          <SignalIcon name="info" size={13} />
          <span>Сделка исполнена, учёт проверяется автоматически.</span>
        </div>
      );
    } else if (phase === 'success') {
      signalFooterStatus = (
        <div className="m-foot-status is-success" role="status">
          <SignalIcon name="check" size={13} />
          <span>Сделка исполнена и учтена</span>
        </div>
      );
    } else if (phaseNoticeText[phase]) {
      signalFooterStatus = (
        <div className="m-foot-status is-info" role="status">
          <span className="m-foot-spinner" aria-hidden="true" />
          <span>
            {phaseNoticeText[phase]}
            {phase === 'signing' || phase === 'waiting_network' ? (
              <>
                {phase === 'signing' || (phase === 'waiting_network' && stalledKind === 'swap') ? (
                  <button
                    type="button"
                    onClick={() => void recoverOnChain(true)}
                    disabled={recovering}
                  >
                    {recovering ? '…' : 'Проверить'}
                  </button>
                ) : null}
                {explorerUrl ? (
                  <a href={explorerUrl} target="_blank" rel="noreferrer">
                    Кошелёк
                  </a>
                ) : null}
              </>
            ) : null}
          </span>
        </div>
      );
    } else if (previewErrorMessage && channel === 'onchain' && !delayed) {
      signalFooterStatus = (
        <div className="m-foot-status is-warning" role="status">
          <SignalIcon name="info" size={13} />
          <span>
            {previewErrorMessage}
            <button
              type="button"
              onClick={() => void preview.refetch()}
              disabled={preview.isFetching}
            >
              {preview.isFetching ? '…' : 'Обновить'}
            </button>
          </span>
        </div>
      );
    } else if (channel === 'onchain' && phase === 'idle' && onchainUnavailable) {
      signalFooterStatus = (
        <div className="m-foot-status is-warning" role="status">
          <SignalIcon name="warning" size={13} />
          <span>{onchainReason ?? 'Ончейн-свопы сейчас недоступны'}</span>
        </div>
      );
    } else if (
      channel === 'onchain' &&
      phase === 'idle' &&
      !delayed &&
      !wallet.connected &&
      !onchainUnavailable
    ) {
      signalFooterStatus = (
        <div className="m-foot-status is-info" role="status">
          <SignalIcon name="info" size={13} />
          <span>Подключите кошелёк, чтобы отправить ордер</span>
        </div>
      );
    } else if (channel === 'manual') {
      signalFooterStatus = (
        <div className="m-foot-status is-info" role="status">
          <SignalIcon name="info" size={13} />
          <span>Ручной учёт: сделка сохранится в журнале операций</span>
        </div>
      );
    } else if (signalDelayedActive) {
      signalFooterStatus = (
        <div className="m-foot-status is-info" role="status">
          <SignalIcon name="info" size={13} />
          <span>Средства спишутся только при исполнении триггера</span>
        </div>
      );
    } else {
      signalFooterStatus = (
        <div className="m-foot-status is-info" role="status">
          <SignalIcon name="info" size={13} />
          <span>Ончейн-сделка · {signalNetworkName} · исполнение через кошелёк</span>
        </div>
      );
    }

    const signalFooterTotalLabel = isSignalBuy
      ? signalDelayedActive
        ? 'К оплате при исполнении'
        : 'К оплате'
      : 'К получению';
    const signalFooterTotalValue = isSignalBuy
      ? signalBuyAmountPositive
        ? formatUsd(signalBuyAmountDec.toFixed(2))
        : '0,00 $'
      : signalSellProceedsText;

    const signalSuccessRows: Array<{ label: string; value: string }> = isSignalBuy
      ? [
          {
            label: 'Куплено',
            value: tokenQtyWithUnit(
              order?.executedAmountOut ?? order?.amountOut ?? displayBuyTokens,
            ),
          },
          {
            label: 'Оплачено',
            value: usdWithUnit(order?.amountInUsd ?? order?.amountIn ?? buyUsd),
          },
        ]
      : [
          {
            label: 'Продано',
            value: tokenQtyWithUnit(order?.executedAmountIn ?? order?.amountIn ?? sellTokens),
          },
          {
            label: 'Получено',
            value: sellProceedsUsd ? formatUsd(sellProceedsUsd.toFixed(2)) : signalSellProceedsText,
          },
        ];

    return (
      <>
        <SignalOrderModalShell
          ariaLabel={`${isSignalBuy ? 'Купить' : 'Продать'} ${assetSymbol}`}
          className={isSignalBuy ? 'size-xl order-buy' : 'size-xl order-sell'}
          onRequestClose={onClose}
          closeDisabled={closeBlocked}
        >
          <div className="modal-head">
            <div className="m-head-main" data-testid="trade-header">
              <span className="m-head-avatar">
                <SignalTokenAvatar symbol={assetSymbol} color={tokenColor(assetSymbol)} size={42} />
                {chainCode ? (
                  <span
                    className="m-head-net"
                    data-testid="trade-header-network-badge"
                    title={chain?.name ?? signalNetworkName}
                  >
                    {chainCode === 'bsc' ? <BnbIcon /> : <EthIcon />}
                  </span>
                ) : null}
              </span>
              <div className="m-head-text">
                <div className="modal-eyebrow">
                  Ордер · {signalNetworkName} · обновлено {signalUpdatedLabel}
                </div>
                <h2 className="modal-title">
                  <span className="sr-only">{headerAction} · </span>
                  {assetSymbol} · {token.name}
                </h2>
                <div className="modal-sub">
                  <span className="m-quote-price">{signalHeaderPrice}</span>
                  {change24h !== null && Number.isFinite(change24h) ? (
                    <>
                      {' '}
                      <span className={`m-quote-change ${change24h >= 0 ? 'pos' : 'neg'}`}>
                        {change24h > 0 ? '+' : ''}
                        {decimalPct(change24h)} за 24ч
                      </span>
                    </>
                  ) : null}{' '}
                  <span className="m-sep">·</span>{' '}
                  <span className="muted">
                    {channel === 'manual'
                      ? 'Ручной учёт'
                      : signalDelayedActive
                        ? 'Отложенный ордер'
                        : 'Котировка KyberSwap'}
                  </span>
                </div>
              </div>
            </div>
            <div className="m-head-extra">
              <div className="m-seg order-mode" role="tablist" aria-label="Режим ордера">
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignalBuy}
                  className={isSignalBuy ? 'active' : ''}
                  disabled={!isSignalBuy && (modeToggleDisabled || !canSwitchToSell)}
                  title={!isSignalBuy ? sellSwitchTitle : undefined}
                  onClick={() => switchSignalMode('buy')}
                >
                  Купить
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignalBuy}
                  className={!isSignalBuy ? 'active' : ''}
                  disabled={isSignalBuy && (modeToggleDisabled || !canSwitchToSell)}
                  title={isSignalBuy ? sellSwitchTitle : undefined}
                  onClick={() => switchSignalMode('sell')}
                >
                  Продать
                </button>
              </div>
              <button
                type="button"
                className="icon-btn modal-x"
                aria-label="Закрыть"
                title="Закрыть"
                onClick={onClose}
                disabled={closeBlocked}
              >
                <SignalIcon name="close" size={18} />
              </button>
            </div>
          </div>

          <div className={`modal-body ${phase === 'success' ? 'plain' : 'pad'}`}>
            {phase === 'success' ? (
              <div className="m-success">
                <div className="m-success-mark">
                  <SignalIcon name="check" size={26} />
                </div>
                <div className="modal-eyebrow">Сделка исполнена</div>
                <h3 className="m-success-title">
                  {isSignalBuy ? `${assetSymbol} куплен` : `${assetSymbol} продан`}
                </h3>
                <div className="m-success-sub">Сделка исполнена и учтена</div>
                <div className="m-receipt">
                  {signalSuccessRows.map((row) => (
                    <div className="m-kv" key={row.label}>
                      <span>{row.label}</span>
                      <b>{row.value}</b>
                    </div>
                  ))}
                </div>
                <div className="m-soft-note mint">
                  <SignalIcon name="info" size={14} />
                  <span>Данные обновлены в портфеле и журнале операций.</span>
                </div>
              </div>
            ) : (
              <div className="m-body-grid">
                <div className="m-form-col">
                  {signalTotpNotice ? (
                    <div className="m-soft-note blue m-totp-inline" data-totp-notice>
                      <SignalIcon name="lock" size={14} />
                      <span>{signalTotpNotice}</span>
                    </div>
                  ) : null}

                  {isSignalBuy ? (
                    <>
                      <section className="m-section">
                        <div className="m-section-head">
                          <div className="m-section-title">Источник оплаты</div>
                          <div className="m-seg sm" role="group" aria-label="Режим учёта">
                            <button
                              type="button"
                              className={channel === 'onchain' ? 'active' : ''}
                              aria-pressed={channel === 'onchain'}
                              disabled={modeToggleDisabled && channel !== 'onchain'}
                              onClick={() => {
                                if (channel !== 'onchain' && !modeToggleDisabled) toggleChannel();
                              }}
                            >
                              Ончейн
                            </button>
                            <button
                              type="button"
                              className={channel === 'manual' ? 'active' : ''}
                              aria-pressed={channel === 'manual'}
                              disabled={modeToggleDisabled && channel !== 'manual'}
                              onClick={() => {
                                if (channel !== 'manual' && !modeToggleDisabled) toggleChannel();
                              }}
                            >
                              Ручной учёт
                            </button>
                          </div>
                        </div>
                        <div className="m-source-grid" data-testid="trade-source-select">
                          {signalSources.map((source) => {
                            const active = source.symbol === selectedSourceSymbol;
                            return (
                              <button
                                key={source.symbol}
                                type="button"
                                className={`m-pick-card ${active ? 'active' : ''}`}
                                aria-pressed={active}
                                aria-label={`Источник оплаты: ${source.symbol}`}
                                disabled={buyFieldsLocked}
                                onClick={() => selectSignalSource(source.symbol)}
                              >
                                <span
                                  className="m-pick-mark"
                                  style={
                                    {
                                      '--c':
                                        source.symbol === 'USDT'
                                          ? 'var(--success)'
                                          : 'var(--cobalt)',
                                    } as CSSProperties
                                  }
                                >
                                  {source.symbol.slice(0, 2)}
                                </span>
                                <span className="m-pick-main">
                                  <b>{source.symbol}</b>
                                  <small>{sourceMetaText(source)}</small>
                                </span>
                                <span className="m-radio">
                                  {active ? <SignalIcon name="check" size={11} /> : null}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                      <section className="m-section">
                        <div className="m-section-title">Сумма покупки</div>
                        <div className="m-amount-stack">
                          <div className={`m-amount-card ${signalBuyError ? 'has-error' : ''}`}>
                            <div className="m-amount-label">
                              Инвестирую, USD <span className="muted">· {signalPositionLabel}</span>
                            </div>
                            <div className="m-amount-line">
                              <span className="m-currency">$</span>
                              <input
                                data-testid="trade-usd-input"
                                aria-label="Инвестирую, USD"
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="0"
                                value={buyUsd}
                                disabled={buyFieldsLocked}
                                onChange={(event) => changeBuyUsd(event.target.value)}
                                onFocus={() => setFocusedAmount('buy-usd')}
                                onBlur={() => setFocusedAmount(null)}
                              />
                              <span className="m-amount-tag">USD</span>
                            </div>
                            <div className="m-chips-row">
                              {[50, 100, 250, 500].map((value) => (
                                <button
                                  key={value}
                                  type="button"
                                  className={`m-chip ${amountEquals(buyUsd, value) ? 'active' : ''}`}
                                  data-amount={value}
                                  disabled={buyFieldsLocked}
                                  onClick={() => changeBuyUsd(String(value))}
                                >
                                  ${value}
                                </button>
                              ))}
                              <button
                                type="button"
                                className="m-chip ghost"
                                disabled={buyFieldsLocked}
                                onClick={() => changeBuyUsd('')}
                              >
                                Очистить
                              </button>
                            </div>
                            {signalBuyError ? (
                              <div className="m-error">{signalBuyError}</div>
                            ) : null}
                          </div>
                          <div className="m-swap-arrow">
                            <SignalIcon name="chevronDown" size={14} />
                          </div>
                          <div className={`m-amount-card ${delayed ? 'is-delayed' : ''}`}>
                            <div className="m-amount-label">
                              Получу, {assetSymbol}{' '}
                              <span className="muted">
                                · по курсу {priceWithUnit(signalBuyRate)}
                              </span>
                            </div>
                            <div className="m-amount-line">
                              <input
                                data-testid="trade-token-input"
                                aria-label={`Получу, ${assetSymbol}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="0"
                                value={signalBuyTokensValue}
                                disabled={buyFieldsLocked}
                                className={delayed ? 'text-sky-700' : undefined}
                                onFocus={() => setFocusedAmount('buy-token')}
                                onBlur={() => setFocusedAmount(null)}
                                onChange={(event) => changeBuyTokens(event.target.value)}
                              />
                              <span className="m-amount-tag">{assetSymbol}</span>
                            </div>
                          </div>
                        </div>
                      </section>
                      <section className="m-section">
                        <div className="m-section-head">
                          <div>
                            <div className="m-section-title">Автоматика · TP / SL</div>
                            <div className="m-hint">Тейк-профит и стоп-лосс в % от цены входа</div>
                          </div>
                          <button
                            type="button"
                            className="switch"
                            role="switch"
                            aria-checked={automationEnabled}
                            aria-label="Включить Автоматика"
                            disabled={automationLocked}
                            onClick={() => {
                              if (automationLocked) return;
                              setAutomationEnabled((current) => !current);
                              setError(null);
                            }}
                          >
                            <i />
                          </button>
                        </div>
                        {automationEnabled ? (
                          <div data-testid="trade-automation-block">
                            <div className="m-tp-grid">
                              <div className="m-tp-card">
                                <div className="m-tp-head">
                                  <span className="m-tp-dot pos" />
                                  Тейк-профит, %
                                </div>
                                <input
                                  className="m-input"
                                  data-testid="trade-take-profit-input"
                                  type="text"
                                  inputMode="decimal"
                                  autoComplete="off"
                                  placeholder="10"
                                  aria-label="Тейк-профит"
                                  value={takeProfitPct}
                                  disabled={automationLocked}
                                  onChange={(event) => {
                                    setTakeProfitPct(event.target.value);
                                    setError(null);
                                  }}
                                />
                                <div className="m-chips-row">
                                  {[5, 10, 20].map((value) => (
                                    <button
                                      key={value}
                                      type="button"
                                      className={`m-chip ${Number(takeProfitPct) === value ? 'active' : ''}`}
                                      disabled={automationLocked}
                                      onClick={() => {
                                        setTakeProfitPct(String(value));
                                        setError(null);
                                      }}
                                    >
                                      +{value}%
                                    </button>
                                  ))}
                                </div>
                                <div className="m-hint">
                                  {takeProfit.value && signalTpTarget
                                    ? `Цена срабатывания: ${signalTpTarget}`
                                    : 'Например, +10% от цены входа'}
                                </div>
                                {takeProfit.error ? (
                                  <div className="m-error" role="alert">
                                    {takeProfit.error}
                                  </div>
                                ) : null}
                              </div>
                              <div className="m-tp-card">
                                <div className="m-tp-head">
                                  <span className="m-tp-dot neg" />
                                  Стоп-лосс, %
                                </div>
                                <input
                                  className="m-input"
                                  data-testid="trade-stop-loss-input"
                                  type="text"
                                  inputMode="decimal"
                                  autoComplete="off"
                                  placeholder="5"
                                  aria-label="Стоп-лосс"
                                  value={stopLossPct}
                                  disabled={automationLocked}
                                  onChange={(event) => {
                                    setStopLossPct(event.target.value);
                                    setError(null);
                                  }}
                                />
                                <div className="m-chips-row">
                                  {[5, 10, 20].map((value) => (
                                    <button
                                      key={value}
                                      type="button"
                                      className={`m-chip ${Number(stopLossPct) === value ? 'active' : ''}`}
                                      disabled={automationLocked}
                                      onClick={() => {
                                        setStopLossPct(String(value));
                                        setError(null);
                                      }}
                                    >
                                      −{value}%
                                    </button>
                                  ))}
                                </div>
                                <div className="m-hint">
                                  {stopLoss.value && signalSlTarget
                                    ? `Цена срабатывания: ${signalSlTarget}`
                                    : 'Например, −5% от цены входа'}
                                </div>
                                {stopLoss.error ? (
                                  <div className="m-error" role="alert">
                                    {stopLoss.error}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="m-hint">
                            После покупки ордер откроется без автоматических TP/SL — их можно задать
                            позже.
                          </div>
                        )}
                      </section>
                      {channel === 'onchain' ? (
                        <section className="m-section">
                          <div className="m-section-head">
                            <div>
                              <div className="m-section-title">Отложенная покупка</div>
                              <div className="m-hint">
                                Ордер исполнится, когда цена опустится до триггера
                              </div>
                            </div>
                            <button
                              type="button"
                              className="switch"
                              role="switch"
                              aria-checked={delayed}
                              aria-label="Включить Отложенная"
                              disabled={delayedLocked}
                              onClick={() => {
                                if (delayedLocked) return;
                                changeDelayedMode(!delayed);
                              }}
                            >
                              <i />
                            </button>
                          </div>
                          {delayed ? (
                            <div data-testid="trade-shift-controls" className="m-delayed">
                              <div className="m-delayed-row">
                                <span className="m-field-label">Сдвиг цены</span>
                                <div className="m-shift-controls">
                                  <div className="m-chips-row">
                                    {[5, 10, 20, 50].map((value) => (
                                      <button
                                        key={value}
                                        type="button"
                                        className={`m-chip ${clampedSignalShift === value ? 'active' : ''}`}
                                        disabled={delayedLocked}
                                        onClick={() => changeDelayedShift(value)}
                                      >
                                        {value}%
                                      </button>
                                    ))}
                                  </div>
                                  <div className="m-stepper">
                                    <button
                                      type="button"
                                      aria-label="Уменьшить сдвиг на 1%"
                                      disabled={delayedLocked}
                                      onClick={() => changeDelayedShift(clampedSignalShift - 1)}
                                    >
                                      −
                                    </button>
                                    <span>{clampedSignalShift}%</span>
                                    <button
                                      type="button"
                                      aria-label="Увеличить сдвиг на 1%"
                                      disabled={delayedLocked}
                                      onClick={() => changeDelayedShift(clampedSignalShift + 1)}
                                    >
                                      +
                                    </button>
                                  </div>
                                </div>
                              </div>
                              <div className="m-delayed-grid">
                                <div className="m-trigger-box">
                                  <small>Триггерная цена</small>
                                  <b>{priceWithUnit(delayedReferencePrice)}</b>
                                  <span className="muted">
                                    −{clampedSignalShift}% от {priceWithUnit(effectiveMarketPrice)}
                                  </span>
                                </div>
                                <div className="m-delayed-qty">
                                  <small>Получите при исполнении</small>
                                  <b className="blue-num">{signalDelayedQtyText}</b>
                                  <span className="muted">
                                    по цене {priceWithUnit(delayedReferencePrice)}
                                  </span>
                                </div>
                              </div>
                              <div className="m-soft-note blue">
                                <SignalIcon name="info" size={14} />
                                <span>
                                  Ордер ждёт цену {priceWithUnit(delayedReferencePrice)}. Средства
                                  не списываются до исполнения; отменить можно в активных ордерах.
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="m-hint">
                              Купить по текущей рыночной цене. Включите, чтобы выставить лимитный
                              триггер ниже рынка.
                            </div>
                          )}
                        </section>
                      ) : null}
                      {channel === 'manual' ? (
                        <section className="m-section">
                          <div className="m-section-title">Параметры ручного учёта</div>
                          <div className="om-manual-wrap">
                            <ManualOrderForm
                              key={`${mode}-${token.id}-${tradeGroupIds.join('-') || 'new'}`}
                              token={token}
                              side={mode}
                              trade={trade}
                              marketPriceUsd={effectiveMarketPrice}
                              onSaved={() => onCompletedRef.current?.()}
                              onClose={onClose}
                              onPendingChange={setManualPending}
                              onErrorChange={setManualError}
                              tokenAmount={buyTokens}
                              quoteAmount={buyUsd}
                              quoteAssetId={manualQuoteAsset?.id ?? ''}
                              stopLossPct={stopLoss.value}
                              takeProfitPct={takeProfit.value}
                              protectionError={isSignalBuy ? protectionError : null}
                            />
                          </div>
                        </section>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <section className="m-section">
                        <div className="m-section-head">
                          <div>
                            <div className="m-section-title">Позиция и FIFO-лоты</div>
                            <div className="m-hint">
                              {signalSellRemainingPositive && signalSellRemaining
                                ? `${tokenQtyWithUnit(signalSellRemaining)} · средняя ${
                                    signalSellAvg ? priceWithUnit(signalSellAvg.toFixed(12)) : '—'
                                  }`
                                : 'Открытой позиции нет'}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="m-chip ghost"
                            disabled={!remainingForSell || sellFieldsLocked}
                            onClick={() => setSellPercent(100)}
                          >
                            Выбрать все
                          </button>
                        </div>
                        {signalLotRows.length > 0 ? (
                          <>
                            <div className="m-lots">
                              {signalLotRows.map((lot, index) => (
                                <div
                                  key={lot.id}
                                  className={`m-lot ${lot.active ? 'active' : 'pending'}`}
                                  data-lot-id={lot.id}
                                  data-lot-order={index + 1}
                                >
                                  <span
                                    className={`m-lot-index ${lot.active ? 'active' : ''}`}
                                    aria-hidden="true"
                                  >
                                    {index + 1}
                                  </span>
                                  <span className="m-lot-main">
                                    <b>
                                      {lot.dateLabel} · {tokenQtyWithUnit(lot.qty)}
                                    </b>
                                    <small>
                                      цена входа{' '}
                                      {lot.entry ? priceWithUnit(lot.entry.toFixed(12)) : '—'} ·
                                      стоимость {usdWithUnit(lot.cost)}
                                    </small>
                                  </span>
                                  <span
                                    className={`m-lot-val ${
                                      lot.pl === null ? '' : lot.pl.gte(0) ? 'pos' : 'neg'
                                    }`}
                                  >
                                    {lot.pl ? formatSignedUsdTight(lot.pl.toFixed(2)) : '—'}
                                    <small>
                                      {lot.plPct ? formatPct(lot.plPct.toFixed(2)) : '—'}
                                    </small>
                                  </span>
                                </div>
                              ))}
                            </div>
                            <div className="m-hint" style={{ marginTop: 8 }}>
                              В выбранных лотах:{' '}
                              <b>
                                {tokenQtyWithUnit(
                                  signalSellRemaining && enteredAmount
                                    ? enteredAmount
                                    : new Decimal(0),
                                )}
                              </b>
                              . Списание идёт по FIFO — от старых лотов к новым.
                            </div>
                          </>
                        ) : (
                          <div className="m-hint">
                            {trades.length === 0
                              ? 'Загружаем данные позиции…'
                              : 'FIFO-лоты по выбранным сделкам не найдены.'}
                          </div>
                        )}
                      </section>
                      <section className="m-section">
                        <div className="m-section-head">
                          <div className="m-section-title">Объём продажи</div>
                          <div className="m-seg sm" role="group" aria-label="Режим учёта">
                            <button
                              type="button"
                              className={channel === 'onchain' ? 'active' : ''}
                              aria-pressed={channel === 'onchain'}
                              disabled={modeToggleDisabled && channel !== 'onchain'}
                              onClick={() => {
                                if (channel !== 'onchain' && !modeToggleDisabled) toggleChannel();
                              }}
                            >
                              Ончейн
                            </button>
                            <button
                              type="button"
                              className={channel === 'manual' ? 'active' : ''}
                              aria-pressed={channel === 'manual'}
                              disabled={modeToggleDisabled && channel !== 'manual'}
                              onClick={() => {
                                if (channel !== 'manual' && !modeToggleDisabled) toggleChannel();
                              }}
                            >
                              Ручной учёт
                            </button>
                          </div>
                        </div>
                        <div className="m-amount-stack">
                          <div
                            className={`m-amount-card ${sellExceedsRemaining ? 'has-error' : ''}`}
                          >
                            <div className="m-amount-label">
                              Продаю, {assetSymbol}{' '}
                              <span className="muted">· доступно {closeRemainingText ?? '—'}</span>
                            </div>
                            <div className="m-amount-line">
                              <input
                                data-testid="trade-token-input"
                                aria-label={`Продаю, ${assetSymbol}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="0"
                                value={signalSellTokensValue}
                                disabled={sellFieldsLocked}
                                onFocus={() => setFocusedAmount('sell-token')}
                                onBlur={() => setFocusedAmount(null)}
                                onChange={(event) => changeSellTokens(event.target.value)}
                              />
                              <span className="m-amount-tag">{assetSymbol}</span>
                            </div>
                            <div className="m-chips-row">
                              {[25, 50, 75].map((value) => (
                                <button
                                  key={value}
                                  type="button"
                                  className={`m-chip ${signalSellPctActive(value) ? 'active' : ''}`}
                                  disabled={!remainingForSell || sellFieldsLocked}
                                  onClick={() => setSellPercent(value)}
                                >
                                  {value}%
                                </button>
                              ))}
                              <button
                                type="button"
                                className={`m-chip ${signalSellFull ? 'active' : ''}`}
                                disabled={!remainingForSell || sellFieldsLocked}
                                onClick={() => setSellPercent(100)}
                              >
                                Продать всё
                              </button>
                            </div>
                            {sellExceedsRemaining ? (
                              <div className="m-error" role="alert">
                                Нельзя продать больше остатка:{' '}
                                {formatTokenAmountForPrice(
                                  remainingForSell?.toString() ?? '0',
                                  effectiveMarketPrice,
                                )}{' '}
                                {assetSymbol}.
                              </div>
                            ) : null}
                          </div>
                          <div className="m-swap-arrow">
                            <SignalIcon name="chevronDown" size={14} />
                          </div>
                          <div className="m-amount-card">
                            <div className="m-amount-label">
                              Получу, {sourceSymbol}{' '}
                              <span className="muted">
                                · по курсу {priceWithUnit(effectiveMarketPrice)}
                              </span>
                            </div>
                            <div className="m-amount-line">
                              <input
                                data-testid="trade-usd-input"
                                aria-label={`Получу, ${sourceSymbol}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="0"
                                value={signalSellUsdValue}
                                disabled={sellFieldsLocked}
                                onFocus={() => setFocusedAmount('sell-usd')}
                                onBlur={() => setFocusedAmount(null)}
                                onChange={(event) => changeSellUsd(event.target.value)}
                              />
                              {quoteCurrencySelect}
                            </div>
                          </div>
                        </div>
                      </section>
                      <section className="m-section">
                        <div className="m-section-title">Защита позиции</div>
                        <div className="m-hint" style={{ marginBottom: 8 }}>
                          {signalSellTp !== null || signalSellSl !== null
                            ? 'Текущие TP/SL позиции'
                            : 'Текущие TP/SL не заданы'}
                        </div>
                        <div className="m-protect-row">
                          <div className="m-protect-box">
                            <small>Тейк-профит</small>
                            <b className={signalSellTp !== null ? 'pos' : undefined}>
                              {signalSellTp !== null ? `+${shortPct(signalSellTp)}` : 'Не задан'}
                            </b>
                            <span>{signalSellTpTarget ?? 'Можно добавить после продажи'}</span>
                          </div>
                          <div className="m-protect-box">
                            <small>Стоп-лосс</small>
                            <b className={signalSellSl !== null ? 'neg' : undefined}>
                              {signalSellSl !== null ? `−${shortPct(signalSellSl)}` : 'Не задан'}
                            </b>
                            <span>{signalSellSlTarget ?? 'Защита от просадки'}</span>
                          </div>
                        </div>
                        {signalSellUnrealized ? (
                          <div
                            className={`m-soft-note ${
                              signalSellUnrealized.gte(0) ? 'mint' : 'rose'
                            }`}
                          >
                            <SignalIcon name="info" size={14} />
                            <span>
                              Текущий нереализованный PL:{' '}
                              <b>
                                {formatSignedUsdTight(signalSellUnrealized.toFixed(2))}
                                {signalSellUnrealizedPct
                                  ? ` (${formatPct(signalSellUnrealizedPct.toFixed(2))})`
                                  : ''}
                              </b>
                              . При частичном закрытии защита сохраняется.
                            </span>
                          </div>
                        ) : null}
                      </section>
                      {channel === 'manual' ? (
                        <section className="m-section">
                          <div className="m-section-title">Параметры ручного учёта</div>
                          <div className="om-manual-wrap">
                            <ManualOrderForm
                              key={`${mode}-${token.id}-${tradeGroupIds.join('-') || 'new'}`}
                              token={token}
                              side={mode}
                              trade={trade}
                              marketPriceUsd={effectiveMarketPrice}
                              onSaved={() => onCompletedRef.current?.()}
                              onClose={onClose}
                              onPendingChange={setManualPending}
                              onErrorChange={setManualError}
                              tokenAmount={sellTokens}
                              quoteAmount={sellUsd}
                              quoteAssetId={manualQuoteAsset?.id ?? ''}
                              stopLossPct={null}
                              takeProfitPct={null}
                              protectionError={null}
                            />
                          </div>
                        </section>
                      ) : null}
                    </>
                  )}
                </div>

                {isSignalBuy ? (
                  <aside className="ticket-summary m-order-summary" data-testid="trade-data-panel">
                    <div className="summary-title">Сводка ордера</div>
                    <div className="m-kv">
                      <span>Курс</span>
                      <b>
                        {priceWithUnit(signalBuyRate)}
                        {signalDifference !== null && Math.abs(signalDifference) >= 0.005 ? (
                          <>
                            {' '}
                            <span
                              title="Разница к рынку"
                              className={signalDifference >= 0 ? 'pos' : 'neg'}
                            >
                              {formatPct(signalDifference.toFixed(2))}
                            </span>
                          </>
                        ) : null}
                      </b>
                    </div>
                    <div className="m-kv">
                      <span>Проскальзывание</span>
                      {channel === 'onchain' && !delayed ? (
                        <div className="m-mini-seg" role="group" aria-label="Проскальзывание">
                          {slippageOptions.map((bps) => (
                            <button
                              key={bps}
                              type="button"
                              className={effectiveSlippageBps === bps ? 'active' : ''}
                              aria-pressed={effectiveSlippageBps === bps}
                              disabled={executing || pendingSubmit || stepUpOpen}
                              onClick={() => setSlippageBps(bps)}
                            >
                              {Number((bps / 100).toFixed(2))
                                .toString()
                                .replace('.', ',')}
                              %
                            </button>
                          ))}
                        </div>
                      ) : (
                        <b>—</b>
                      )}
                    </div>
                    <div className="m-kv">
                      <span>Влияние на цену</span>
                      <b>{signalImpactText}</b>
                    </div>
                    <div className="m-kv">
                      <span>Комиссия биржи</span>
                      <b title="Комиссия DEX уже учтена в котировке Kyber">в котировке</b>
                    </div>
                    <div className="m-kv">
                      <span>Комиссия сети (gas)</span>
                      <b>{signalGasText}</b>
                    </div>
                    {!delayed ? (
                      <div className="m-kv">
                        <span>Минимально получите</span>
                        <b>{signalBuyMinText}</b>
                      </div>
                    ) : null}
                    <div className="summary-total">
                      <span>{delayed ? 'К оплате при исполнении' : 'Итого к оплате'}</span>
                      <b>
                        {signalBuyAmountPositive ? formatUsd(signalBuyAmountDec.toFixed(2)) : '—'}
                      </b>
                    </div>
                    <div className="summary-block">
                      <div className="m-block-title">
                        {delayed ? 'Позиция после исполнения' : 'Позиция после сделки'}
                      </div>
                      <div className="m-kv">
                        <span>Количество</span>
                        <b>{tokenQtyWithUnit(signalBuyNewQty)}</b>
                      </div>
                      <div className="m-kv">
                        <span>Средняя цена</span>
                        <b>{signalBuyNewAvg ? priceWithUnit(signalBuyNewAvg.toFixed(12)) : '—'}</b>
                      </div>
                      <div className="m-kv">
                        <span>Инвестировано</span>
                        <b>{signalBuyNewCost.gt(0) ? usdWithUnit(signalBuyNewCost) : '—'}</b>
                      </div>
                    </div>
                    <div className="summary-block">
                      <div className="m-block-title">Защита после покупки</div>
                      {automationEnabled && (takeProfit.value || stopLoss.value) ? (
                        <>
                          {takeProfit.value ? (
                            <div className="m-kv">
                              <span>Тейк-профит</span>
                              <b className="pos">
                                +{shortPct(takeProfit.value)} · {signalTpTarget ?? '—'}
                              </b>
                            </div>
                          ) : null}
                          {stopLoss.value ? (
                            <div className="m-kv">
                              <span>Стоп-лосс</span>
                              <b className="neg">
                                −{shortPct(stopLoss.value)} · {signalSlTarget ?? '—'}
                              </b>
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <div className="m-hint">
                          Не задана — ордер откроется без автоматических TP/SL.
                        </div>
                      )}
                    </div>
                    {delayed ? (
                      <div className="m-soft-note blue">
                        <SignalIcon name="info" size={14} />
                        <span>
                          Отложенный ордер ждёт цену <b>{priceWithUnit(delayedReferencePrice)}</b> ·
                          сдвиг −{clampedSignalShift}%. Средства спишутся при исполнении.
                        </span>
                      </div>
                    ) : null}
                  </aside>
                ) : (
                  <aside className="ticket-summary m-order-summary" data-testid="trade-data-panel">
                    <div className="summary-title">Сводка продажи</div>
                    <div className="summary-block">
                      <div className="m-block-title">Позиция</div>
                      <div className="m-kv">
                        <span>Количество</span>
                        <b>{tokenQtyWithUnit(signalSellRemaining)}</b>
                      </div>
                      <div className="m-kv">
                        <span>Средняя покупка</span>
                        <b>{signalSellAvg ? priceWithUnit(signalSellAvg.toFixed(12)) : '—'}</b>
                      </div>
                      <div className="m-kv">
                        <span>Текущая цена</span>
                        <b>{priceWithUnit(effectiveMarketPrice)}</b>
                      </div>
                      <div className="m-kv">
                        <span>Нереализованный PL</span>
                        <b
                          className={
                            signalSellUnrealized === null
                              ? undefined
                              : signalSellUnrealized.gte(0)
                                ? 'pos'
                                : 'neg'
                          }
                        >
                          {signalSellUnrealized
                            ? `${formatSignedUsdTight(signalSellUnrealized.toFixed(2))}${
                                signalSellUnrealizedPct
                                  ? ` · ${formatPct(signalSellUnrealizedPct.toFixed(2))}`
                                  : ''
                              }`
                            : '—'}
                        </b>
                      </div>
                    </div>
                    <div className="m-kv">
                      <span>Проскальзывание</span>
                      {channel === 'onchain' ? (
                        <div className="m-mini-seg" role="group" aria-label="Проскальзывание">
                          {slippageOptions.map((bps) => (
                            <button
                              key={bps}
                              type="button"
                              className={effectiveSlippageBps === bps ? 'active' : ''}
                              aria-pressed={effectiveSlippageBps === bps}
                              disabled={executing || pendingSubmit || stepUpOpen}
                              onClick={() => setSlippageBps(bps)}
                            >
                              {Number((bps / 100).toFixed(2))
                                .toString()
                                .replace('.', ',')}
                              %
                            </button>
                          ))}
                        </div>
                      ) : (
                        <b>—</b>
                      )}
                    </div>
                    <div className="m-kv">
                      <span>Комиссия биржи</span>
                      <b title="Комиссия DEX уже учтена в котировке Kyber">в котировке</b>
                    </div>
                    <div className="m-kv">
                      <span>Комиссия сети (gas)</span>
                      <b>{signalGasText}</b>
                    </div>
                    <div className="m-kv">
                      <span>Выручка после комиссий</span>
                      <b>{signalSellOutputText}</b>
                    </div>
                    <div className="summary-total pos">
                      <span>К получению</span>
                      <b>{signalSellProceedsText}</b>
                    </div>
                    <div className="summary-block">
                      <div className="m-block-title">
                        FIFO-лоты к списанию
                        {signalConsumedLots.length > 0
                          ? ` · ${signalConsumedLots.length} из ${signalLotRows.length}`
                          : ''}
                      </div>
                      {signalConsumedLots.length > 0 ? (
                        signalConsumedLots.map((lot) => {
                          const lotValue =
                            signalCurrentPriceDec && lot.entry
                              ? lot.take.mul(signalCurrentPriceDec)
                              : null;
                          const lotPl =
                            lotValue && lot.entry ? lotValue.minus(lot.entry.mul(lot.take)) : null;
                          return (
                            <div className="m-kv compact" key={lot.id}>
                              <span>
                                {lot.dateLabel} · {tokenQtyWithUnit(lot.take)} @{' '}
                                {lot.entry ? priceWithUnit(lot.entry.toFixed(12)) : '—'}
                              </span>
                              <b
                                className={
                                  lotPl === null ? undefined : lotPl.gte(0) ? 'pos' : 'neg'
                                }
                              >
                                {lotPl ? `${formatSignedUsdTight(lotPl.toFixed(2))}` : '—'}
                              </b>
                            </div>
                          );
                        })
                      ) : (
                        <div className="m-hint">
                          Лоты спишутся в порядке FIFO (от старых к новым).
                        </div>
                      )}
                    </div>
                    <div className="summary-block">
                      <div className="m-block-title">Результат сделки</div>
                      <div className="m-kv">
                        <span>Себестоимость лотов</span>
                        <b>
                          {enteredAmount && signalConsumedCost.gt(0)
                            ? formatUsd(signalConsumedCost.toFixed(2))
                            : '—'}
                        </b>
                      </div>
                      <div className="m-kv">
                        <span>Реализуемый PL</span>
                        <b
                          className={
                            signalSellPnl === null
                              ? undefined
                              : signalSellPnl.gte(0)
                                ? 'pos'
                                : 'neg'
                          }
                        >
                          {signalSellPnl
                            ? `${formatSignedUsdTight(signalSellPnl.toFixed(2))}${
                                signalSellPnlPct
                                  ? ` · ${formatPct(signalSellPnlPct.toFixed(2))}`
                                  : ''
                              }`
                            : '—'}
                        </b>
                      </div>
                      <div className="m-kv">
                        <span>TP / SL позиции</span>
                        <b>{signalSellProtectionText}</b>
                      </div>
                    </div>
                    {enteredAmount && enteredAmount.gt(0) ? (
                      signalRemainingAfter && signalRemainingAfter.gt(0) ? (
                        <div
                          className={`m-soft-note ${
                            (signalRemainingPnl ?? new Decimal(0)).gte(0) ? 'mint' : 'rose'
                          }`}
                        >
                          <SignalIcon name="info" size={14} />
                          <span>
                            Остаток позиции: <b>{tokenQtyWithUnit(signalRemainingAfter)}</b> ·
                            средняя{' '}
                            {signalRemainingAvg
                              ? priceWithUnit(signalRemainingAvg.toFixed(12))
                              : '—'}{' '}
                            · PL{' '}
                            {signalRemainingPnl
                              ? `${formatSignedUsdTight(signalRemainingPnl.toFixed(2))}`
                              : '—'}
                          </span>
                        </div>
                      ) : (
                        <div className="m-soft-note lavender">
                          <SignalIcon name="info" size={14} />
                          <span>Позиция закроется полностью, ордер исчезнет из активных.</span>
                        </div>
                      )
                    ) : null}
                  </aside>
                )}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <div className="m-foot-sum">
              <div className="m-foot-left">
                <div className="m-foot-total">
                  <span>{signalFooterTotalLabel}</span>
                  <b>{signalFooterTotalValue}</b>
                </div>
                {signalFooterStatus}
              </div>
            </div>
            <div className="m-foot-actions">
              {phase === 'success' ? (
                <button type="button" className="btn-primary" onClick={onClose}>
                  Готово
                </button>
              ) : signalDelayedActive ? (
                <>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={onClose}
                    disabled={createPendingMutation.isPending}
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      if (signalDelayedActive) createPendingMutation.mutate();
                    }}
                    disabled={createPendingMutation.isPending || !delayedReady}
                  >
                    {createPendingMutation.isPending ? <ButtonSpinner /> : null}
                    {createPendingMutation.isPending ? 'Создаю…' : 'Создать отложенную покупку'}
                  </button>
                </>
              ) : channel === 'manual' ? (
                <>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={onClose}
                    disabled={manualPending}
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    form="manual-order-form"
                    className="btn-primary"
                    disabled={manualPending || (isSignalBuy && Boolean(protectionError))}
                  >
                    {manualPending ? <ButtonSpinner /> : null}
                    {manualPending
                      ? 'Сохраняю…'
                      : isSignalBuy
                        ? 'Сохранить покупку'
                        : 'Сохранить продажу'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleCancelClick}
                    disabled={stepUpOpen}
                  >
                    Отмена
                  </button>
                  {!wallet.connected && phase === 'idle' && !onchainUnavailable ? (
                    <button
                      type="button"
                      className="btn-primary"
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
                      {wallet.connecting || wallet.restoring
                        ? 'Подключение…'
                        : 'Подключить кошелёк'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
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
                      {onchainUnavailable && phase === 'idle'
                        ? 'Недоступно'
                        : `${phaseAction.label}${
                            signalNeedsTotp && phaseAction.kind === 'submit' ? ' · TOTP' : ''
                          }`}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </SignalOrderModalShell>

        {stepUpOpen ? (
          <SignalOrderModalShell
            ariaLabel="Подтвердите TOTP"
            className="signal-totp-modal"
            zIndex={70}
            onRequestClose={cancelStepUp}
          >
            <div className="modal-head">
              <div className="m-head-main">
                <span className="m-head-glyph ice">
                  <SignalIcon name="lock" size={18} />
                </span>
                <div className="m-head-text">
                  <div className="modal-eyebrow">Безопасность</div>
                  <h2 className="modal-title">Подтвердите TOTP</h2>
                  <div className="modal-sub">Шаг подтверждения операции</div>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn modal-x"
                aria-label="Закрыть"
                title="Закрыть"
                onClick={cancelStepUp}
              >
                <SignalIcon name="close" size={18} />
              </button>
            </div>
            <div className="modal-body plain">
              <div className="m-totp">
                <div className="m-totp-mark">
                  <SignalIcon name="shieldLock" size={22} />
                </div>
                <div className="m-section-title">Подтверждение TOTP</div>
                <div className="m-hint">
                  Для этой суммы нужен свежий код двухфакторной аутентификации.
                </div>
                <div className={`m-totp-field ${stepUpError ? 'has-error' : ''}`}>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    autoFocus
                    value={stepUpCode}
                    onChange={(event) => setStepUpCode(event.target.value.replace(/\D/g, ''))}
                    aria-label="Код TOTP"
                    placeholder="••••••"
                  />
                </div>
                {stepUpError ? (
                  <div className="m-error" role="alert">
                    {stepUpError}
                  </div>
                ) : (
                  <div className="m-hint">Код действует 30 секунд</div>
                )}
                <div className="m-totp-foot">
                  <button type="button" className="btn-ghost" onClick={cancelStepUp}>
                    Отмена
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void confirmStepUp()}
                    disabled={stepUpCode.length !== 6}
                  >
                    Подтвердить
                  </button>
                </div>
              </div>
            </div>
          </SignalOrderModalShell>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        closeDisabled={closeBlocked}
        title={`${headerAction} · ${assetSymbol}`}
        headerStart={
          <TradeDrawerHeaderInfo
            token={token}
            chainCode={chainCode}
            chainName={chain?.name ?? null}
            actionLabel={headerAction}
          />
        }
        headerActions={
          <>
            <span
              className={
                isBuy ? 'om-chip-action om-chip-action--buy' : 'om-chip-action om-chip-action--sell'
              }
            >
              <OmIcon name={isBuy ? 'arrow-up-right' : 'arrow-down-left'} />
              {isBuy ? 'Покупка' : 'Продажа'}
            </span>
            <TradeModeToggle
              channel={channel}
              onToggle={toggleChannel}
              disabled={modeToggleDisabled}
            />
          </>
        }
        size="lg"
        placement={placement}
        panelClassName={clsxOm('om-modal', isBuy ? 'om-modal--buy' : 'om-modal--sell')}
        headerClassName="om-header"
        overlayClassName="om-overlay"
        bodyClassName="om-body"
        footerClassName="om-footer"
        footer={
          <div className="om-footer-inner">
            {footerNotice}
            {isBuy && delayed ? (
              <div className="om-footer-actions">
                <button
                  type="button"
                  className="om-btn-ghost"
                  onClick={onClose}
                  disabled={createPendingMutation.isPending}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  className="om-btn-primary"
                  onClick={() => createPendingMutation.mutate()}
                  disabled={createPendingMutation.isPending || !delayedReady}
                >
                  {createPendingMutation.isPending ? <ButtonSpinner /> : <OmIcon name="clock" />}
                  {createPendingMutation.isPending ? 'Создаю…' : 'Создать отложенную покупку'}
                </button>
              </div>
            ) : channel === 'manual' ? (
              <div className="om-footer-actions">
                <button
                  type="button"
                  className="om-btn-ghost"
                  onClick={onClose}
                  disabled={manualPending}
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  form="manual-order-form"
                  className="om-btn-primary"
                  disabled={manualPending || (isBuy && Boolean(protectionError))}
                >
                  {manualPending ? (
                    <ButtonSpinner />
                  ) : (
                    <OmIcon name={isBuy ? 'arrow-up-right' : 'arrow-down-left'} />
                  )}
                  {manualPending ? 'Сохраняю…' : isBuy ? 'Сохранить покупку' : 'Сохранить продажу'}
                </button>
              </div>
            ) : phase === 'success' ? (
              <button
                type="button"
                className="om-btn-primary om-btn-primary--full"
                onClick={onClose}
              >
                <OmIcon name="check" />
                Готово
              </button>
            ) : (
              <div className="om-footer-actions">
                <button
                  type="button"
                  className="om-btn-ghost"
                  onClick={handleCancelClick}
                  disabled={stepUpOpen}
                >
                  Отмена
                </button>
                {!wallet.connected && phase === 'idle' && !onchainUnavailable ? (
                  <button
                    type="button"
                    className="om-btn-primary"
                    onClick={() => void wallet.connect()}
                    disabled={
                      wallet.connecting ||
                      wallet.restoring ||
                      !wallet.projectId ||
                      onchainUnavailable
                    }
                    title={onchainUnavailable ? (onchainReason ?? undefined) : undefined}
                  >
                    {wallet.connecting || wallet.restoring ? (
                      <ButtonSpinner />
                    ) : (
                      <OmIcon name="wallet" />
                    )}
                    {wallet.connecting || wallet.restoring ? 'Подключение…' : 'Подключить кошелёк'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="om-btn-primary"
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
                    {phaseAction.loading ? (
                      <ButtonSpinner />
                    ) : (
                      <OmIcon name={isBuy ? 'arrow-up-right' : 'arrow-down-left'} />
                    )}
                    {onchainUnavailable && phase === 'idle' ? 'Недоступно' : phaseAction.label}
                  </button>
                )}
              </div>
            )}
          </div>
        }
      >
        <div className="om-content">
          {isBuy ? (
            <div className="om-mode-row">
              <div className="om-toggle-pill">
                <OmIcon name="target" />
                <span>Автоматика</span>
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
                <div className="om-toggle-pill">
                  <OmIcon name="clock" />
                  <span>Отложенная</span>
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
            </div>
          ) : null}

          {singlePosition ? (
            <div className="om-position-card">
              <div className="om-pos-main">
                <div>
                  <div className="om-pos-label">Остаток позиции</div>
                  <div className="om-pos-value">
                    {formatTokenAmountForPrice(
                      singlePosition.remaining.toString(),
                      effectiveMarketPrice,
                    )}{' '}
                    <span>{assetSymbol}</span>
                  </div>
                </div>
                <div className="om-pos-pnl">
                  <span
                    className={`om-pnl-value ${
                      singlePosition.unrealized?.gte(0) ? 'is-positive' : 'is-negative'
                    }`}
                  >
                    {singlePosition.unrealized
                      ? formatSignedUsdTight(singlePosition.unrealized.toFixed(2))
                      : '—'}
                  </span>
                  <span className="om-pnl-chip">
                    {singlePosition.pnlPct ? formatPct(singlePosition.pnlPct) : '—'}
                  </span>
                </div>
              </div>
              <div className="om-pos-grid">
                <div>
                  <span>Вложено</span>
                  <b>{formatUsdTight(singlePosition.invested.toFixed(2))}</b>
                </div>
                <div>
                  <span>Сейчас</span>
                  <b>
                    {singlePosition.currentValue
                      ? formatUsdTight(singlePosition.currentValue.toFixed(2))
                      : '—'}
                  </b>
                </div>
                <div>
                  <span>Средняя цена</span>
                  <b>{singlePosition.average ? `$${formatPrice(singlePosition.average)}` : '—'}</b>
                </div>
              </div>
            </div>
          ) : null}

          <div className="om-stack">
            <div className="om-amount-card om-pay-card">
              <div className="om-card-top">
                <span className="om-card-label">{isBuy ? 'Отдаёте' : 'Продаёте'}</span>
                <span className="om-balance">
                  {isBuy ? (
                    <>
                      Баланс{' '}
                      <b>
                        {buyBalanceText} {sourceSymbol}
                      </b>
                      {buyBalancePositive ? (
                        <button
                          type="button"
                          onClick={() => setBuyPercent(100)}
                          disabled={executing || pendingSubmit || manualPending || stepUpOpen}
                        >
                          Макс
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <>
                      Доступно <b>{closeRemainingText ?? '—'}</b>
                    </>
                  )}
                </span>
              </div>
              <div className="om-amount-row">
                {isBuy ? (
                  <BorderlessAmountField
                    icon={null}
                    value={buyUsd}
                    onValueChange={changeBuyUsd}
                    disabled={executing || pendingSubmit || manualPending || stepUpOpen}
                    ariaLabel={`Сумма покупки, ${sourceSymbol}`}
                    testId="trade-usd-input"
                    right={quoteCurrencySelect}
                  />
                ) : (
                  <BorderlessAmountField
                    icon={null}
                    value={sellTokensDisplay}
                    onValueChange={changeSellTokens}
                    onFocus={() => setFocusedAmount('sell-token')}
                    onBlur={() => setFocusedAmount(null)}
                    disabled={executing || pendingSubmit || isMultiClose}
                    ariaLabel={`Количество ${assetSymbol}`}
                    testId="trade-token-input"
                    right={staticTokenPill}
                  />
                )}
              </div>
              {isBuy ? buySlider : sellSlider}
            </div>
          </div>

          {isBuy ? (
            <TradeDataPanel
              outputLabel={`Получите ${assetSymbol}`}
              outputValue={buyOutputValue}
              difference={channel === 'onchain' && !delayed ? difference : null}
              metrics={metrics}
              subblockTitle={delayed ? 'Отложенная сделка' : 'Предварительная сделка'}
              subblockRows={delayed ? delayedRows : preliminaryRows}
              receiveInput={
                <BorderlessAmountField
                  icon={null}
                  value={buyTokensDisplay}
                  onValueChange={changeBuyTokens}
                  onFocus={() => setFocusedAmount('buy-token')}
                  onBlur={() => setFocusedAmount(null)}
                  disabled={executing || pendingSubmit || manualPending || stepUpOpen}
                  ariaLabel={`Количество ${assetSymbol}`}
                  testId="trade-token-input"
                  right={staticTokenPill}
                  highlight={delayed}
                />
              }
              previewFetching={channel === 'onchain' && !delayed && preview.isFetching}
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
              receiveInput={
                <BorderlessAmountField
                  icon={null}
                  value={sellUsdDisplay}
                  onValueChange={changeSellUsd}
                  onFocus={() => setFocusedAmount('sell-usd')}
                  onBlur={() => setFocusedAmount(null)}
                  disabled={executing || pendingSubmit || isMultiClose}
                  ariaLabel={`Сумма получения, ${sourceSymbol}`}
                  testId="trade-usd-input"
                  right={quoteCurrencySelect}
                />
              }
              previewFetching={channel === 'onchain' && preview.isFetching}
            />
          )}

          {!isBuy && !isMultiClose && sellExceedsRemaining && trade ? (
            <StatusNotice tone="error">
              Нельзя продать больше остатка:{' '}
              {formatTokenAmountForPrice(remainingForSell?.toString() ?? '0', effectiveMarketPrice)}{' '}
              {assetSymbol}.
            </StatusNotice>
          ) : null}

          {!isBuy && !isMultiClose && tradeProtectionLabel ? (
            <div className="om-protect-row">
              <div className="om-protect-pills">
                <OmIcon name="shield" />
                <span>Защита позиции</span>
                {trade?.group.takeProfitPct && Number(trade.group.takeProfitPct) > 0 ? (
                  <span className="om-tag om-tag--tp">
                    TP +{Number(trade.group.takeProfitPct)}%
                  </span>
                ) : null}
                {trade?.group.stopLossPct && Number(trade.group.stopLossPct) > 0 ? (
                  <span className="om-tag om-tag--sl">SL −{Number(trade.group.stopLossPct)}%</span>
                ) : null}
              </div>
            </div>
          ) : null}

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

          {isBuy && delayed && channel === 'onchain' ? (
            <TradeShiftControls
              shiftPct={delayedShiftPct}
              onChange={changeDelayedShift}
              disabled={executing || pendingSubmit || stepUpOpen || createPendingMutation.isPending}
            />
          ) : null}

          {channel === 'manual' ? (
            <div className="om-manual-wrap">
              <ManualOrderForm
                key={`${mode}-${token.id}-${tradeGroupIds.join('-') || 'new'}`}
                token={token}
                side={mode}
                trade={trade}
                marketPriceUsd={effectiveMarketPrice}
                onSaved={() => onCompletedRef.current?.()}
                onClose={onClose}
                onPendingChange={setManualPending}
                onErrorChange={setManualError}
                tokenAmount={isBuy ? buyTokens : sellTokens}
                quoteAmount={isBuy ? buyUsd : sellUsd}
                quoteAssetId={manualQuoteAsset?.id ?? ''}
                stopLossPct={stopLoss.value}
                takeProfitPct={takeProfit.value}
                protectionError={isBuy ? protectionError : null}
              />
            </div>
          ) : null}
        </div>
      </Drawer>

      {stepUpOpen
        ? createPortal(
            <div className="om-totp-overlay dialog-overlay-enter fixed inset-0 z-[70] flex items-center justify-center bg-zinc-900/40 p-4">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Подтвердите TOTP"
                className="om-totp-modal dialog-panel-enter w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl"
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

function clsxOm(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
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
