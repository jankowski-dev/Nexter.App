import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { StrategyIcon } from '@/components/strategy-icon';
import { formatStrategyParamValue } from '@/lib/strategy-params';
import type { BotStrategyTemplate } from '@nexter/contracts';

export function StrategyDetailDrawer({
  strategy,
  onClose,
}: {
  strategy: BotStrategyTemplate | null;
  onClose: () => void;
}) {
  return (
    <Drawer
      open={Boolean(strategy)}
      onClose={onClose}
      title={strategy?.name ?? 'Стратегия'}
      titleIcon={strategy ? <StrategyIcon icon={strategy.icon} className="h-8 w-8" /> : undefined}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Готово
        </Button>
      }
    >
      {strategy ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={strategy.kind === 'system' ? 'info' : 'warning'}>
              {strategy.kind === 'system' ? 'Системная' : 'Кастомная'}
            </Badge>
            <span className="font-mono text-xs text-zinc-500">{strategy.key}</span>
          </div>
          <Card>
            <CardTitle>Что это</CardTitle>
            <p className="mt-1 text-sm text-zinc-700">{strategy.description}</p>
          </Card>
          <Card>
            <CardTitle>Как работает</CardTitle>
            <p className="mt-1 text-sm leading-6 text-zinc-700">{strategy.guide}</p>
          </Card>
          <Card>
            <CardTitle>Когда лучше использовать</CardTitle>
            <p className="mt-1 text-sm leading-6 text-zinc-700">{strategy.bestFor}</p>
          </Card>
          <Card className="border-amber-200/80 bg-amber-50/50">
            <CardTitle>Риски</CardTitle>
            <p className="mt-1 text-sm leading-6 text-zinc-700">{strategy.risks}</p>
          </Card>
          <Card>
            <CardTitle>Параметры по умолчанию</CardTitle>
            <div className="mt-2 space-y-2">
              {strategy.paramFields.map((field) => {
                const value = strategy.defaultParams[field.key];
                return (
                  <div
                    key={field.key}
                    className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-2 last:border-0 last:pb-0"
                  >
                    <div className="text-sm text-zinc-700">
                      {field.label}
                      {field.hint ? (
                        <div className="text-[11px] text-zinc-500">{field.hint}</div>
                      ) : null}
                    </div>
                    <div className="shrink-0 font-mono text-sm text-zinc-900">
                      {formatStrategyParamValue(field, value)}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <p className="text-xs leading-5 text-zinc-500">
            Стратегия встроена в приложение и не редактируется. Все числовые параметры задаются
            отдельно для каждого робота и для исторического прогона песочницы.
          </p>
        </div>
      ) : null}
    </Drawer>
  );
}
