import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import type { Settings } from '@nexter/contracts';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { SignalSaveBar, SetRow, SignalSwitch } from './signal-settings-ui';
import { useSettings, useUpdateSettings } from './use-settings';

export function GeneralSettingsPage() {
  const settings = useSettings();

  if (settings.isPending) return <LoadingRows rows={4} />;
  if (settings.isError) {
    return (
      <ErrorState
        message={toRussianError(settings.error, 'Не удалось загрузить общие настройки')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  return <GeneralForm settings={settings.data} />;
}

function GeneralForm({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const [values, setValues] = useState({
    timezone: settings.timezone,
    includeGasInCostBasis: settings.includeGasInCostBasis,
  });

  const save = () =>
    update.mutate({
      timezone: values.timezone,
      includeGasInCostBasis: values.includeGasInCostBasis,
    });
  const error = update.isError
    ? toRussianError(update.error, 'Не удалось сохранить настройки')
    : null;

  return (
    <>
      <h2>Общие</h2>
      <SetRow
        title="Часовой пояс"
        desc="Например, Europe/Minsk. Влияет на границы месяцев, снимки капитала и время дайджеста ViberBot."
      >
        <input
          className="fa-input"
          style={{ width: 240 }}
          aria-label="Часовой пояс (IANA)"
          autoComplete="off"
          value={values.timezone}
          onChange={(event) =>
            setValues((current) => ({ ...current, timezone: event.target.value }))
          }
        />
      </SetRow>
      <SetRow
        title="Включать газ в стоимость покупки"
        desc="Применяется к новым сделкам; история не пересчитывается."
      >
        <SignalSwitch
          checked={values.includeGasInCostBasis}
          label="Включать газ в стоимость покупки"
          onChange={(checked) =>
            setValues((current) => ({ ...current, includeGasInCostBasis: checked }))
          }
        />
      </SetRow>
      <SetRow title="Базовая валюта" desc="Фиксированное правило продукта. Крипто-учёт — в USD.">
        <span className="fa-badge info">{settings.baseCurrency} / BYN</span>
      </SetRow>
      <SetRow
        title="Метод списания"
        desc="Фиксированное правило продукта — FIFO. Отчёты, PL и экспорт считаются в USD по FIFO."
      >
        <span className="fa-badge neutral">{settings.taxMethod.toUpperCase()}</span>
      </SetRow>
      <SignalSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={error}
        onSave={save}
        extra={
          <Link to="/settings/security" className="fa-btn">
            Безопасность
          </Link>
        }
      />
    </>
  );
}
