import { ChainToggle } from '@/components/chain-toggle';
import { useDesign } from '@/designs/provider';
import { DesignSwitcher } from '@/designs/ui/design-picker';
import {
  DEFAULT_ACCENT_COLORS,
  SIGNAL_ACCENTS,
  SIGNAL_ACCENT_OPTIONS,
  SIGNAL_DENSITY_LABELS,
  SIGNAL_DENSITY_OPTIONS,
  readAccentColors,
  readSignalPreferences,
  readTheme,
  resetAppearance,
  subscribeSignalPreferences,
  subscribeUiPreference,
  writeAccentColors,
  writeSignalPreference,
  writeTheme,
  type SignalAccent,
  type SignalDensity,
  type SignalMotion,
  type SignalPreferences,
  type SignalToggle,
  type ThemePreference,
} from '@/lib/ui-preferences';
import { useWallet } from '@/lib/wallet-context';
import { useEffect, useState } from 'react';
import { toRussianError } from '@/lib/error-messages';
import { useSettings, useUpdateSettings } from './use-settings';
import {
  SetRow,
  SignalIcon,
  SignalLoading,
  SignalSaveBar,
  SignalSwitch,
} from './signal-settings-ui';

function SignalPollingRows() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const [values, setValues] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    if (!settings.data || values) return;
    setValues({
      dashboardPollSeconds: String(settings.data.dashboardPollSeconds),
      portfolioPollSeconds: String(settings.data.portfolioPollSeconds),
      watchlistPollSeconds: String(settings.data.watchlistPollSeconds),
      reportsPollSeconds: String(settings.data.reportsPollSeconds),
      notificationsPollSeconds: String(settings.data.notificationsPollSeconds),
    });
  }, [settings.data, values]);

  if (settings.isPending || !values) return <SignalLoading label="Загружаю интервалы…" />;
  if (settings.isError) {
    return (
      <div className="fa-inline-note warn" role="alert">
        <span>{toRussianError(settings.error, 'Не удалось загрузить интервалы обновления')}</span>
      </div>
    );
  }

  const rows: Array<{ key: keyof typeof values; label: string; hint: string }> = [
    {
      key: 'dashboardPollSeconds',
      label: 'Интервал дашборда',
      hint: 'Как часто обновляется сводка на Dashboard · 5–300 секунд',
    },
    {
      key: 'portfolioPollSeconds',
      label: 'Интервал портфеля',
      hint: 'Обновление текущих цен и стоимости портфеля · 5–300 секунд',
    },
    {
      key: 'watchlistPollSeconds',
      label: 'Интервал токенов',
      hint: 'Обновление списка токенов и котировок · 5–600 секунд',
    },
    {
      key: 'reportsPollSeconds',
      label: 'Интервал статистики',
      hint: 'Обновление отчётов и графиков · 5–600 секунд',
    },
    {
      key: 'notificationsPollSeconds',
      label: 'Интервал уведомлений',
      hint: 'Как часто проверяются новые уведомления · 5–600 секунд',
    },
  ];

  return (
    <>
      {rows.map((row) => (
        <SetRow key={row.key} title={row.label} desc={row.hint}>
          <input
            className="fa-input"
            style={{ width: 110 }}
            inputMode="numeric"
            aria-label={row.label}
            autoComplete="off"
            value={values[row.key]}
            onChange={(event) =>
              setValues((current) =>
                current ? { ...current, [row.key]: event.target.value } : current,
              )
            }
          />
          <span className="fa-small fa-muted">сек</span>
        </SetRow>
      ))}
      <SignalSaveBar
        pending={update.isPending}
        saved={update.isSuccess}
        error={
          update.isError ? toRussianError(update.error, 'Не удалось сохранить настройки') : null
        }
        onSave={() =>
          update.mutate({
            dashboardPollSeconds: Number(values.dashboardPollSeconds),
            portfolioPollSeconds: Number(values.portfolioPollSeconds),
            watchlistPollSeconds: Number(values.watchlistPollSeconds),
            reportsPollSeconds: Number(values.reportsPollSeconds),
            notificationsPollSeconds: Number(values.notificationsPollSeconds),
          })
        }
      />
    </>
  );
}

export interface SignalInterfacePreferencesProps {
  theme: ThemePreference;
  preferences: SignalPreferences;
  onDensityChange: (value: SignalDensity) => void;
  onAccentChange: (value: SignalAccent) => void;
  onTickerChange: (value: SignalToggle) => void;
  onLiveChange: (value: SignalToggle) => void;
  onMotionChange: (value: SignalMotion) => void;
  onReset: () => void;
}

