import { NavIcon } from '@/components/nav-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { ChevronLeftIcon, RefreshIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { OmIcon } from '@/components/ui/om-icons';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { useEffect, useMemo, useState } from 'react';
import type { SandboxCoverage, SandboxToken } from '@nexter/contracts';
import {
  useCreateSandboxToken,
  useRefreshSandboxToken,
  useSandboxCoverage,
  useSandboxTokenCandidates,
  useSandboxTokens,
  useUpdateSandboxToken,
} from './sandbox-hooks';
import { sandboxTokenCandidatePayload } from './sandbox-token-candidates';
import {
  sandboxChainLabels,
  sandboxCoverageBadge,
  sandboxCoverageLabels,
} from './sandbox-token-list';
import {
  SandboxV2Notice,
  SandboxV2Progress,
  SandboxV2TokenMonogram,
  type SandboxV2Tone,
} from './sandbox-v2-ui';

type TokenFilter = 'all' | 'enabled' | 'attention';

function tokenAttention(token: SandboxToken, coverage: SandboxCoverage | undefined): boolean {
  if (!token.enabled) return true;
  // Coverage is unknown while the request is pending or failed: do not flag every token.
  if (!coverage) return false;
  return coverage.status !== 'ok' || coverage.gaps > 0 || coverage.stale || coverage.synthetic;
}

function coverageTone(coverage: SandboxCoverage | undefined): SandboxV2Tone {
  if (!coverage) return 'neutral';
  if (coverage.status === 'missing' || coverage.gaps > 0) return 'danger';
  if (coverage.status === 'partial' || coverage.stale || coverage.synthetic) return 'warning';
  return 'success';
}

function chainLabel(chain: string): string {
  return (sandboxChainLabels as Record<string, string>)[chain] ?? chain.toUpperCase();
}

