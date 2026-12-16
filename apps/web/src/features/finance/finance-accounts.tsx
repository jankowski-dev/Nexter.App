import { Button } from '@/components/ui/button';
import { InfoHint } from '@/components/ui/card';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { useQuery } from '@tanstack/react-query';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceFxRate,
} from '@nexter/contracts';
import { fetchFinanceSummary } from '@/lib/api';
import { pluralizeRu } from '@/lib/format';
import { categoryColorHex } from './category-colors';
import { FinanceIcon, accountKindIcon } from './finance-icons';
import { FinanceInfoLine } from './finance-ui';
import { accountKindLabels, financeMoney } from './finance-view-model';

export type FinanceAccountsSection = 'accounts' | 'categories';

function formatRate(value: string): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(number);
}

function accountTone(account: FinanceAccountWithBalance): string {
  if (account.kind === 'credit') return 'rose';
  if (account.currency !== 'BYN') return 'violet';
  if (account.kind === 'investment') return 'green';
  if (account.kind === 'cash') return 'amber';
  return 'sky';
}

export function FinanceAccounts({
  section,
  onSectionChange,
  accounts,
  categories,
  fxRates,
  dashboardAccountIds,
  dashboardReady,
  onNewAccount,
  onEditAccount,
  onArchiveAccount,
  onNewCredit,
  onNewCategory,
  onEditCategory,
  onArchiveCategory,
  onToggleDashboard,
}: {
  section: FinanceAccountsSection;
  onSectionChange: (section: FinanceAccountsSection) => void;
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  fxRates: FinanceFxRate[];
  dashboardAccountIds: string[];
  dashboardReady: boolean;
  onNewAccount: () => void;
  onEditAccount: (account: FinanceAccountWithBalance) => void;
  onArchiveAccount: (account: FinanceAccountWithBalance) => void;
  onNewCredit: () => void;
  onNewCategory: (kind: FinanceCategoryKind) => void;
  onEditCategory: (category: FinanceCategory) => void;
  onArchiveCategory: (category: FinanceCategory) => void;
  onToggleDashboard: (account: FinanceAccountWithBalance, enabled: boolean) => void;
}) {
  const usage = useQuery({
    queryKey: ['finance-summary', 'usage-all'],
    queryFn: () => fetchFinanceSummary({ all: true, months: 1 }),
  });
  const usageByCategory = new Map(
    (usage.data?.categories ?? []).map((item) => [item.categoryId, item]),
  );
  const isCategories = section === 'categories';
  const visibleCategories = categories.filter((category) => category.kind !== 'transfer');
  const expenseCategories = visibleCategories.filter((category) => category.kind === 'expense');
  const incomeCategories = visibleCategories.filter((category) => category.kind === 'income');
  const assetsBase = usage.data?.assetsBase;
  const liabilitiesBase = usage.data?.liabilitiesBase;
  const netWorthBase = usage.data?.netWorthBase;
  const currencyAccountsBase = accounts
    .filter(
      (account) => !account.archivedAt && account.kind !== 'credit' && account.currency !== 'BYN',
    )
    .reduce((sum, account) => sum + Math.max(0, Number(account.balanceBase)), 0);

  return (
    <div className="stack">
      <div className="toolbar">
        <FilterTabs
          value={section}
          onChange={onSectionChange}
          ariaLabel="Счета и категории"
          options={[
            {
              value: 'accounts',
              label: 'Счета',
              count: accounts.length,
              icon: <FinanceIcon name="wallet" className="h-4 w-4" />,
              testId: 'finance-accounts-tab',
            },
            {
              value: 'categories',
              label: 'Категории',
              count: expenseCategories.length + incomeCategories.length,
              icon: <FinanceIcon name="folder" className="h-4 w-4" />,
              testId: 'finance-categories-tab',
            },
          ]}
        />
        <div className="toolbar-right">
          {isCategories ? (
            <Button className="h-9 px-3 text-xs" onClick={() => onNewCategory('expense')}>
              <FinanceIcon name="plus" className="h-4 w-4" /> Новая категория
            </Button>
          ) : (
            <>
              <Button variant="secondary" className="h-9 px-3 text-xs" onClick={onNewCredit}>
                <FinanceIcon name="credit" className="h-4 w-4" /> Получить кредит
              </Button>
              <Button className="h-9 px-3 text-xs" onClick={onNewAccount}>
                <FinanceIcon name="plus" className="h-4 w-4" /> Новый счёт
              </Button>
            </>
          )}
        </div>
      </div>

      {isCategories ? (
        <div className="categories-grid">
          {(
            [
              ['expense', 'Расходы', expenseCategories, 'rose', 'arrowUp'],
              ['income', 'Доходы', incomeCategories, 'green', 'arrowDown'],
            ] as const
          ).map(([kind, title, rows, tone, icon]) => {
            const total = rows.reduce(
              (sum, item) => sum + Number(usageByCategory.get(item.id)?.amountBase ?? 0),
              0,
            );
            return (
              <article className="card category-manage-card" key={kind}>
                <div className="card-head">
                  <div className="card-title-wrap">
                    <span className={`icon-tile ${tone}`}>
                      <FinanceIcon name={icon} />
                    </span>
                    <div>
                      <h2 className="card-title inline-flex items-center gap-1.5">
                        {title}
                        <InfoHint text="Категории для операций." />
                      </h2>
                      <div className="card-sub">
                        {rows.length}{' '}
                        {pluralizeRu(rows.length, 'категория', 'категории', 'категорий')} ·{' '}
                        {financeMoney(total, 'BYN')} за всё время
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    onClick={() => onNewCategory(kind)}
                  >
                    + Категория
                  </Button>
                </div>
                {rows.length === 0 ? (
                  <div className="empty-state">Категорий пока нет.</div>
                ) : (
                  <div>
                    {rows.map((category) => {
                      const use = usageByCategory.get(category.id);
                      const hex =
                        categoryColorHex[category.color ?? 'default'] ?? categoryColorHex.default;
                      const count = use?.count ?? 0;
                      return (
                        <div
                          key={category.id}
                          className="category-manage-row"
                          style={category.archivedAt ? { opacity: 0.55 } : undefined}
                        >
                          <span className="category-dot" style={{ ['--dot-color' as string]: hex }}>
                            <i />
                          </span>
                          <span className="category-manage-name">
                            {category.name}
                            {category.archivedAt ? (
                              <span className="chip" style={{ marginLeft: 6 }}>
                                Архив
                              </span>
                            ) : null}
                          </span>
                          <span className="category-manage-meta">
                            {count} {pluralizeRu(count, 'операция', 'операции', 'операций')} ·{' '}
                            {financeMoney(use?.amountBase ?? '0.00', 'BYN')}
                          </span>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="row-action"
                              aria-label="Изменить"
                              title="Изменить"
                              onClick={() => onEditCategory(category)}
                            >
                              <FinanceIcon name="pencil" className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              className="row-action danger"
                              aria-label={category.archivedAt ? 'Вернуть' : 'В архив'}
                              title={category.archivedAt ? 'Вернуть' : 'В архив'}
                              onClick={() => onArchiveCategory(category)}
                            >
                              <FinanceIcon
                                name={category.archivedAt ? 'repeat' : 'archive'}
                                className="h-4 w-4"
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <>
          <section className="card accounts-summary" aria-label="Итоги по счетам">
            <div className="sum-item">
              <span>Активы</span>
              <b className="pos">
                {assetsBase === undefined ? '—' : financeMoney(assetsBase, 'BYN')}
              </b>
            </div>
            <div className="sum-item">
              <span>Обязательства</span>
              <b className="neg">
                {liabilitiesBase === undefined ? '—' : financeMoney(liabilitiesBase, 'BYN')}
              </b>
            </div>
            <div className="sum-item">
              <span>Чистый капитал</span>
              <b>{netWorthBase === undefined ? '—' : financeMoney(netWorthBase, 'BYN')}</b>
            </div>
            <div className="sum-item">
              <span>Валютные счета</span>
              <b>{financeMoney(currencyAccountsBase, 'BYN')}</b>
            </div>
          </section>

          <div className="account-cards-grid">
            {accounts.map((account) => {
              const isDash = dashboardAccountIds.includes(account.id);
              const tone = accountTone(account);
              const negative = Number(account.balanceBase) < 0 || account.kind === 'credit';
              return (
                <article
                  key={account.id}
                  className="card account-card"
                  style={account.archivedAt ? { opacity: 0.62 } : undefined}
                >
                  <div className="account-card-head">
                    <div className="account-card-title">
                      <span className={`icon-tile ${tone}`}>
                        <FinanceIcon
                          name={accountKindIcon[account.kind] ?? 'wallet'}
                          className="h-4 w-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <b>{account.name}</b>
                        <small>
                          {accountKindLabels[account.kind]} · {account.currency}
                          {account.currency !== 'BYN' ? ` · ${formatRate(account.fxRate)} BYN` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="row-action"
                        aria-label={`Изменить счёт ${account.name}`}
                        title="Изменить"
                        onClick={() => onEditAccount(account)}
                      >
                        <FinanceIcon name="pencil" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="row-action danger"
                        aria-label={
                          account.archivedAt
                            ? `Вернуть счёт ${account.name}`
                            : `Архивировать счёт ${account.name}`
                        }
                        title={account.archivedAt ? 'Вернуть' : 'В архив'}
                        onClick={() => onArchiveAccount(account)}
                      >
                        <FinanceIcon
                          name={account.archivedAt ? 'repeat' : 'archive'}
                          className="h-4 w-4"
                        />
                      </button>
                    </div>
                  </div>
                  <div className={`account-card-balance ${negative ? 'negative' : ''}`}>
                    {financeMoney(account.balance, account.currency)}
                  </div>
                  <div className="account-card-base">
                    {account.currency === 'BYN'
                      ? negative
                        ? 'Обязательство · BYN'
                        : 'Баланс в BYN'
                      : `≈ ${financeMoney(account.balanceBase, 'BYN')} по курсу ${formatRate(account.fxRate)}`}
                  </div>
                  <div className="account-card-footer">
                    <span>
                      {account.kind === 'credit'
                        ? 'Кредитный счёт'
                        : account.currency === 'BYN'
                          ? 'Рублёвый счёт'
                          : 'Валютный счёт'}
                    </span>
                    {account.archivedAt ? (
                      <span className="chip">Архив</span>
                    ) : (
                      <button
                        type="button"
                        className={isDash ? 'chip violet' : 'chip'}
                        style={{ border: 0, cursor: 'pointer' }}
                        disabled={!dashboardReady}
                        aria-label={
                          isDash
                            ? `Убрать счёт ${account.name} с дашборда`
                            : `Показать счёт ${account.name} на дашборде`
                        }
                        title={
                          isDash
                            ? 'Показывается на дашборде — нажмите, чтобы убрать'
                            : 'Не показывается на дашборде — нажмите, чтобы добавить'
                        }
                        onClick={() => onToggleDashboard(account, !isDash)}
                      >
                        {isDash ? (
                          <>
                            <FinanceIcon name="grid" className="h-3 w-3" /> На дашборде
                          </>
                        ) : (
                          'Не на дашборде'
                        )}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            <button type="button" className="account-add-card" onClick={onNewAccount}>
              <FinanceIcon name="plus" className="h-5 w-5" />
              Добавить счёт
            </button>
          </div>

          <FinanceInfoLine>
            Кредитный счёт — обязательство: его отрицательный баланс уменьшает чистый капитал.
            Погашение кредита уменьшает долг и учитывается в расходах периода.
            {fxRates.length > 0
              ? ' Курсы НБРБ и ручные курсы настраиваются в Настройках → Финансы и курсы.'
              : ''}
            {usage.data ? ` Активы и капитал показаны в BYN.` : ''}
          </FinanceInfoLine>
        </>
      )}

      {!isCategories && accounts.length === 0 ? (
        <div className="card empty-state">
          <p>Счетов пока нет. Добавьте первый счёт, чтобы видеть балансы и капитал.</p>
        </div>
      ) : null}
    </div>
  );
}