export function SignalInterfacePreferences({
  theme,
  preferences,
  onDensityChange,
  onAccentChange,
  onTickerChange,
  onLiveChange,
  onMotionChange,
  onReset,
}: SignalInterfacePreferencesProps) {
  const densityLabel = SIGNAL_DENSITY_LABELS[preferences.density];
  const accent = SIGNAL_ACCENTS[preferences.accent];
  const themeLabel = theme === 'signal-dark' ? 'Тёмная' : 'Светлая';

  return (
    <>
      <SetRow title="Плотность" desc="Расстояние между строками, карточками и отступами страниц">
        <div className="fa-seg" role="group" aria-label="Плотность">
          {SIGNAL_DENSITY_OPTIONS.map((option) => {
            const active = preferences.density === option.value;
            return (
              <button
                key={option.value}
                type="button"
                className={active ? 'active' : undefined}
                aria-pressed={active}
                onClick={() => onDensityChange(option.value)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </SetRow>

      <SetRow title="Акцент" desc="Цвет главного действия, активных вкладок и фокус-рингов">
        <div className="fa-swatch-row">
          {SIGNAL_ACCENT_OPTIONS.map((option) => {
            const palette = SIGNAL_ACCENTS[option];
            const active = preferences.accent === option;
            return (
              <button
                key={option}
                type="button"
                className={`fa-swatch${active ? ' active' : ''}`}
                style={{ background: palette.base }}
                aria-label={`Акцент ${palette.label}`}
                aria-pressed={active}
                onClick={() => onAccentChange(option)}
              />
            );
          })}
          <span className="fa-small fa-muted">{accent.label}</span>
        </div>
      </SetRow>

      <SetRow title="Тикер в шапке" desc="Бегущая строка курсов криптовалют в верхней панели">
        <SignalSwitch
          checked={preferences.ticker === 'on'}
          onChange={(checked) => onTickerChange(checked ? 'on' : 'off')}
          label="Тикер в шапке"
        />
      </SetRow>

      <SetRow
        title="Автообновление котировок"
        desc="Автоматически обновлять котировки в тикере шапки"
      >
        <SignalSwitch
          checked={preferences.live === 'on'}
          onChange={(checked) => onLiveChange(checked ? 'on' : 'off')}
          label="Автообновление котировок"
        />
      </SetRow>

      <SetRow title="Уменьшить анимации" desc="Отключить переходы и анимации модалок и панелей">
        <SignalSwitch
          checked={preferences.motion === 'reduce'}
          onChange={(checked) => onMotionChange(checked ? 'reduce' : 'normal')}
          label="Уменьшить анимации"
        />
      </SetRow>

      <div className="fa-main-action-bar" style={{ marginTop: 12 }}>
        <button type="button" className="fa-btn" onClick={onReset}>
          <SignalIcon name="refresh" size={13} />
          Сбросить оформление
        </button>
        <span className="fa-small fa-muted">
          Текущая тема: {themeLabel} · плотность: {densityLabel}
        </span>
      </div>
    </>
  );
}

export function InterfaceSettingsPage() {
  const wallet = useWallet();
  const design = useDesign();
  const [theme, setTheme] = useState<ThemePreference>(() => readTheme());
  const [accentColors, setAccentColors] = useState(() => readAccentColors());
  const [signalPreferences, setSignalPreferences] = useState<SignalPreferences>(() =>
    readSignalPreferences(),
  );
  const [colorsSaved, setColorsSaved] = useState(false);

  useEffect(() => subscribeUiPreference('nexter-theme', () => setTheme(readTheme())), []);
  useEffect(
    () => subscribeUiPreference('nexter-positive-color', () => setAccentColors(readAccentColors())),
    [],
  );
  useEffect(
    () => subscribeSignalPreferences(() => setSignalPreferences(readSignalPreferences())),
    [],
  );

  function changeTheme(next: ThemePreference) {
    writeTheme(next);
    setTheme(next);
  }

  function resetInterfaceAppearance() {
    resetAppearance();
    setTheme(readTheme());
    setAccentColors(readAccentColors());
    setSignalPreferences(readSignalPreferences());
    setColorsSaved(true);
  }

  return (
    <>
      <h2>Интерфейс</h2>
      <SetRow
        noBorder
        title="Дизайн"
        desc="Оформление оболочки, навигации и страниц. Signal всегда остаётся запасным вариантом."
      >
        <DesignSwitcher />
      </SetRow>
      <SetRow
        title="Оформление"
        desc="Тема оболочки и поверхностей. Светлая — Signal Light, тёмная — Signal Dark."
      >
        <div className="fa-theme-row">
          <button
            type="button"
            className={`theme-tile fa-theme-tile${theme === 'signal' ? ' active' : ''}`}
            aria-label="Signal"
            aria-pressed={theme === 'signal'}
            onClick={() => changeTheme('signal')}
          >
            <span className="sw" style={{ background: '#f3f5f9' }}>
              <i
                style={{
                  position: 'absolute',
                  inset: '7px 9px',
                  background: '#fff',
                  borderRadius: 5,
                  display: 'block',
                }}
              />
              <i
                style={{
                  position: 'absolute',
                  left: 15,
                  top: 15,
                  width: 26,
                  height: 5,
                  background: '#1f4fff',
                  borderRadius: 2,
                  display: 'block',
                }}
              />
            </span>
            <b>Светлая</b>
            <small>{theme === 'signal' ? 'выбрана' : 'Signal Light'}</small>
          </button>
          <button
            type="button"
            className={`theme-tile fa-theme-tile${theme === 'signal-dark' ? ' active' : ''}`}
            aria-label="Signal Dark"
            aria-pressed={theme === 'signal-dark'}
            onClick={() => changeTheme('signal-dark')}
          >
            <span className="sw" style={{ background: '#0e1420' }}>
              <i
                style={{
                  position: 'absolute',
                  inset: '7px 9px',
                  background: '#1b2536',
                  borderRadius: 5,
                  display: 'block',
                }}
              />
              <i
                style={{
                  position: 'absolute',
                  left: 15,
                  top: 15,
                  width: 26,
                  height: 5,
                  background: '#5b7cff',
                  borderRadius: 2,
                  display: 'block',
                }}
              />
            </span>
            <b>Тёмная</b>
            <small>{theme === 'signal-dark' ? 'выбрана' : 'Signal Dark'}</small>
          </button>
        </div>
      </SetRow>

      {design.designId === 'signal' ? (
        <SignalInterfacePreferences
          theme={theme}
          preferences={signalPreferences}
          onDensityChange={(value) => writeSignalPreference('density', value)}
          onAccentChange={(value) => writeSignalPreference('accent', value)}
          onTickerChange={(value) => writeSignalPreference('ticker', value)}
          onLiveChange={(value) => writeSignalPreference('live', value)}
          onMotionChange={(value) => writeSignalPreference('motion', value)}
          onReset={resetInterfaceAppearance}
        />
      ) : design.module.Settings ? (
        <design.module.Settings />
      ) : null}

      <SetRow
        title="Акцентные цвета"
        desc="Позитив и негатив используются для чисел, шкал и акцентных кнопок. Настройка хранится в этом браузере."
      >
        <div className="fa-swatch-row">
          <input
            type="color"
            className="fa-swatch"
            aria-label="Позитивный цвет"
            value={accentColors.positive}
            style={{ background: accentColors.positive }}
            onChange={(event) => {
              setAccentColors((current) => ({ ...current, positive: event.target.value }));
              setColorsSaved(false);
            }}
          />
          <span className="fa-small fa-muted">позитив</span>
          <input
            type="color"
            className="fa-swatch"
            aria-label="Негативный цвет"
            value={accentColors.negative}
            style={{ background: accentColors.negative }}
            onChange={(event) => {
              setAccentColors((current) => ({ ...current, negative: event.target.value }));
              setColorsSaved(false);
            }}
          />
          <span className="fa-small fa-muted">негатив</span>
        </div>
        <button
          type="button"
          className="fa-btn primary sm"
          onClick={() => {
            writeAccentColors(accentColors);
            setColorsSaved(true);
          }}
        >
          Сохранить цвета
        </button>
        <button
          type="button"
          className="fa-btn sm"
          onClick={() => {
            setAccentColors({ ...DEFAULT_ACCENT_COLORS });
            writeAccentColors({ ...DEFAULT_ACCENT_COLORS });
            setColorsSaved(true);
          }}
        >
          Сбросить
        </button>
        {colorsSaved ? <span className="fa-small fa-muted">Сохранено</span> : null}
      </SetRow>

      <SetRow
        title="Сеть кошелька"
        desc="Выбирает сеть для WalletConnect, on-chain свапов и ручных операций."
      >
        <ChainToggle
          value={wallet.chain}
          onChange={wallet.selectChain}
          className="fa-btn sm"
          labelClassName=""
        />
      </SetRow>

      <SignalPollingRows />
    </>
  );
}
