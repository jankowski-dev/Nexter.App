import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import type { Settings } from '@nexter/contracts';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { NumberField, SettingsCard, SettingsPageShell, SettingsSaveBar } from './settings-form';
import { SetRow, SignalNote, SignalSaveBar } from './signal-settings-ui';
import { useSettings, useUpdateSettings } from './use-settings';

export function TradingSettingsPage() {
  const settings = useSettings();

  if (settings.isPending) return <LoadingRows rows={6} />;
  if (settings.isError) {
    return (
      <ErrorState
        message={toRussianError(settings.error, 'Не удалось загрузить настройки торговли')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  return <TradingForm settings={settings.data} />;
}

function TradingForm({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const signal = useSignalDesign();
  const [values, setValues] = useState({
    swapDefaultSlippageBps: String(settings.swapDefaultSlippageBps),
    swapMaxSlippageBps: String(settings.swapMaxSlippageBps),
    swapMaxPriceImpactBps: String(settings.swapMaxPriceImpactBps),
    swapMaxGasUsd: settings.swapMaxGasUsd,
    swapQuoteTtlSeconds: String(settings.swapQuoteTtlSeconds),
  });

  const set = (key: keyof typeof values, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  const save = () =>
    update.mutate({
      swapDefaultSlippageBps: Number(values.swapDefaultSlippageBps),
      swapMaxSlippageBps: Number(values.swapMaxSlippageBps),
      swapMaxPriceImpactBps: Number(values.swapMaxPriceImpactBps),
      swapMaxGasUsd: values.swapMaxGasUsd,
      swapQuoteTtlSeconds: Number(values.swapQuoteTtlSeconds),
    });
  const error = update.isError
    ? toRussianError(update.error, 'Не удалось сохранить настройки')
    : null;

  if (signal) {
    return (
      <>
        <h2>Trading</h2>
        <SetRow
          title="Проскальзывание по умолчанию"
          desc="Базовое отклонение цены при обмене · 10–200 bps (50 bps = 0.50%)"
        >
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label="Slippage по умолчанию"
            value={values.swapDefaultSlippageBps}
            onChange={(event) => set('swapDefaultSlippageBps', event.target.value)}
          />
          <span className="fa-small fa-muted">bps</span>
        </SetRow>
        <SetRow
          title="Максимальное проскальзывание"
          desc="50–500 bps. Не может быть меньше значения по умолчанию"
        >
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label="Максимальный slippage"
            value={values.swapMaxSlippageBps}
            onChange={(event) => set('swapMaxSlippageBps', event.target.value)}
          />
          <span className="fa-small fa-muted">bps</span>
        </SetRow>
        <SetRow
          title="Влияние на цену"
          desc="Максимальный price impact, 50–500 bps. Защита от плохих маршрутов"
        >
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label="Максимальный price impact"
            value={values.swapMaxPriceImpactBps}
            onChange={(event) => set('swapMaxPriceImpactBps', event.target.value)}
          />
          <span className="fa-small fa-muted">bps</span>
        </SetRow>
        <SetRow title="Максимальный газ" desc="1–50 USD. Своп дороже будет отклонён">
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="decimal"
            aria-label="Максимальный gas"
            value={values.swapMaxGasUsd}
            onChange={(event) => set('swapMaxGasUsd', event.target.value)}
          />
          <span className="fa-small fa-muted">$</span>
        </SetRow>
        <SetRow title="TTL котировки" desc="5–30 секунд. Сколько живёт quote до сборки">
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label="TTL котировки"
            value={values.swapQuoteTtlSeconds}
            onChange={(event) => set('swapQuoteTtlSeconds', event.target.value)}
          />
          <span className="fa-small fa-muted">сек</span>
        </SetRow>
        <SetRow title="Сети" desc="Доступные сети для обменов и кошельков">
          <span className="fa-badge pos">BSC · включена</span>
          <span className="fa-badge pos">Ethereum · включена</span>
        </SetRow>
        <SetRow
          title="Защита исполнения"
          desc="Порог step-up TOTP, router/executor/selector/wallet allowlists и флаги исполнения управляются только через env."
        >
          <span className="fa-badge neutral">Только чтение</span>
          <Link to="/settings/diagnostics" className="fa-btn sm">
            Диагностика
          </Link>
        </SetRow>

        <SignalSaveBar
          pending={update.isPending}
          saved={update.isSuccess}
          error={error}
          onSave={save}
          label="Сохранить настройки"
        />
        <div style={{ marginTop: 12 }}>
          <SignalNote>
            Paper-роботы и песочница не используют реальные деньги. Флаги исполнения и allowlists
            задаются в окружении сервера и показаны в «Диагностике».
          </SignalNote>
        </div>
      </>
    );
  }

  return (
    <SettingsPageShell
      title="Торговля и свопы"
      description="Параметры ончейн-исполнения. Флаги исполнения и allowlists остаются в диагностике и env."
    >
      <SettingsCard
        title="Проскальзывание и защита"
        description="Значения по умолчанию и верхние границы для KyberSwap."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Slippage по умолчанию"
            hint="10–200 bps. 50 bps = 0.50%."
            value={values.swapDefaultSlippageBps}
            onChange={(value) => set('swapDefaultSlippageBps', value)}
            min={10}
            max={200}
            suffix="bps"
          />
          <NumberField
            label="Максимальный slippage"
            hint="50–500 bps. Не может быть меньше значения по умолчанию."
            value={values.swapMaxSlippageBps}
            onChange={(value) => set('swapMaxSlippageBps', value)}
            min={50}
            max={500}
            suffix="bps"
          />
          <NumberField
            label="Максимальный price impact"
            hint="50–500 bps. Защита от плохих маршрутов; сервер может ограничить значение сверху."
            value={values.swapMaxPriceImpactBps}
            onChange={(value) => set('swapMaxPriceImpactBps', value)}
            min={50}
            max={500}
            suffix="bps"
          />
          <NumberField
            label="Максимальный gas"
            hint="1–50 USD. Своп дороже будет отклонён."
            value={values.swapMaxGasUsd}
            onChange={(value) => set('swapMaxGasUsd', value)}
            min={1}
            max={50}
            step={0.5}
            suffix="USD"
          />
          <NumberField
            label="TTL котировки"
            hint="5–30 секунд. Сколько живёт quote до сборки."
            value={values.swapQuoteTtlSeconds}
            onChange={(value) => set('swapQuoteTtlSeconds', value)}
            min={5}
            max={30}
            suffix="сек"
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Безопасность">
        <p className="text-sm text-zinc-600">
          Порог step-up TOTP, router/executor/selector/wallet allowlists и флаги исполнения
          управляются только через env и показаны read-only в «Диагностике». Это защита от
          случайного включения исполнения.
        </p>
      </SettingsCard>

      <SettingsSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={error}
        onSave={save}
      />
    </SettingsPageShell>
  );
}
