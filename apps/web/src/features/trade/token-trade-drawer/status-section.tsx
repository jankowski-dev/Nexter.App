import { Button } from '@/components/ui/button';
import { InlineStatus } from '@/components/ui/inline-status';
import { toRussianError } from '@/lib/error-messages';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import type { SwapConfigResponse, TradeGroupDetail } from '@nexter/contracts';
import type { SwapExecutionPhase } from '../swap-order-state';
import type { Mode } from './helpers';

export function StatusSection({
  wallet,
  config,
  chain,
  chainCode,
  assetAddress,
  preview,
  error,
  phase,
  stalledKind,
  recovering,
  explorerUrl,
  setChannel,
  recoverOnChain,
  cancelWalletWait,
  mode,
  isMultiClose,
  trade,
  assetSymbol,
  effectiveMarketPrice,
}: {
  wallet: {
    connected: boolean;
    connecting: boolean;
    restoring: boolean;
    projectId: string | null;
    connect: () => Promise<void>;
  };
  config: SwapConfigResponse | undefined;
  chain: SwapConfigResponse['chains'][number] | null;
  chainCode: 'bsc' | 'ethereum' | null;
  assetAddress: string | null;
  preview: {
    isError: boolean;
    isFetching: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  error: string | null;
  phase: SwapExecutionPhase;
  stalledKind: 'approval' | 'swap';
  recovering: boolean;
  explorerUrl: string | null;
  setChannel: (value: 'onchain' | 'manual') => void;
  recoverOnChain: (manual: boolean) => Promise<void>;
  cancelWalletWait: () => Promise<void>;
  mode: Mode;
  isMultiClose: boolean;
  trade: TradeGroupDetail | null;
  assetSymbol: string;
  effectiveMarketPrice: string | null;
}) {
  return (
    <>
      {!wallet.connected ? (
        <InlineStatus
          tone="warning"
          actions={
            <Button
              className="h-7 px-2 text-[11px]"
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
          }
        >
          Подключите кошелёк в шапке.
        </InlineStatus>
      ) : null}

      {!config?.enabled || !chain?.executionEnabled ? (
        <InlineStatus
          tone="warning"
          actions={
            <Button
              className="h-7 px-2 text-[11px]"
              variant="secondary"
              onClick={() => setChannel('manual')}
            >
              Вручную
            </Button>
          }
        >
          On-chain исполнение для этой сети выключено.
        </InlineStatus>
      ) : null}

      {config && chainCode && !assetAddress ? (
        <InlineStatus
          tone="warning"
          actions={
            <Button
              className="h-7 px-2 text-[11px]"
              variant="secondary"
              onClick={() => setChannel('manual')}
            >
              Вручную
            </Button>
          }
        >
          Токен не входит в on-chain allowlist.
        </InlineStatus>
      ) : null}

      {preview.isError ? (
        <InlineStatus
          tone="warning"
          actions={
            <>
              <Button
                className="h-7 px-2 text-[11px]"
                variant="secondary"
                onClick={() => void preview.refetch()}
                disabled={preview.isFetching}
              >
                {preview.isFetching ? '…' : 'Обновить'}
              </Button>
              <Button
                className="h-7 px-2 text-[11px]"
                variant="ghost"
                onClick={() => setChannel('manual')}
              >
                Вручную
              </Button>
            </>
          }
        >
          {toRussianError(preview.error, 'Не удалось получить котировку')}
        </InlineStatus>
      ) : null}

      {error ? <InlineStatus tone="danger">{error}</InlineStatus> : null}

      {phase === 'waiting_network' ? (
        <InlineStatus
          tone="warning"
          loading
          actions={
            <>
              {stalledKind === 'swap' ? (
                <Button
                  variant="secondary"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => void recoverOnChain(true)}
                  disabled={recovering}
                >
                  {recovering ? '…' : 'Проверить'}
                </Button>
              ) : null}
              {explorerUrl ? (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-1 text-[11px] font-medium text-emerald-700 underline-offset-2 hover:underline"
                  title="История кошелька"
                >
                  Кошелёк
                </a>
              ) : null}
              <Button
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={() => void cancelWalletWait()}
              >
                Отклонил
              </Button>
            </>
          }
        >
          Кошелёк не ответил — проверяю сеть.
        </InlineStatus>
      ) : phase === 'signing' || phase === 'approval' ? (
        <InlineStatus
          tone="warning"
          loading
          actions={
            <>
              <Button
                variant="secondary"
                className="h-7 px-2 text-[11px]"
                onClick={() => void cancelWalletWait()}
              >
                Отменить
              </Button>
              {phase === 'signing' ? (
                <Button
                  variant="secondary"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => void recoverOnChain(true)}
                  disabled={recovering}
                >
                  {recovering ? '…' : 'Проверить'}
                </Button>
              ) : null}
            </>
          }
        >
          Подпишите запрос в кошельке…
        </InlineStatus>
      ) : null}

      {phase === 'not_found' ? (
        <InlineStatus tone="warning">
          Транзакция не найдена. Средства не списаны — можно повторить.
        </InlineStatus>
      ) : null}

      {phase === 'action_required' ? (
        <InlineStatus tone="warning">
          Сделка исполнена, учёт проверяется автоматически.
        </InlineStatus>
      ) : null}

      {phase === 'success' ? (
        <InlineStatus tone="success">
          {mode === 'buy' ? 'Покупка учтена.' : 'Продажа учтена.'}{' '}
          {isMultiClose
            ? 'Ордера закрыты.'
            : trade
              ? trade.group.status === 'closed'
                ? 'Позиция закрыта.'
                : `Токены: ${formatTokenAmountForPrice(trade.group.remainingAmount, effectiveMarketPrice)} ${assetSymbol}.`
              : 'Операция записана.'}
        </InlineStatus>
      ) : null}
    </>
  );
}
