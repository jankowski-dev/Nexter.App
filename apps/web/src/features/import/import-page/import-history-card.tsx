import type { ImportResponse } from '@nexter/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { countFormatter, formatDate, formatUsd } from './helpers';
import { StatusBadge } from './status-badge';

export function ImportHistoryCard({
  pending,
  isError,
  fetching,
  imports,
  onRefresh,
  onOpen,
  busy,
}: {
  pending: boolean;
  isError: boolean;
  fetching: boolean;
  imports: Array<ImportResponse['import']>;
  onRefresh: () => void;
  onOpen: (id: string) => void;
  busy: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>История импортов</CardTitle>
          <CardDescription>
            Импорт можно повторить: уже созданные строки будут пропущены.
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          className="h-8 px-3 text-xs"
          onClick={onRefresh}
          disabled={fetching}
        >
          Обновить
        </Button>
      </CardHeader>

      {pending ? (
        <p className="text-sm text-zinc-600">Загружаю историю…</p>
      ) : isError ? (
        <p className="text-sm text-red-700">Не удалось загрузить историю импортов.</p>
      ) : imports.length === 0 ? (
        <p className="text-sm text-zinc-600">Импортов пока нет.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                <th className="py-2 pr-4 font-medium">Дата</th>
                <th className="py-2 pr-4 font-medium">Файл</th>
                <th className="py-2 pr-4 font-medium">Статус</th>
                <th className="py-2 pr-4 text-right font-medium">Ордера</th>
                <th className="py-2 pr-4 text-right font-medium">Покупки</th>
                <th className="py-2 pr-4 text-right font-medium">Продажи</th>
                <th className="py-2 text-right font-medium" />
              </tr>
            </thead>
            <tbody>
              {imports.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                >
                  <td className="py-2 pr-4 text-zinc-600">{formatDate(item.createdAt)}</td>
                  <td className="max-w-[220px] truncate py-2 pr-4 text-zinc-700">
                    {item.fileName ?? '—'}
                  </td>
                  <td className="py-2 pr-4">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-zinc-700">
                    {countFormatter.format(item.summary.counts.orders)}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-zinc-700">
                    {formatUsd(item.summary.totals.buyUsd)}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono tabular-nums text-zinc-700">
                    {formatUsd(item.summary.totals.sellUsd)}
                  </td>
                  <td className="py-2 text-right">
                    <Button
                      variant="ghost"
                      className="h-8 px-3 text-xs"
                      onClick={() => onOpen(item.id)}
                      disabled={busy}
                    >
                      Открыть
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
