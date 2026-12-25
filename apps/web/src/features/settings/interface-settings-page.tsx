import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { LoadingRows } from '@/components/ui/states';
import { NumberField, SettingsCard, SettingsSaveBar } from './settings-form';
import { useSettings, useUpdateSettings } from './use-settings';
import { Select } from '@/components/ui/select';
import { ChainToggle } from '@/components/chain-toggle';
import { useAppLock } from '@/lib/app-lock';
import {
  DEFAULT_ACCENT_COLORS,
  idleLockOptions,
  readAccentColors,
  readIdleLockMinutes,
  readServerUiV2Enabled,
  readTheme,
  readUiVersion,
  subscribeUiPreference,
  writeAccentColors,
  writeIdleLockMinutes,
  writeTheme,
  writeUiVersion,
  type ThemePreference,
  type UiVersion,
} from '@/lib/ui-preferences';
import { useWallet } from '@/lib/wallet-context';
import { useEffect, useState } from 'react';
import { toRussianError } from '@/lib/error-messages';

function PollingSettingsCard() {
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

  if (settings.isPending || !values) {
    return (
      <Card>
        <CardTitle>Обновление данных</CardTitle>
        <div className="mt-4">
          <LoadingRows rows={3} />
        </div>
      </Card>
    );
  }

  const set = (key: keyof typeof values, value: string) =>
    setValues((current) => (current ? { ...current, [key]: value } : current));

  return (
    <SettingsCard
      title="Обновление данных"
      description="Как часто страницы запрашивают свежие данные. Слишком частые запросы создают нагрузку."
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <NumberField
          label="Дашборд"
          value={values.dashboardPollSeconds}
          onChange={(value) => set('dashboardPollSeconds', value)}
          min={5}
          max={300}
          suffix="сек"
        />
        <NumberField
          label="Портфель"
          value={values.portfolioPollSeconds}
          onChange={(value) => set('portfolioPollSeconds', value)}
          min={5}
          max={300}
          suffix="сек"
        />
        <NumberField
          label="Токены"
          value={values.watchlistPollSeconds}
          onChange={(value) => set('watchlistPollSeconds', value)}
          min={5}
          max={600}
          suffix="сек"
        />
        <NumberField
          label="Статистика"
          value={values.reportsPollSeconds}
          onChange={(value) => set('reportsPollSeconds', value)}
          min={5}
          max={600}
          suffix="сек"
        />
        <NumberField
          label="Уведомления"
          value={values.notificationsPollSeconds}
          onChange={(value) => set('notificationsPollSeconds', value)}
          min={5}
          max={600}
          suffix="сек"
        />
      </div>
      <SettingsSaveBar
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
    </SettingsCard>
  );
}

