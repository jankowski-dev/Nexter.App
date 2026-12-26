import { useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { updateTradeGroupProtection } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatPrice, formatUsd } from '@/lib/format';
import type { TradeGroupDetail } from '@nexter/contracts';
import { parseProtectionPct } from '../swap-execution';
import { ProtectionInputCard } from './protection-input-card';

export function ProtectionEditor({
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
