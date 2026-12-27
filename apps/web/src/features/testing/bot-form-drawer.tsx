import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CheckIcon, PencilIcon, SearchIcon } from '@/components/ui/icons';
import { OmIcon } from '@/components/ui/om-icons';
import { TokenIcon } from '@/components/token-icon';
import type {
  BotStrategyTemplate,
  BotSummary,
  WatchlistEntry,
  WatchlistGroup,
} from '@nexter/contracts';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { TokenGroupTabs } from '../watchlist/token-groups';
import { StrategyIcon } from '@/components/strategy-icon';
import { StrategyParamInputs } from '@/components/strategy-param-inputs';
import { paramsToForm } from '@/lib/strategy-params';
import { formatPrice, formatUsd, pluralizeRu } from '@/lib/format';

export type BotFormState = {
  name: string;
  strategyKey: string;
  strategyParams: Record<string, string>;
  tokenAssetIds: string[];
  budgetUsd: string;
  maxPositions: string;
  positionSizePct: string;
  feeBps: string;
  slippageBps: string;
  maxDailyLossPct: string;
  cooldownMinutes: string;
};

export type StaticProjection = {
  allocation: number;
  loss: number;
  profit: number;
  lossPct: number;
  profitPct: number;
} | null;

type PresetOption = { id: string; name: string };