export function InterfaceSettingsPage() {
  const appLock = useAppLock();
  const wallet = useWallet();
  const settings = useSettings();
  const [theme, setTheme] = useState<ThemePreference>(() => readTheme());
  const [uiVersion, setUiVersion] = useState<UiVersion>(() => readUiVersion());
  const [idleMinutes, setIdleMinutes] = useState(() => readIdleLockMinutes());
  const [accentColors, setAccentColors] = useState(() => readAccentColors());
  const [colorsSaved, setColorsSaved] = useState(false);

  useEffect(() => subscribeUiPreference('nexter-theme', () => setTheme(readTheme())), []);
  useEffect(
    () => subscribeUiPreference('nexter-ui-version', () => setUiVersion(readUiVersion())),
    [],
  );
  useEffect(
    () =>
      subscribeUiPreference('nexter-idle-lock-minutes', () =>
        setIdleMinutes(readIdleLockMinutes()),
      ),
    [],
  );
  useEffect(
    () => subscribeUiPreference('nexter-positive-color', () => setAccentColors(readAccentColors())),
    [],
  );

  const serverUiV2Enabled = (settings.data?.uiV2Enabled ?? true) && readServerUiV2Enabled();
  const uiV2Active = uiVersion === 'v2' && serverUiV2Enabled;

  const signalTheme = theme !== 'studio';
  const effectiveUiV2 = signalTheme ? true : uiV2Active;

  function changeTheme(next: ThemePreference) {
    writeTheme(next);
    if (next === 'studio') {
      writeUiVersion('legacy');
      setUiVersion('legacy');
    }
    setTheme(next);
  }

  function toggleUiV2() {
    if (!serverUiV2Enabled) return;
    const next: UiVersion = uiV2Active ? 'legacy' : 'v2';
    writeUiVersion(next);
    setUiVersion(next);
  }

  function changeIdleMinutes(next: number) {
    writeIdleLockMinutes(next);
    setIdleMinutes(next);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Интерфейс и поведение"
        subtitle="Оформление, блокировка по неактивности и сеть кошелька. Эти параметры хранятся в этом браузере."
      />

      <Card>
        <CardTitle hint="Тема применяется сразу и запоминается на этом устройстве.">
          Внешний вид
        </CardTitle>
        <div className="sig-theme-options mt-4 flex flex-wrap gap-2">
          <Button
            className="sig-theme-tile"
            data-theme-option="signal"
            variant={theme === 'signal' ? 'primary' : 'secondary'}
            onClick={() => changeTheme('signal')}
            aria-pressed={theme === 'signal'}
          >
            Signal
          </Button>
          <Button
            className="sig-theme-tile"
            data-theme-option="signal-dark"
            variant={theme === 'signal-dark' ? 'primary' : 'secondary'}
            onClick={() => changeTheme('signal-dark')}
            aria-pressed={theme === 'signal-dark'}
          >
            Signal Dark
          </Button>
          <Button
            className="sig-theme-tile"
            data-theme-option="studio"
            variant={theme === 'studio' ? 'primary' : 'secondary'}
            onClick={() => changeTheme('studio')}
            aria-pressed={theme === 'studio'}
          >
            Студия
          </Button>
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Signal — основное оформление Nexter, светлая тема по умолчанию.
        </p>
        <p className="mt-1 text-xs text-zinc-500">Signal Dark — тёмная версия Signal.</p>
        <p className="mt-1 text-xs text-zinc-500">
          Студия — прежнее экспериментальное оформление меню, шапки и Workspace.
        </p>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle hint="UI 2.0 — дизайн-система Nexter. Signal всегда работает на UI 2.0; переключатель включает этот слой в Студии.">
            UI 2.0
          </CardTitle>
          <Badge
            tone={
              !signalTheme && !serverUiV2Enabled ? 'warning' : effectiveUiV2 ? 'success' : 'neutral'
            }
          >
            {!signalTheme && !serverUiV2Enabled
              ? 'Недоступен'
              : effectiveUiV2
                ? 'Включён'
                : 'Выключен'}
          </Badge>
        </div>
        <p className="mt-3 text-sm text-zinc-600">
          {signalTheme
            ? 'Signal всегда работает на UI 2.0. Переключатель действует только для Студии.'
            : 'UI 2.0 включает новый слой токенов и оформление разделов. В Signal он включён всегда.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {signalTheme ? (
            <span className="text-xs text-zinc-500">
              Чтобы управлять слоем UI 2.0, выберите тему «Студия».
            </span>
          ) : (
            <>
              <Button
                variant={uiV2Active ? 'secondary' : 'primary'}
                onClick={toggleUiV2}
                disabled={!serverUiV2Enabled}
                aria-pressed={uiV2Active}
              >
                {uiV2Active ? 'Выключить UI 2.0' : 'Включить UI 2.0'}
              </Button>
              {!serverUiV2Enabled ? (
                <span className="text-xs text-zinc-500">UI 2.0 отключён на сервере</span>
              ) : uiV2Active ? (
                <span className="text-xs text-zinc-500">Откат — выключите переключатель.</span>
              ) : (
                <span className="text-xs text-zinc-500">Выбор запоминается в этом браузере.</span>
              )}
            </>
          )}
        </div>
      </Card>

      <Card>
        <CardTitle hint="Позитив и негатив используются для чисел, шкал и акцентных кнопок. Настройка хранится в этом браузере.">
          Акцентные цвета
        </CardTitle>
        <div className="mt-4 flex flex-wrap gap-6">
          <label className="flex items-center gap-3 text-sm text-zinc-600">
            <input
              type="color"
              aria-label="Позитивный цвет"
              value={accentColors.positive}
              onChange={(event) => {
                setAccentColors((current) => ({ ...current, positive: event.target.value }));
                setColorsSaved(false);
              }}
              className="h-10 w-14 cursor-pointer rounded-xl border border-zinc-200 bg-white p-1"
            />
            <span>
              Позитив
              <span className="ml-2 font-mono text-xs text-zinc-400">{accentColors.positive}</span>
            </span>
          </label>
          <label className="flex items-center gap-3 text-sm text-zinc-600">
            <input
              type="color"
              aria-label="Негативный цвет"
              value={accentColors.negative}
              onChange={(event) => {
                setAccentColors((current) => ({ ...current, negative: event.target.value }));
                setColorsSaved(false);
              }}
              className="h-10 w-14 cursor-pointer rounded-xl border border-zinc-200 bg-white p-1"
            />
            <span>
              Негатив
              <span className="ml-2 font-mono text-xs text-zinc-400">{accentColors.negative}</span>
            </span>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            onClick={() => {
              writeAccentColors(accentColors);
              setColorsSaved(true);
            }}
          >
            Сохранить цвета
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setAccentColors({ ...DEFAULT_ACCENT_COLORS });
              writeAccentColors({ ...DEFAULT_ACCENT_COLORS });
              setColorsSaved(true);
            }}
          >
            Сбросить
          </Button>
          {colorsSaved ? <span className="text-xs text-zinc-500">Сохранено</span> : null}
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle hint="Если в приложении нет активности, экран блокируется и просит 6-значный код. Работает только при установленном коде.">
            Блокировка по неактивности
          </CardTitle>
          <Badge tone={appLock.hasPin ? 'success' : 'neutral'}>
            {appLock.hasPin ? 'Код установлен' : 'Код не установлен'}
          </Badge>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,320px)_1fr] md:items-end">
          <label className="block text-sm text-zinc-600">
            Блокировать через
            <Select
              className="mt-1"
              value={String(idleMinutes)}
              onChange={(event) => changeIdleMinutes(Number(event.target.value))}
              aria-label="Таймаут автоблокировки"
              disabled={!appLock.hasPin}
            >
              {idleLockOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant={appLock.hasPin ? 'secondary' : 'primary'} onClick={appLock.openSetup}>
              {appLock.hasPin ? 'Изменить код' : 'Установить код'}
            </Button>
            {appLock.hasPin ? (
              <Button variant="secondary" onClick={appLock.lock}>
                Заблокировать сейчас
              </Button>
            ) : null}
          </div>
        </div>
        <p className="mt-3 text-xs text-zinc-500">Быстрая блокировка с клавиатуры: Shift+L.</p>
        {!appLock.hasPin ? (
          <p className="mt-1 text-xs text-zinc-500">
            Сначала установите код — без него автоматическая блокировка не включается.
          </p>
        ) : null}
      </Card>

      <PollingSettingsCard />

      <Card>
        <CardTitle hint="Выбирает сеть для WalletConnect, on-chain свапов и ручных операций. Портфель, сделки и токены показывают все сети.">
          Сеть кошелька
        </CardTitle>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ChainToggle value={wallet.chain} onChange={wallet.selectChain} />
          <span className="text-xs text-zinc-500">
            {wallet.connected
              ? 'Кошелёк подключён: смена сети переключит сеть в кошельке.'
              : 'Кошелёк не подключён: сеть запомнится для следующего подключения.'}
          </span>
        </div>
      </Card>
    </div>
  );
}
