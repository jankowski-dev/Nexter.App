import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toRussianError } from '@/lib/error-messages';
import { useSettingsV3Finance } from '@/features/settings/settings-v3-data';
import type { FinanceAccountKind } from '@nexter/contracts';
import { useRef, useState } from 'react';
import {
  useSettingsV3,
  useSettingsV3SaveAction,
  useSettingsV3SectionDraft,
} from '../settings-context';
import {
  buildFinanceSaveRequest,
  type FinanceDraft,
  type FinanceDraftCurrency,
} from '../settings-payloads';
import { normalizeFinanceDraft } from '../settings-drafts';
import type { SettingsV3GroupId, SettingsV3IconName } from '../settings-model';
import { SettingsV3Icon } from '../settings-icons';
import {
  SettingsV3Band,
  SettingsV3Error,
  SettingsV3Field,
  SettingsV3Loading,
  settingsV3RowClass,
} from '../settings-ui';
import { groupOf } from './section-helpers';

const ACCOUNT_KIND_LABELS: Record<FinanceAccountKind, string> = {
  cash: 'Наличные',
  card: 'Карта',
  bank: 'Банк',
  savings: 'Сбережения',
  investment: 'Инвестиции',
  credit: 'Кредит',
};

const RATE_ROWS: ReadonlyArray<{ currency: FinanceDraftCurrency; code: 'USD' | 'EUR' | 'CNY' }> = [
  { currency: 'usd', code: 'USD' },
  { currency: 'eur', code: 'EUR' },
  { currency: 'cny', code: 'CNY' },
];

/** Trim noisy DB scale (e.g. 2.92100000 -> 2.9210) without losing significant precision. */
function formatServerRate(rate: string): string {
  if (!/^\d+\.\d+$/.test(rate)) return rate;
  const dot = rate.indexOf('.');
  const fraction = rate.slice(dot + 1);
  let trimmed = fraction.replace(/0+$/, '');
  const minDigits = fraction.length >= 4 ? 4 : 2;
  if (trimmed.length < minDigits) trimmed = trimmed.padEnd(minDigits, '0');
  return `${rate.slice(0, dot)}.${trimmed}`;
}

function accountIcon(kind: FinanceAccountKind, currency: string): SettingsV3IconName {
  if (kind === 'credit') return 'accounts';
  if (kind === 'cash') return 'banknote';
  if (currency !== 'BYN') return 'globe';
  return 'wallet';
}

export interface FinanceAccountRow {
  id: string;
  name: string;
  meta: string;
  icon: SettingsV3IconName;
  includeInCapital: boolean;
  dashboard: boolean;
}

export interface FinanceRateRow {
  currency: FinanceDraftCurrency;
  code: 'USD' | 'EUR' | 'CNY';
  value: string;
}

