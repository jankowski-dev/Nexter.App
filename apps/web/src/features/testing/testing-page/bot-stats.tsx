import type { BotSummary } from '@nexter/contracts';
import { formatSignedUsd, formatUsd, pnlTone } from '@/lib/format';

export function BotStats({ bot }: { bot: BotSummary }) {
  const period = bot.periodStats;
  const pnl = period?.realizedPnlUsd ?? bot.stats.totalPnlUsd;
  const profitFactor = period ? period.profitFactor : bot.stats.profitFactor;
  const grossProfit = period?.grossProfitUsd ?? bot.stats.grossProfitUsd;
  const grossLoss = period?.grossLossUsd ?? bot.stats.grossLossUsd;
  const winRate = period ? period.winRate : bot.stats.winRate;
  const closedTrades = period?.closedTradesCount ?? bot.stats.tradesCount;
  const scope = period ? 'за период' : 'всего';

  return (
    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:grid-cols-8">
      <div>
        <div className="text-zinc-500">Капитал</div>
        <div className="font-mono text-sm text-zinc-900">{formatUsd(bot.stats.equityUsd)}</div>
      </div>
      <div>
        <div className="text-zinc-500">P&L {scope}</div>
        <div className={`font-mono text-sm ${pnlTone(pnl)}`}>{formatSignedUsd(pnl)}</div>
      </div>
      <div>
        <div className="text-zinc-500">PF {scope}</div>
        <div className="font-mono text-sm text-zinc-900">{profitFactor ?? '—'}</div>
      </div>
      <div>
        <div className="text-zinc-500">Прибыль {scope}</div>
        <div className="font-mono text-sm text-emerald-700">{formatUsd(grossProfit)}</div>
      </div>
      <div>
        <div className="text-zinc-500">Убыток {scope}</div>
        <div className="font-mono text-sm text-red-700">{formatUsd(grossLoss)}</div>
      </div>
      <div>
        <div className="text-zinc-500">Win rate</div>
        <div className="font-mono text-sm text-zinc-900">{winRate ? `${winRate}%` : '—'}</div>
      </div>
      <div>
        <div className="text-zinc-500">Сделки {scope}</div>
        <div className="font-mono text-sm text-zinc-900">{closedTrades}</div>
      </div>
      <div>
        <div className="text-zinc-500">Позиции</div>
        <div className="font-mono text-sm text-zinc-900">{bot.stats.openPositions}</div>
      </div>
    </div>
  );
}
