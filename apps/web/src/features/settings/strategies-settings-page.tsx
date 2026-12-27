import { fetchBotStrategies } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery } from '@tanstack/react-query';
import type { BotStrategyTemplate } from '@nexter/contracts';
import { formatStrategyParamValue } from '@/lib/strategy-params';
import { SignalError, SignalIcon, SignalLoading, SignalNote } from './signal-settings-ui';

export function StrategiesSettingsPage() {
  const strategies = useQuery({
    queryKey: ['trading-bot-strategies'],
    queryFn: fetchBotStrategies,
    refetchOnWindowFocus: false,
  });

  if (strategies.isPending) {
    return (
      <>
        <h2>Стратегии</h2>
        <SignalLoading label="Загружаю стратегии…" />
      </>
    );
  }
  if (strategies.isError) {
    return (
      <>
        <h2>Стратегии</h2>
        <SignalError
          message={toRussianError(strategies.error, 'Не удалось загрузить стратегии')}
          onRetry={() => void strategies.refetch()}
        />
      </>
    );
  }
  return <SignalStrategiesView templates={strategies.data.data} />;
}

export function SignalStrategiesView({ templates }: { templates: BotStrategyTemplate[] }) {
  return (
    <>
      <h2>Стратегии</h2>
      {templates.length === 0 ? (
        <div className="fa-empty">Стратегии не загружены</div>
      ) : (
        templates.map((strategy) => (
          <div className="fa-strategy-card" key={strategy.key}>
            <div className="head">
              <span className="fa-ic-square lav" style={{ width: 28, height: 28, borderRadius: 9 }}>
                <SignalIcon name="chart" size={14} />
              </span>
              <h4>{strategy.name}</h4>
              <span className="fa-badge neutral">
                {strategy.kind === 'system' ? 'Системная' : 'Кастомная'}
              </span>
              <span className="fa-badge neutral" style={{ marginLeft: 'auto' }}>
                {strategy.paramFields.length} параметров
              </span>
            </div>
            <p>{strategy.description}</p>
            {strategy.paramFields.length > 0 ? (
              <div className="fa-param-grid">
                {strategy.paramFields.slice(0, 5).map((field) => (
                  <div key={field.key}>
                    {field.label}
                    <b>{formatStrategyParamValue(field, strategy.defaultParams[field.key])}</b>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="fa-small fa-muted" style={{ marginTop: 8 }}>
              • {strategy.guide}
            </div>
            {strategy.bestFor ? (
              <div className="fa-small fa-muted" style={{ marginTop: 4 }}>
                • Когда лучше использовать: {strategy.bestFor}
              </div>
            ) : null}
            {strategy.risks ? (
              <div className="fa-inline-note" style={{ marginTop: 8 }}>
                <SignalIcon name="info" size={14} />
                <span>Риски: {strategy.risks}</span>
              </div>
            ) : null}
          </div>
        ))
      )}
      <div style={{ marginTop: 12 }}>
        <SignalNote>
          Стратегии — реестр из кода только для чтения. Запуск доступен в Trading → Песочница и
          Trading → Роботы (paper).
        </SignalNote>
      </div>
    </>
  );
}