export interface FinanceSectionViewProps {
  accounts: readonly FinanceAccountRow[];
  onAccountToggle: (id: string, field: 'includeInCapital' | 'dashboard', value: boolean) => void;
  rates: readonly FinanceRateRow[];
  onRateChange: (currency: FinanceDraftCurrency, value: string) => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

export function FinanceSectionView({
  accounts,
  onAccountToggle,
  rates,
  onRateChange,
  openGroups,
  onToggleGroup,
}: FinanceSectionViewProps) {
  const capitalGroup = groupOf('finance', 'capital');
  const ratesGroup = groupOf('finance', 'rates');

  return (
    <>
      <SettingsV3Band
        group={capitalGroup}
        open={openGroups.has('capital')}
        onToggle={() => onToggleGroup('capital')}
      >
        {accounts.length === 0 ? (
          <div className="sl-v3-empty">Счетов нет</div>
        ) : (
          <div className="sl-v3-fields sl-v3-accounts">
            {accounts.map((account, index) => (
              <SettingsV3Field
                key={account.id}
                label={
                  <span className="sl-v3-account-label">
                    <span className="sl-v3-account-ico">
                      <SettingsV3Icon name={account.icon} size={14} />
                    </span>
                    <span>{account.name}</span>
                  </span>
                }
                help={account.meta}
                className={settingsV3RowClass(index, accounts.length, 'sl-v3-field--account')}
                controlClassName="sl-v3-account-ctl"
              >
                <span className="sl-v3-toggle-unit">
                  <span className="sl-v3-toggle-label">В капитале</span>
                  <Switch
                    checked={account.includeInCapital}
                    label={`Учитывать счёт «${account.name}» в капитале`}
                    onChange={(checked) => onAccountToggle(account.id, 'includeInCapital', checked)}
                  />
                </span>
                <span className="sl-v3-toggle-unit">
                  <span className="sl-v3-toggle-label">На Dashboard</span>
                  <Switch
                    checked={account.dashboard}
                    label={`Показывать счёт «${account.name}» на Dashboard`}
                    onChange={(checked) => onAccountToggle(account.id, 'dashboard', checked)}
                  />
                </span>
              </SettingsV3Field>
            ))}
          </div>
        )}
      </SettingsV3Band>

      <SettingsV3Band
        group={ratesGroup}
        open={openGroups.has('rates')}
        onToggle={() => onToggleGroup('rates')}
      >
        <div className="sl-v3-fields sl-v3-rates">
          {rates.map((rate, index) => (
            <SettingsV3Field
              key={rate.currency}
              label={`${rate.code} — BYN`}
              help="Курс для пересчёта; можно изменить вручную."
              className={settingsV3RowClass(index, rates.length, 'sl-v3-field--rate')}
              controlClassName="sl-v3-rate-ctl"
            >
              <Input
                className="ui-input sl-v3-rate-input"
                type="text"
                inputMode="decimal"
                aria-label={`Курс ${rate.code} к BYN`}
                value={rate.value}
                onChange={(event) => onRateChange(rate.currency, event.target.value)}
              />
              <span className="sl-v3-rate-suffix">BYN</span>
            </SettingsV3Field>
          ))}
        </div>
      </SettingsV3Band>
    </>
  );
}

export function FinanceSection() {
  const finance = useSettingsV3Finance();
  const { rates, accounts, dashboard, save } = finance;
  const { openGroups, toggleGroup } = useSettingsV3();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const ratesData = rates.data;
  const accountsData = accounts.data;
  const dashboardData = dashboard.data;
  const ready = Boolean(ratesData && accountsData && dashboardData);

  const activeAccounts = (accountsData?.accounts ?? []).filter((account) => !account.archivedAt);
  const serverRates = ratesData?.rates ?? [];
  const serverDashboardIds = dashboardData?.accountIds ?? [];
  const serverDashboardSet = new Set(serverDashboardIds);
  const normalizeServer = ready
    ? {
        accounts: activeAccounts.map((account) => ({
          id: account.id,
          includeInCapital: account.includeInCapital,
        })),
        dashboardAccountIds: serverDashboardIds,
        rates: serverRates,
      }
    : undefined;

  const { draft, patch, clear } = useSettingsV3SectionDraft<FinanceDraft>('finance', (current) =>
    normalizeFinanceDraft(current, normalizeServer),
  );

  const request = ready
    ? buildFinanceSaveRequest(
        {
          accounts: activeAccounts.map((account) => ({
            id: account.id,
            includeInCapital: account.includeInCapital,
          })),
          dashboardAccountIds: serverDashboardIds,
          rates: serverRates,
        },
        draft,
      )
    : null;
  const dirty = request !== null;
  const pending = saving || save.isPending;

  async function onSave(): Promise<void> {
    if (!ready || savingRef.current) return;
    const current = buildFinanceSaveRequest(
      {
        accounts: activeAccounts.map((account) => ({
          id: account.id,
          includeInCapital: account.includeInCapital,
        })),
        dashboardAccountIds: serverDashboardIds,
        rates: serverRates,
      },
      draft,
    );
    if (!current) return;
    savingRef.current = true;
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await save.mutateAsync(current);
      clear();
      setSaved(true);
    } catch (err) {
      setSaved(false);
      setError(toRussianError(err, 'Не удалось сохранить настройки финансов'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  useSettingsV3SaveAction('finance', { dirty, pending, saved, error, onSave });

  if (rates.isPending || accounts.isPending || dashboard.isPending) {
    return <SettingsV3Loading label="Загружаю настройки финансов…" />;
  }
  if (rates.isError || accounts.isError || dashboard.isError || !ready) {
    return (
      <SettingsV3Error
        message={toRussianError(
          rates.error ?? accounts.error ?? dashboard.error,
          'Не удалось загрузить настройки финансов',
        )}
        onRetry={() => {
          void rates.refetch();
          void accounts.refetch();
          void dashboard.refetch();
        }}
      />
    );
  }

  const accountRows: FinanceAccountRow[] = activeAccounts.map((account) => {
    const accountDraft = draft.accounts?.[account.id];
    return {
      id: account.id,
      name: account.name,
      meta: `${ACCOUNT_KIND_LABELS[account.kind]} · ${account.currency} · ${account.balance} ${account.currency}`,
      icon: accountIcon(account.kind, account.currency),
      includeInCapital: accountDraft?.includeInCapital ?? account.includeInCapital,
      dashboard: accountDraft?.dashboard ?? serverDashboardSet.has(account.id),
    };
  });

  const rateRows: FinanceRateRow[] = RATE_ROWS.map(({ currency, code }) => ({
    currency,
    code,
    value:
      draft.rates?.[currency] ??
      formatServerRate(serverRates.find((rate) => rate.currency === code)?.rate ?? ''),
  }));

  const editAccount = (id: string, field: 'includeInCapital' | 'dashboard', value: boolean) => {
    setSaved(false);
    setError(null);
    patch({
      accounts: {
        ...(draft.accounts ?? {}),
        [id]: { ...(draft.accounts?.[id] ?? {}), [field]: value },
      },
    });
  };

  const editRate = (currency: FinanceDraftCurrency, value: string) => {
    setSaved(false);
    setError(null);
    patch({ rates: { ...(draft.rates ?? {}), [currency]: value } });
  };

  return (
    <FinanceSectionView
      accounts={accountRows}
      onAccountToggle={editAccount}
      rates={rateRows}
      onRateChange={editRate}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
