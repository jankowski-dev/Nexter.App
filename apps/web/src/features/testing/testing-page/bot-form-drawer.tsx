import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { BotStrategyTemplate, BotSummary, SandboxPreset } from '@nexter/contracts';
import { StrategyParamInputs } from '@/components/strategy-param-inputs';
import { TokenIcon } from '@/components/token-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toRussianError } from '@/lib/error-messages';
import { formatPrice, formatUsd } from '@/lib/format';
import { BotIcon } from '../bot-icon';
import type { BotFormState, BotTokenOption, StaticProjection } from './helpers';

export function BotFormDrawer({
  open,
  onClose,
  editingBot,
  botForm,
  setBotForm,
  presetId,
  onPresetChange,
  presets,
  templates,
  selectedTemplate,
  onChangeStrategy,
  iconUploading,
  botIconInputRef,
  onBotIconFile,
  onOpenStrategyDetail,
  staticProjection,
  robotGroup,
  tokenSearch,
  onTokenSearchChange,
  watchlistGroupsPending,
  watchlistPending,
  watchlistGroupsIsError,
  watchlistIsError,
  watchlistGroupsError,
  watchlistError,
  tokenOptions,
  visibleTokenEntries,
  botError,
  createPending,
  updatePending,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  editingBot: BotSummary | null;
  botForm: BotFormState;
  setBotForm: Dispatch<SetStateAction<BotFormState>>;
  presetId: string;
  onPresetChange: (value: string) => void;
  presets: SandboxPreset[];
  templates: BotStrategyTemplate[];
  selectedTemplate: BotStrategyTemplate | undefined;
  onChangeStrategy: (key: string) => void;
  iconUploading: boolean;
  botIconInputRef: RefObject<HTMLInputElement | null>;
  onBotIconFile: (file: File | undefined) => void;
  onOpenStrategyDetail: (template: BotStrategyTemplate) => void;
  staticProjection: StaticProjection;
  robotGroup: { name: string } | null;
  tokenSearch: string;
  onTokenSearchChange: (value: string) => void;
  watchlistGroupsPending: boolean;
  watchlistPending: boolean;
  watchlistGroupsIsError: boolean;
  watchlistIsError: boolean;
  watchlistGroupsError: unknown;
  watchlistError: unknown;
  tokenOptions: BotTokenOption[];
  visibleTokenEntries: BotTokenOption[];
  botError: string | null;
  createPending: boolean;
  updatePending: boolean;
  onSubmit: () => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={editingBot ? 'Настройки робота' : 'Новый робот'}
      description="Бумажный портфель. Реальные свопы не выполняются."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button
            onClick={onSubmit}
            disabled={
              createPending ||
              updatePending ||
              !botForm.name.trim() ||
              botForm.tokenAssetIds.length === 0
            }
          >
            {editingBot ? 'Сохранить' : 'Создать'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-zinc-600">
            Название
            <Input
              className="mt-1"
              value={botForm.name}
              onChange={(event) => setBotForm({ ...botForm, name: event.target.value })}
              placeholder="Momentum BSC"
            />
          </label>
          {!editingBot ? (
            <label className="block text-sm text-zinc-600">
              Пресет из песочницы
              <Select
                className="mt-1"
                value={presetId}
                onChange={(event) => onPresetChange(event.target.value)}
              >
                <option value="">Без пресета</option>
                {presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </Select>
              <span className="mt-1 block text-[11px] text-zinc-500">
                Заполняет стратегию и параметры; их можно изменить до создания.
              </span>
            </label>
          ) : null}

          <label className="block text-sm text-zinc-600">
            Стратегия
            <Select
              className="mt-1"
              value={botForm.strategyKey}
              onChange={(event) => onChangeStrategy(event.target.value)}
            >
              {templates.map((template) => (
                <option key={template.key} value={template.key}>
                  {template.name}
                </option>
              ))}
            </Select>
            {selectedTemplate ? (
              <p className="mt-1 text-[11px] leading-4 text-zinc-500">
                {selectedTemplate.description}
              </p>
            ) : null}
            {selectedTemplate?.key === 'static_limit' ? (
              <p className="mt-1 text-[11px] leading-4 text-amber-700">
                Для «Статичного лимита» нужен ровно один токен. Цены покупки, стопа и тейка задаются
                в USD.
              </p>
            ) : null}
          </label>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          <div className="flex flex-wrap items-center gap-3">
            <BotIcon
              icon={botForm.icon}
              strategyIcon={selectedTemplate?.icon ?? 'beaker'}
              className="h-12 w-12"
              alt=""
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-zinc-800">Иконка робота</div>
              <div className="text-xs text-zinc-500">
                По умолчанию используется иконка стратегии. Можно загрузить свою.
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-3 text-xs"
                onClick={() => botIconInputRef.current?.click()}
                disabled={iconUploading}
              >
                {iconUploading ? 'Загружаю…' : 'Загрузить иконку'}
              </Button>
              {botForm.icon ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-8 px-3 text-xs"
                  onClick={() => setBotForm((current) => ({ ...current, icon: null }))}
                >
                  Сбросить
                </Button>
              ) : null}
            </div>
          </div>
          <input
            ref={botIconInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Файл иконки робота"
            onChange={(event) => onBotIconFile(event.target.files?.[0])}
          />
        </div>
        <label className="block text-sm text-zinc-600">
          Описание
          <Textarea
            className="mt-1"
            value={botForm.description}
            onChange={(event) => setBotForm({ ...botForm, description: event.target.value })}
            placeholder="Что тестируем и на каком рынке"
          />
        </label>

        {selectedTemplate ? (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium text-zinc-800">
                Параметры стратегии · {selectedTemplate.name}
              </div>
              <button
                type="button"
                className="text-xs text-emerald-700 hover:underline"
                onClick={() => onOpenStrategyDetail(selectedTemplate)}
              >
                Что это за стратегия?
              </button>
            </div>
            <StrategyParamInputs
              template={selectedTemplate}
              values={botForm.strategyParams}
              onChange={(key, value) =>
                setBotForm((current) => ({
                  ...current,
                  strategyParams: { ...current.strategyParams, [key]: value },
                }))
              }
            />
            {staticProjection ? (
              <div className="mt-3 rounded-lg border border-zinc-200 bg-white px-3 py-2">
                <div className="text-[10px] font-medium uppercase tracking-wide text-zinc-400">
                  Расчёт одной позиции
                </div>
                <div className="mt-1 grid gap-1 text-xs sm:grid-cols-3">
                  <div className="text-zinc-600">
                    В позиции:{' '}
                    <span className="font-medium text-zinc-900">
                      {formatUsd(staticProjection.allocation.toFixed(2))}
                    </span>
                  </div>
                  <div className="text-red-700">
                    Стоп: −{formatUsd(staticProjection.loss.toFixed(2))} (−
                    {staticProjection.lossPct.toFixed(2)}%)
                  </div>
                  <div className="text-emerald-700">
                    Тейк: +{formatUsd(staticProjection.profit.toFixed(2))} (+
                    {staticProjection.profitPct.toFixed(2)}%)
                  </div>
                </div>
                <div className="mt-1 text-[11px] text-zinc-400">
                  Без комиссии и проскальзывания. Цена покупки —{' '}
                  {formatPrice(String(Number(botForm.strategyParams.buyPriceUsd)))}.
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-zinc-600">
              Токены из группы «{robotGroup?.name ?? 'Избранное'}»
            </div>
            <div className="text-xs text-zinc-500">Выбрано: {botForm.tokenAssetIds.length}</div>
          </div>
          <Input
            className="mt-2"
            value={tokenSearch}
            onChange={(event) => onTokenSearchChange(event.target.value)}
            placeholder="Поиск: символ, название или сеть"
            aria-label="Поиск токена"
          />
          <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 p-2">
            {watchlistGroupsPending || watchlistPending ? (
              <p className="text-xs text-zinc-500">Загрузка токенов…</p>
            ) : watchlistGroupsIsError || watchlistIsError ? (
              <p className="text-xs text-red-700">
                {toRussianError(
                  watchlistError ?? watchlistGroupsError,
                  'Не удалось загрузить Базу токенов',
                )}
              </p>
            ) : tokenOptions.length === 0 ? (
              <p className="text-xs text-zinc-500">
                В группе «{robotGroup?.name ?? 'Избранное'}» нет активных токенов.
              </p>
            ) : visibleTokenEntries.length === 0 ? (
              <p className="text-xs text-zinc-500">Ничего не найдено.</p>
            ) : (
              visibleTokenEntries.map((entry) => {
                const checked = botForm.tokenAssetIds.includes(entry.assetId);
                return (
                  <label
                    key={entry.assetId}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-zinc-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setBotForm((current) => ({
                          ...current,
                          tokenAssetIds: checked
                            ? current.tokenAssetIds.filter((id) => id !== entry.assetId)
                            : [...current.tokenAssetIds, entry.assetId],
                        }))
                      }
                    />
                    <TokenIcon
                      logoUrl={entry.logoUrl}
                      symbol={entry.symbol}
                      className="h-5 w-5 text-[9px]"
                    />
                    <span className="font-medium">{entry.symbol}</span>
                    <span className="truncate text-xs text-zinc-500">{entry.name}</span>
                    {entry.outsideGroup ? <Badge tone="warning">вне группы</Badge> : null}
                    <span className="ml-auto shrink-0 text-xs text-zinc-400">
                      {entry.chainCode}
                    </span>
                  </label>
                );
              })
            )}
          </div>
          <p className="mt-1 text-[11px] leading-4 text-zinc-500">
            Если у токена есть открытая позиция, после удаления из робота она останется до закрытия,
            но новые позиции по нему открываться не будут.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-sm text-zinc-600">
            Бюджет, USD
            <Input
              className="mt-1"
              type="number"
              min={100}
              step={100}
              value={botForm.budgetUsd}
              onChange={(event) => setBotForm({ ...botForm, budgetUsd: event.target.value })}
              disabled={Boolean(editingBot)}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Макс. позиций
            <Input
              className="mt-1"
              type="number"
              min={1}
              max={20}
              value={botForm.maxPositions}
              onChange={(event) => setBotForm({ ...botForm, maxPositions: event.target.value })}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Размер позиции, %
            <Input
              className="mt-1"
              type="number"
              min={1}
              max={100}
              value={botForm.positionSizePct}
              onChange={(event) => setBotForm({ ...botForm, positionSizePct: event.target.value })}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Пауза после сделки, мин
            <Input
              className="mt-1"
              type="number"
              min={0}
              max={1440}
              value={botForm.cooldownMinutes}
              onChange={(event) => setBotForm({ ...botForm, cooldownMinutes: event.target.value })}
            />
            <p className="mt-1 text-[11px] leading-4 text-zinc-500">
              Не даёт докупать токен чаще указанного времени. Продажи не блокирует.
            </p>
          </label>
          <label className="block text-sm text-zinc-600">
            Комиссия, bps
            <Input
              className="mt-1"
              type="number"
              min={0}
              max={500}
              value={botForm.feeBps}
              onChange={(event) => setBotForm({ ...botForm, feeBps: event.target.value })}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Проскальзывание, bps
            <Input
              className="mt-1"
              type="number"
              min={0}
              max={500}
              value={botForm.slippageBps}
              onChange={(event) => setBotForm({ ...botForm, slippageBps: event.target.value })}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Дневной лимит убытка, %
            <Input
              className="mt-1"
              type="number"
              min={0}
              max={100}
              value={botForm.maxDailyLossPct}
              onChange={(event) => setBotForm({ ...botForm, maxDailyLossPct: event.target.value })}
            />
          </label>
        </div>
        {botError ? <p className="text-sm text-red-700">{botError}</p> : null}
      </div>
    </Drawer>
  );
}