export function SandboxV2Tokens({
  onBack,
  fromWizard = false,
}: {
  onBack: () => void;
  fromWizard?: boolean;
}) {
  const tokens = useSandboxTokens(true);
  const coverage = useSandboxCoverage(true);
  const candidates = useSandboxTokenCandidates(true);
  const createToken = useCreateSandboxToken();
  const updateToken = useUpdateSandboxToken();
  const refreshToken = useRefreshSandboxToken();

  const [selectedKey, setSelectedKey] = useState('');
  const [filter, setFilter] = useState<TokenFilter>('all');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ text: string; tone: 'status' | 'error' } | null>(null);

  useAutoDismissNotice(notice?.tone === 'status' ? notice.text : null, () => setNotice(null), 8000);

  const tokenList = tokens.data?.tokens ?? [];
  const candidateList = candidates.data?.candidates ?? [];
  const coverageByKey = useMemo(
    () => new Map((coverage.data?.tokens ?? []).map((entry) => [entry.tokenKey, entry])),
    [coverage.data],
  );

  useEffect(() => {
    if (selectedKey) return;
    const first =
      candidateList.find(
        (item) => item.eligible && !tokenList.some((token) => token.tokenKey === item.tokenKey),
      ) ?? candidateList.find((item) => item.eligible);
    if (first) setSelectedKey(first.tokenKey);
  }, [selectedKey, candidateList, tokenList]);

  const selected = candidateList.find((item) => item.tokenKey === selectedKey) ?? null;
  const selectedInUniverse = selected
    ? tokenList.some((token) => token.tokenKey === selected.tokenKey)
    : false;

  const counts = {
    all: tokenList.length,
    enabled: tokenList.filter((token) => token.enabled).length,
    attention: tokenList.filter((token) => tokenAttention(token, coverageByKey.get(token.tokenKey)))
      .length,
  };

  const query = search.trim().toLowerCase();
  const filtered = tokenList.filter((token) => {
    if (filter === 'enabled' && !token.enabled) return false;
    if (filter === 'attention' && !tokenAttention(token, coverageByKey.get(token.tokenKey))) {
      return false;
    }
    if (!query) return true;
    const cov = coverageByKey.get(token.tokenKey);
    const haystack = [
      token.symbol,
      token.name,
      token.tokenKey,
      token.chain,
      token.chain ? chainLabel(token.chain) : '',
      cov ? sandboxCoverageLabels[cov.status] : '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  async function addToken(): Promise<void> {
    if (!selected) {
      setNotice({ text: 'Выберите токен из «Избранного».', tone: 'error' });
      return;
    }
    if (!selected.eligible) {
      setNotice({ text: selected.reason ?? 'Токен не подходит для песочницы.', tone: 'error' });
      return;
    }
    setNotice(null);
    try {
      await createToken.mutateAsync(sandboxTokenCandidatePayload(selected));
      setSelectedKey('');
      setNotice({
        text: 'Токен добавлен из «Избранного». Он сразу доступен в настройках запуска.',
        tone: 'status',
      });
    } catch (error) {
      setNotice({ text: toRussianError(error, 'Не удалось добавить токен'), tone: 'error' });
    }
  }

  async function toggleToken(token: SandboxToken, enabled: boolean): Promise<void> {
    setNotice(null);
    try {
      await updateToken.mutateAsync({ tokenId: token.id, body: { enabled } });
      setNotice({
        text: enabled ? `${token.symbol} включён.` : `${token.symbol} отключён.`,
        tone: 'status',
      });
    } catch (error) {
      setNotice({ text: toRussianError(error, 'Не удалось изменить токен'), tone: 'error' });
    }
  }

  async function refresh(token: SandboxToken): Promise<void> {
    setNotice(null);
    try {
      const result = await refreshToken.mutateAsync(token.id);
      setNotice({
        text: `Загружено свечей: ${result.fetched}. Покрытие: ${sandboxCoverageLabels[result.coverage.status].toLowerCase()}.`,
        tone: 'status',
      });
    } catch (error) {
      setNotice({
        text: toRussianError(error, 'Не удалось обновить историю токена'),
        tone: 'error',
      });
    }
  }

  const togglingId = updateToken.isPending ? (updateToken.variables?.tokenId ?? null) : null;
  const refreshingId = refreshToken.isPending ? (refreshToken.variables ?? null) : null;

  return (
    <div className="sandbox-v2 sandbox-v2--tokens">
      <div className="sandbox-v2-subpage-head">
        <div className="sandbox-v2-subpage-title">
          <Button variant="ghost" className="sandbox-v2-back-btn" onClick={onBack}>
            <ChevronLeftIcon className="h-4 w-4" />
            {fromWizard ? 'К эксперименту' : 'Журнал'}
          </Button>
          <span className="sandbox-v2-breadcrumb-sep">/</span>
          <div>
            <h2 className="sandbox-v2-heading">Токены и покрытие истории</h2>
            <p className="sandbox-v2-heading-sub">
              Только токены из «Избранного» с сетью и контрактом · 1h свечи · прогрев 180 дней (4
              320 баров) · виртуальные деньги
            </p>
          </div>
        </div>
        <div className="sandbox-v2-head-actions">
          <Badge tone="info">{tokenList.length} в вселенной</Badge>
          <Badge tone="neutral">1h</Badge>
        </div>
      </div>

      <div className="sandbox-v2-tokens-grid">
        <div className="sandbox-v2-tokens-side">
          <Card className="sandbox-v2-side-card">
            <div className="sandbox-v2-card-head-row">
              <div>
                <CardTitle>Добавить из «Избранного»</CardTitle>
                <CardDescription className="mt-1">
                  Список берётся из группы «Избранное». Без контракта добавление заблокировано.
                </CardDescription>
              </div>
              <Badge tone="info">watchlist</Badge>
            </div>

            {candidates.isPending ? (
              <div className="sandbox-v2-skeleton mt-3" aria-label="Загрузка" />
            ) : candidates.isError ? (
              <div className="mt-3">
                <SandboxV2Notice tone="danger">
                  {toRussianError(candidates.error, 'Не удалось загрузить «Избранное»')}
                </SandboxV2Notice>
              </div>
            ) : candidateList.length === 0 ? (
              <p className="sandbox-v2-help mt-3">
                В «Избранном» пока нет токенов. Добавьте токен в базу и группу «Избранное».
              </p>
            ) : (
              <div className="sandbox-v2-add-form">
                <label className="sandbox-v2-field">
                  <span className="sandbox-v2-field-label">Кандидат</span>
                  <Select
                    aria-label="Токен из «Избранного»"
                    value={selectedKey}
                    onChange={(event) => setSelectedKey(event.target.value)}
                  >
                    <option value="">Выберите токен</option>
                    {candidateList.map((candidate) => (
                      <option
                        key={candidate.tokenKey}
                        value={candidate.tokenKey}
                        disabled={!candidate.eligible}
                      >
                        {candidate.symbol} · {chainLabel(candidate.chain)} · {candidate.name}
                        {candidate.eligible ? '' : ` — ${candidate.reason ?? 'не подходит'}`}
                      </option>
                    ))}
                  </Select>
                </label>
                {selected && !selected.eligible ? (
                  <SandboxV2Notice tone="warning">
                    {selected.reason ?? 'Токен не подходит для песочницы.'}
                  </SandboxV2Notice>
                ) : null}
                {selected && selected.eligible && selectedInUniverse ? (
                  <SandboxV2Notice tone="neutral">
                    {selected.symbol} уже в песочнице — можно включить его в списке справа.
                  </SandboxV2Notice>
                ) : null}
                {selected && selected.eligible && !selectedInUniverse ? (
                  <div className="sandbox-v2-token-preview">
                    <SandboxV2TokenMonogram symbol={selected.symbol} size="sm" />
                    <span>
                      <b>{selected.symbol}</b> · {chainLabel(selected.chain)} · после добавления
                      появится в настройках запуска.
                    </span>
                  </div>
                ) : null}
                <Button
                  className="sandbox-v2-add-btn"
                  onClick={() => void addToken()}
                  disabled={
                    createToken.isPending || !selected || !selected.eligible || selectedInUniverse
                  }
                >
                  {createToken.isPending
                    ? 'Добавляю…'
                    : selectedInUniverse
                      ? 'Уже в песочнице'
                      : 'Добавить токен'}
                </Button>
              </div>
            )}
          </Card>

          <Card className="sandbox-v2-side-card">
            <CardTitle>Как работает покрытие</CardTitle>
            <p className="sandbox-v2-help mt-2">
              Для прогона нужен непрерывный ряд 1h. Прогрев — 180 дней до окна оценки. Если истории
              меньше, доступно сокращённое окно (подтверждается при запуске). Пропуски внутри окна
              блокируют запуск.
            </p>
          </Card>
        </div>

        <Card className="sandbox-v2-tokens-main">
          <div className="sandbox-v2-card-head-row">
            <div>
              <CardTitle>Вселенная песочницы</CardTitle>
              <CardDescription className="mt-1">
                Включённые токены доступны в конструкторе запуска
              </CardDescription>
            </div>
            <Badge tone="neutral">{tokenList.length}</Badge>
          </div>

          <div className="sandbox-v2-tokens-toolbar">
            <FilterTabs
              value={filter}
              onChange={setFilter}
              ariaLabel="Фильтр токенов песочницы"
              options={[
                {
                  value: 'all',
                  label: 'Все',
                  count: counts.all,
                  icon: <NavIcon name="watchlist" className="h-4 w-4" />,
                  testId: 'sandbox-v2-token-filter-all',
                },
                {
                  value: 'enabled',
                  label: 'Включённые',
                  count: counts.enabled,
                  icon: <NavIcon name="sandbox" className="h-4 w-4" />,
                  testId: 'sandbox-v2-token-filter-enabled',
                },
                {
                  value: 'attention',
                  label: 'Требуют внимания',
                  count: counts.attention,
                  icon: <OmIcon name="alert" className="h-4 w-4" />,
                  testId: 'sandbox-v2-token-filter-attention',
                },
              ]}
            />
            <Input
              type="search"
              className="sandbox-v2-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Поиск токена"
              aria-label="Поиск по вселенной"
            />
          </div>

          {notice ? (
            <div className="sandbox-v2-inline-notice-wrap">
              <SandboxV2Notice tone={notice.tone === 'error' ? 'danger' : 'neutral'}>
                {notice.text}
              </SandboxV2Notice>
            </div>
          ) : null}

          {tokens.isPending ? (
            <LoadingRows rows={4} />
          ) : tokens.isError ? (
            <ErrorState
              message={toRussianError(tokens.error, 'Не удалось загрузить токены песочницы')}
              onRetry={() => void tokens.refetch()}
            />
          ) : tokenList.length === 0 ? (
            <div className="sandbox-v2-empty-inline">
              <CardTitle>В песочнице пока нет токенов</CardTitle>
              <CardDescription>
                Добавьте первый токен из «Избранного» формой слева — он появится в конструкторе
                запуска.
              </CardDescription>
            </div>
          ) : filtered.length === 0 ? (
            <div className="sandbox-v2-empty-inline">
              <CardTitle>Токенов не найдено</CardTitle>
              <CardDescription>Измените фильтр или поисковый запрос.</CardDescription>
            </div>
          ) : (
            <div className="sandbox-v2-token-list">
              {filtered.map((token) => {
                const cov = coverageByKey.get(token.tokenKey);
                const badge = sandboxCoverageBadge(cov);
                const percent = cov ? Math.min(100, (cov.available / cov.required) * 100) : 0;
                const toggling = togglingId === token.id;
                const refreshing = refreshingId === token.id;
                const hasGaps = Boolean(cov && cov.gaps > 0);
                return (
                  <div
                    key={token.id}
                    className={`sandbox-v2-token-row ${token.enabled ? '' : 'is-disabled'}`}
                    data-testid={`sandbox-v2-token-${token.symbol}`}
                  >
                    <div className="sandbox-v2-token-row-top">
                      <div className="sandbox-v2-token-identity">
                        <SandboxV2TokenMonogram symbol={token.symbol} size="lg" />
                        <div className="sandbox-v2-token-name-wrap">
                          <div className="sandbox-v2-token-name-line">
                            <b>{token.symbol}</b>
                            <span>{token.name}</span>
                            <Badge tone="neutral">{chainLabel(token.chain)}</Badge>
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </div>
                          <code className="sandbox-v2-token-key">{token.tokenKey}</code>
                        </div>
                      </div>
                      <div className="sandbox-v2-token-actions">
                        <span className="sandbox-v2-token-switch">
                          <Switch
                            checked={token.enabled}
                            disabled={toggling}
                            label={`${token.enabled ? 'Отключить' : 'Включить'} ${token.symbol}`}
                            onChange={(checked) => void toggleToken(token, checked)}
                          />
                          <span>{token.enabled ? 'Включён' : 'Отключён'}</span>
                        </span>
                        <Button
                          variant="secondary"
                          disabled={refreshing}
                          onClick={() => void refresh(token)}
                        >
                          <RefreshIcon className="h-4 w-4" />
                          {refreshing ? 'Обновляю…' : 'Обновить'}
                        </Button>
                      </div>
                    </div>

                    <div className="sandbox-v2-token-row-bottom">
                      <div className="sandbox-v2-token-coverage">
                        <div className="sandbox-v2-token-coverage-line">
                          <span>
                            Свечей 1h: {cov ? `${cov.available} из ${cov.required}` : '—'}
                          </span>
                          <span>последняя: {formatDateTime(cov?.lastOpenTime ?? null)}</span>
                        </div>
                        <SandboxV2Progress percent={percent} tone={coverageTone(cov)} />
                      </div>
                      <div className="sandbox-v2-token-flags">
                        {hasGaps && cov ? <Badge tone="warning">пропуски {cov.gaps}</Badge> : null}
                        {cov?.synthetic ? <Badge tone="warning">synthetic</Badge> : null}
                        {cov?.stale ? <Badge tone="warning">stale</Badge> : null}
                        {cov?.status === 'partial' ? (
                          <Badge tone="warning">частичное окно</Badge>
                        ) : null}
                        {cov?.status === 'missing' ? (
                          <Badge tone="danger">нет истории</Badge>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {coverage.isError ? (
            <div className="mt-3">
              <SandboxV2Notice tone="warning">
                {toRussianError(coverage.error, 'Не удалось проверить покрытие истории')}
              </SandboxV2Notice>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