export function BotFormDrawer({
  open,
  editingBot,
  form,
  setForm,
  templates,
  selectedTemplate,
  presetId,
  presetOptions,
  onPresetChange,
  groups,
  groupName,
  tokenGroupId,
  onTokenGroupChange,
  tokensInGroup,
  allTokens,
  tokenLoading,
  tokenError,
  onShowStrategy,
  staticProjection,
  error,
  saving,
  onSubmit,
  onClose,
}: {
  open: boolean;
  editingBot: BotSummary | null;
  form: BotFormState;
  setForm: Dispatch<SetStateAction<BotFormState>>;
  templates: readonly BotStrategyTemplate[];
  selectedTemplate: BotStrategyTemplate | undefined;
  presetId: string;
  presetOptions: readonly PresetOption[];
  onPresetChange: (id: string) => void;
  groups: readonly WatchlistGroup[];
  groupName: string | null;
  tokenGroupId: string | null;
  onTokenGroupChange: (id: string | null) => void;
  tokensInGroup: readonly WatchlistEntry[];
  allTokens: readonly WatchlistEntry[];
  tokenLoading: boolean;
  tokenError: string | null;
  onShowStrategy: (template: BotStrategyTemplate) => void;
  staticProjection: StaticProjection;
  error: string | null;
  saving: boolean;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const [tokenSearch, setTokenSearch] = useState('');

  useEffect(() => {
    if (open) setTokenSearch('');
  }, [open, editingBot?.id]);

  const query = tokenSearch.trim().toLowerCase();
  const filteredTokens = query
    ? tokensInGroup.filter((entry) =>
        `${entry.asset.symbol} ${entry.asset.name} ${entry.asset.chainCode}`
          .toLowerCase()
          .includes(query),
      )
    : tokensInGroup;

  const selectedEntries = form.tokenAssetIds
    .map((id) => allTokens.find((entry) => entry.asset.id === id))
    .filter((entry): entry is WatchlistEntry => Boolean(entry));

  const budgetNumber = Number(form.budgetUsd);
  const sizeNumber = Number(form.positionSizePct);
  const allocation =
    Number.isFinite(budgetNumber) &&
    Number.isFinite(sizeNumber) &&
    budgetNumber > 0 &&
    sizeNumber > 0
      ? ((budgetNumber * sizeNumber) / 100).toFixed(2)
      : null;
  const feeBpsNumber = Number(form.feeBps);
  const slippageBpsNumber = Number(form.slippageBps);
  const percent = (bps: number) =>
    `${(bps / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  const canShowCosts =
    Number.isFinite(feeBpsNumber) &&
    feeBpsNumber >= 0 &&
    Number.isFinite(slippageBpsNumber) &&
    slippageBpsNumber >= 0;

  const title = editingBot ? 'Настройки робота' : 'Новый робот';

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      size="lg"
      panelClassName="robot-sheet robot-edit-sheet"
      headerClassName="robot-sheet-header"
      bodyClassName="robot-sheet-body"
      footerClassName="robot-sheet-footer"
      headerStart={
        <div className="robot-sheet-head robot-sheet-head--edit">
          <div className="robot-sheet-head-row">
            <StrategyIcon
              icon={selectedTemplate?.icon ?? 'beaker'}
              className="robot-bot-avatar h-11 w-11"
            />
            <div className="robot-sheet-title-wrap">
              <div className="robot-sheet-title-line">
                <h2 className="robot-sheet-title">{title}</h2>
                {editingBot ? <Badge tone="info">{editingBot.name}</Badge> : null}
              </div>
              <div className="robot-sheet-meta">
                <span>
                  {editingBot
                    ? 'Изменения применятся после сохранения'
                    : 'Создание нового бумажного робота'}
                </span>
                <span>·</span>
                <span>стратегия «{selectedTemplate?.name ?? '—'}»</span>
              </div>
            </div>
          </div>
        </div>
      }
      footer={
        <div className="robot-foot">
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <div className="robot-foot-actions">
            <span className="robot-foot-hint">
              {editingBot
                ? 'Изменения применятся после сохранения'
                : 'Проверьте параметры перед созданием'}
            </span>
            <Button
              onClick={onSubmit}
              disabled={saving || !form.name.trim() || form.tokenAssetIds.length === 0}
            >
              <CheckIcon className="h-4 w-4" />
              {editingBot ? 'Сохранить изменения' : 'Создать'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="robot-form-stack">
        <Card className="robot-card robot-form-card">
          <div className="robot-form-card-head">
            <div>
              <h3 className="robot-card-title">Основное</h3>
              <p className="robot-card-sub">Название и стратегия робота</p>
            </div>
            {selectedTemplate ? <Badge tone="info">{selectedTemplate.name}</Badge> : null}
          </div>
          <div className="robot-form-grid robot-form-grid--2">
            <label className="robot-field">
              <span className="robot-field-label">Название</span>
              <span className="robot-field-control">
                <span className="robot-field-icon" aria-hidden="true">
                  <PencilIcon className="h-4 w-4" />
                </span>
                <Input
                  className="ui2-icon-input robot-input-with-icon"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Momentum BSC"
                />
              </span>
            </label>
            <label className="robot-field">
              <span className="robot-field-label">
                Стратегия <small>можно сменить</small>
              </span>
              <span className="robot-field-control">
                <span className="robot-field-icon" aria-hidden="true">
                  <OmIcon name="bolt" />
                </span>
                <Select
                  className="ui2-icon-select robot-select-with-icon"
                  value={form.strategyKey}
                  onChange={(event) => {
                    const template = templates.find((item) => item.key === event.target.value);
                    if (!template) return;
                    setForm((current) => ({
                      ...current,
                      strategyKey: template.key,
                      strategyParams: paramsToForm(template.defaultParams),
                    }));
                  }}
                >
                  {templates.map((template) => (
                    <option key={template.key} value={template.key}>
                      {template.name}
                    </option>
                  ))}
                </Select>
              </span>
            </label>
            {!editingBot ? (
              <label className="robot-field robot-field--wide">
                <span className="robot-field-label">
                  Пресет из песочницы <small>необязательно</small>
                </span>
                <Select value={presetId} onChange={(event) => onPresetChange(event.target.value)}>
                  <option value="">Без пресета</option>
                  {presetOptions.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </Select>
                <span className="robot-field-help">
                  Заполняет стратегию и параметры; их можно изменить до создания.
                </span>
              </label>
            ) : null}
          </div>
          {selectedTemplate?.key === 'static_limit' ? (
            <div className="robot-notice robot-notice--warning">
              Для «Статичного лимита» нужен ровно один токен. Цены покупки, стопа и тейка задаются в
              USD.
            </div>
          ) : null}
        </Card>

        <Card className="robot-card robot-form-card">
          <div className="robot-form-card-head">
            <div>
              <h3 className="robot-card-title">Токены</h3>
              <p className="robot-card-sub">
                {groupName
                  ? `Токены из группы «${groupName}»`
                  : 'Выберите группу и отметьте токены для робота'}
              </p>
            </div>
            <Badge tone="info">{form.tokenAssetIds.length} выбрано</Badge>
          </div>
          <div className="robot-token-tools">
            <label className="robot-token-search">
              <span className="robot-field-icon" aria-hidden="true">
                <SearchIcon className="h-4 w-4" />
              </span>
              <Input
                className="ui2-icon-input robot-input-with-icon"
                value={tokenSearch}
                onChange={(event) => setTokenSearch(event.target.value)}
                placeholder="Найти токен по тикеру или названию"
                aria-label="Поиск токена"
              />
            </label>
            <div className="robot-token-groups">
              <TokenGroupTabs
                groups={[...groups]}
                value={tokenGroupId}
                onChange={onTokenGroupChange}
                showAll={false}
              />
            </div>
          </div>
          {tokenLoading ? (
            <p className="robot-muted">Загрузка токенов…</p>
          ) : tokenError ? (
            <p className="robot-inline-error">{tokenError}</p>
          ) : filteredTokens.length === 0 ? (
            <p className="robot-muted">
              {query ? 'Токены по запросу не найдены.' : 'В этой группе нет токенов.'}
            </p>
          ) : (
            <div className="robot-token-grid">
              {filteredTokens.map((entry) => {
                const checked = form.tokenAssetIds.includes(entry.asset.id);
                return (
                  <button
                    key={entry.asset.id}
                    type="button"
                    aria-pressed={checked}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        tokenAssetIds: checked
                          ? current.tokenAssetIds.filter((id) => id !== entry.asset.id)
                          : [...current.tokenAssetIds, entry.asset.id],
                      }))
                    }
                    className={`robot-token-option ${checked ? 'is-selected' : ''}`}
                  >
                    <TokenIcon
                      logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
                      symbol={entry.asset.symbol}
                      className="h-7 w-7 text-[8px]"
                    />
                    <span className="robot-token-info">
                      <span className="robot-token-symbol">{entry.asset.symbol}</span>
                      <span className="robot-token-name">
                        {entry.asset.name} · {entry.asset.chainCode}
                      </span>
                    </span>
                    <span className="robot-token-check" aria-hidden="true">
                      <CheckIcon className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="robot-selected-strip">
            <span>
              {selectedEntries.length === 0 && form.tokenAssetIds.length === 0 ? (
                'Токены не выбраны'
              ) : (
                <>
                  Выбрано:{' '}
                  {selectedEntries.length > 0
                    ? selectedEntries.map((entry) => entry.asset.symbol).join(', ')
                    : '—'}
                  {selectedEntries.length < form.tokenAssetIds.length
                    ? ` +${form.tokenAssetIds.length - selectedEntries.length}`
                    : ''}
                </>
              )}
            </span>
            <span>
              <b>{form.tokenAssetIds.length}</b>{' '}
              {pluralizeRu(form.tokenAssetIds.length, 'токен', 'токена', 'токенов')}
            </span>
          </div>
        </Card>

        {selectedTemplate ? (
          <Card className="robot-card robot-form-card">
            <div className="robot-form-card-head">
              <div>
                <h3 className="robot-card-title">Стратегия · {selectedTemplate.name}</h3>
                <p className="robot-card-sub">{selectedTemplate.description}</p>
              </div>
              <button
                type="button"
                className="robot-link-chip"
                onClick={() => onShowStrategy(selectedTemplate)}
              >
                Что это?
              </button>
            </div>
            <StrategyParamInputs
              template={selectedTemplate}
              values={form.strategyParams}
              onChange={(key, value) =>
                setForm((current) => ({
                  ...current,
                  strategyParams: { ...current.strategyParams, [key]: value },
                }))
              }
              variant="sheet"
            />
            {staticProjection ? (
              <div className="robot-projection">
                <div className="robot-projection-label">Расчёт одной позиции</div>
                <div className="robot-projection-grid">
                  <span>
                    В позиции: <b>{formatUsd(staticProjection.allocation.toFixed(2))}</b>
                  </span>
                  <span className="text-negative">
                    Стоп: −{formatUsd(staticProjection.loss.toFixed(2))} (−
                    {staticProjection.lossPct.toFixed(2)}%)
                  </span>
                  <span className="text-positive">
                    Тейк: +{formatUsd(staticProjection.profit.toFixed(2))} (+
                    {staticProjection.profitPct.toFixed(2)}%)
                  </span>
                </div>
                <div className="robot-field-help">
                  Без комиссии и проскальзывания. Цена покупки —{' '}
                  {formatPrice(String(Number(form.strategyParams.buyPriceUsd)))}.
                </div>
              </div>
            ) : null}
          </Card>
        ) : null}

        <Card className="robot-card robot-form-card">
          <div className="robot-form-card-head">
            <div>
              <h3 className="robot-card-title">Риск и исполнение</h3>
              <p className="robot-card-sub">Бюджет, размер позиции, лимиты и издержки</p>
            </div>
            <Badge tone="neutral">Демо-режим</Badge>
          </div>
          <div className="robot-form-grid robot-form-grid--3">
            <label className="robot-field">
              <span className="robot-field-label">
                Бюджет, USD <small>{editingBot ? 'не изменить' : 'шаг $100'}</small>
              </span>
              <span className="robot-field-control">
                <span className="robot-field-icon" aria-hidden="true">
                  <OmIcon name="wallet" />
                </span>
                <Input
                  className="ui2-icon-input robot-input-with-icon"
                  aria-label="Бюджет, USD"
                  type="number"
                  min={100}
                  step={100}
                  value={form.budgetUsd}
                  onChange={(event) => setForm({ ...form, budgetUsd: event.target.value })}
                  disabled={Boolean(editingBot)}
                />
              </span>
              {editingBot ? (
                <span className="robot-field-help">Бюджет нельзя изменить после создания</span>
              ) : null}
            </label>
            <label className="robot-field">
              <span className="robot-field-label">Макс. позиций</span>
              <span className="robot-field-control">
                <Input
                  className="ui2-unit-input robot-input-with-unit"
                  type="number"
                  min={1}
                  max={20}
                  value={form.maxPositions}
                  onChange={(event) => setForm({ ...form, maxPositions: event.target.value })}
                />
                <span className="robot-field-unit">шт.</span>
              </span>
            </label>
            <label className="robot-field">
              <span className="robot-field-label">Размер позиции, %</span>
              <span className="robot-field-control">
                <Input
                  className="ui2-unit-input robot-input-with-unit"
                  type="number"
                  min={1}
                  max={100}
                  value={form.positionSizePct}
                  onChange={(event) => setForm({ ...form, positionSizePct: event.target.value })}
                />
                <span className="robot-field-unit">%</span>
              </span>
            </label>
            <label className="robot-field">
              <span className="robot-field-label">Дневной лимит убытка, %</span>
              <span className="robot-field-control">
                <Input
                  className="ui2-unit-input robot-input-with-unit"
                  type="number"
                  min={0}
                  max={100}
                  value={form.maxDailyLossPct}
                  onChange={(event) => setForm({ ...form, maxDailyLossPct: event.target.value })}
                />
                <span className="robot-field-unit">%</span>
              </span>
            </label>
            <label className="robot-field">
              <span className="robot-field-label">Пауза после сделки, мин</span>
              <span className="robot-field-control">
                <Input
                  className="ui2-unit-input robot-input-with-unit"
                  type="number"
                  min={0}
                  max={1440}
                  value={form.cooldownMinutes}
                  onChange={(event) => setForm({ ...form, cooldownMinutes: event.target.value })}
                />
                <span className="robot-field-unit">мин</span>
              </span>
            </label>
            <label className="robot-field">
              <span className="robot-field-label">Комиссия, bps</span>
              <span className="robot-field-control">
                <Input
                  className="ui2-unit-input robot-input-with-unit"
                  type="number"
                  min={0}
                  max={500}
                  value={form.feeBps}
                  onChange={(event) => setForm({ ...form, feeBps: event.target.value })}
                />
                <span className="robot-field-unit">bps</span>
              </span>
            </label>
            <label className="robot-field">
              <span className="robot-field-label">Проскальзывание, bps</span>
              <span className="robot-field-control">
                <Input
                  className="ui2-unit-input robot-input-with-unit"
                  type="number"
                  min={0}
                  max={500}
                  value={form.slippageBps}
                  onChange={(event) => setForm({ ...form, slippageBps: event.target.value })}
                />
                <span className="robot-field-unit">bps</span>
              </span>
            </label>
          </div>
          <div className="robot-summary-strip">
            {allocation ? (
              <span>
                Доля на позицию <b>{formatUsd(allocation)}</b>
              </span>
            ) : null}
            {canShowCosts ? (
              <span>
                Издержки{' '}
                <b>
                  {percent(feeBpsNumber)} + {percent(slippageBpsNumber)}
                </b>
              </span>
            ) : null}
            <span>
              Токенов <b>{form.tokenAssetIds.length}</b>
            </span>
          </div>
        </Card>

        {error ? (
          <div className="robot-notice robot-notice--danger" role="alert">
            {error}
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
