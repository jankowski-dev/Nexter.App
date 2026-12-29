import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionSummary } from '@nexter/contracts';
import type { SettingsV3GroupId } from '../settings-model';
import { AccessSectionView } from './access-section';
import { DataSectionView } from './data-section';
import { FinanceSectionView } from './finance-section';

const allOpen = (...groups: SettingsV3GroupId[]) => new Set(groups);
const noop = () => undefined;

const financeAccounts = Array.from({ length: 6 }, (_, index) => ({
  id: `account-${index + 1}`,
  name: ['USD-счёт', 'BYN-счёт', 'Кошелёк BSC', 'Кошелёк Ethereum', 'Наличные BYN', 'Кредитка BYN'][
    index
  ]!,
  meta: [
    'Внешний · USD',
    'Внешний · BYN',
    'Кошелёк · BSC',
    'Кошелёк · Ethereum',
    'Наличные · BYN',
    'Кредитная карта · BYN',
  ][index]!,
  icon: 'globe' as const,
  includeInCapital: index < 5,
  dashboard: index < 4,
}));

const sessions: SessionSummary[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    ip: '127.0.0.1',
    userAgent: 'Chrome · это устройство',
    createdAt: '2026-01-01T10:00:00.000Z',
    lastSeenAt: '2026-01-02T10:00:00.000Z',
    expiresAt: '2026-02-01T10:00:00.000Z',
    current: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    ip: '10.0.0.2',
    userAgent: 'iPhone 15 · Safari',
    createdAt: '2026-01-01T10:00:00.000Z',
    lastSeenAt: '2026-01-02T09:00:00.000Z',
    expiresAt: '2026-02-01T10:00:00.000Z',
    current: false,
  },
];

function renderAccess(hasPin: boolean): string {
  return renderToStaticMarkup(
    <AccessSectionView
      openGroups={allOpen('password', 'lock', 'sessions')}
      onToggleGroup={noop}
      hasPin={hasPin}
      idleMinutes={15}
      onIdleMinutesChange={noop}
      onOpenPinSetup={noop}
      onLock={noop}
      onRemovePin={noop}
      password={{
        current: '',
        next: '',
        pending: false,
        message: null,
        error: null,
        onCurrentChange: noop,
        onNextChange: noop,
        onSubmit: noop,
      }}
      recovery={{
        password: '',
        pending: false,
        error: null,
        codes: [],
        onPasswordChange: noop,
        onSubmit: noop,
      }}
      sessions={sessions}
      sessionsPending={false}
      sessionsError={null}
      onRetrySessions={noop}
      onRevokeSession={noop}
      revoking={false}
      revokeError={null}
    />,
  );
}

describe('Settings V3 sections C', () => {
  it('renders finance accounts as six rows with two switches and three rate rows', () => {
    const html = renderToStaticMarkup(
      <FinanceSectionView
        accounts={financeAccounts}
        onAccountToggle={noop}
        rates={[
          { currency: 'usd', code: 'USD', value: '2.9210' },
          { currency: 'eur', code: 'EUR', value: '3.1960' },
          { currency: 'cny', code: 'CNY', value: '0.4045' },
        ]}
        onRateChange={noop}
        openGroups={allOpen('capital', 'rates')}
        onToggleGroup={noop}
      />,
    );
    expect(html.match(/role="switch"/g)).toHaveLength(12);
    expect(html).toContain('Учитывать счёт «USD-счёт» в капитале');
    expect(html).toContain('Показывать счёт «USD-счёт» на Dashboard');
    expect(html).toContain('USD — BYN');
    expect(html).toContain('EUR — BYN');
    expect(html).toContain('CNY — BYN');
    expect(html).toContain('aria-label="Курс USD к BYN"');
    expect(html).not.toContain('<table');
    expect(html).not.toContain('role="table"');
    expect(html).not.toContain('fa-table');
    expect(html).not.toContain('НБРБ');
    expect(html).not.toContain('Обновить из НБРБ');
    expect(html).not.toContain('Сохранить курсы');
  });

  it('renders data export actions and the Notion import action', () => {
    const html = renderToStaticMarkup(
      <DataSectionView
        onExport={noop}
        exportPending={false}
        exportNotice={null}
        exportError={null}
        onOpenImport={noop}
        openGroups={allOpen('export', 'import')}
        onToggleGroup={noop}
      />,
    );
    expect(html).toContain('Открыть импорт из Notion');
    expect(html).toContain('CSV');
    expect(html).toContain('JSON');
    expect(html).toContain('aria-label="Скачать Транзакции в CSV"');
    expect(html).toContain('aria-label="Скачать Сделки в JSON"');
    expect(html).not.toContain('Счета и справочники');
    expect(html).not.toContain('lab-link-card');
  });

  it('renders access password forms, pin state and sessions without audit links', () => {
    const withoutPin = renderAccess(false);
    expect(withoutPin).toContain('Изменить пароль');
    expect(withoutPin).toContain('Сгенерировать новые коды');
    expect(withoutPin).toContain('Установить код');
    expect(withoutPin).not.toContain('Изменить код');
    expect(withoutPin).toContain('Текущая');
    expect(withoutPin).toContain('Отозвать');
    expect(withoutPin).toContain('Текущая сессия');
    expect(withoutPin).toContain('iPhone 15 · Safari');
    expect(withoutPin).not.toContain('Журнал аудита');
    expect(withoutPin).not.toContain('Двухфакторная');
    expect(withoutPin).not.toContain('Показать форму');
    expect(withoutPin).not.toContain('fa-badge');

    const withPin = renderAccess(true);
    expect(withPin).toContain('Изменить код');
    expect(withPin).toContain('Заблокировать');
    expect(withPin).toContain('Удалить код');
    expect(withPin).not.toContain('Установить код');
  });
});
