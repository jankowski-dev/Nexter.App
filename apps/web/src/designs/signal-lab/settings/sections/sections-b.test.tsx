import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SettingsV3GroupId } from '../settings-model';
import { AiSectionView } from './ai-section';
import { NotificationsSectionView } from './notifications-section';
import { TradingSectionView } from './trading-section';

const allOpen = (...groups: SettingsV3GroupId[]) => new Set(groups);
const noop = () => undefined;

describe('Settings V3 sections B', () => {
  it('renders trading bands with custom selects, segmented and no native controls', () => {
    const html = renderToStaticMarkup(
      <TradingSectionView
        settingsValues={{
          swapDefaultSlippageBps: '50',
          swapMaxSlippageBps: '200',
          swapMaxPriceImpactBps: '300',
          swapMaxGasUsd: '5.00',
          swapQuoteTtlSeconds: '15',
          marketQuoteIntervalSeconds: '60',
          marketCoinGeckoIntervalSeconds: '600',
          marketMinLiquidityUsd: '25000.00',
          chartDefaultDays: '90',
          chartHistoryRefreshHours: '24',
          botTickIntervalSeconds: '60',
          botQuoteMaxAgeSeconds: '300',
          botDefaultBudgetUsd: '1000.00',
          botDefaultMaxPositions: '5',
          botDefaultPositionSizePct: '20',
          botDefaultFeeBps: '25',
          botDefaultSlippageBps: '10',
          botDefaultDailyLossPct: '10',
          botDefaultCooldownMinutes: '15',
        }}
        buyGroupId=""
        robotGroupId=""
        groupOptions={[
          { value: '', label: 'По умолчанию (Избранное)' },
          { value: 'group-1', label: 'Роботы' },
        ]}
        onSettingsChange={noop}
        onTokenChange={noop}
        openGroups={allOpen('swap', 'market', 'tokens', 'robot')}
        onToggleGroup={noop}
      />,
    );
    expect(html).not.toContain('<select');
    expect(html).not.toContain('type="time"');
    expect(html).toContain('aria-label="Группа для покупки"');
    expect(html).toContain('aria-label="Группа для роботов"');
    expect(html).toContain('aria-label="Период графика по умолчанию"');
    expect(html).toContain('aria-label="Обновление истории"');
    expect(html).toContain('Проскальзывание по умолчанию');
    expect(html).toContain('Максимальное проскальзывание');
    expect(html).toContain('Влияние на цену');
    expect(html).toContain('Максимальный газ');
    expect(html).toContain('TTL котировки');
    expect(html).toContain('Новый робот по умолчанию');
  });

  it('renders notifications with custom controls, test button and no delivery queue', () => {
    const html = renderToStaticMarkup(
      <NotificationsSectionView
        values={{
          notifyBotStopped: true,
          notifyPositionsClosed: true,
          notifyTradesClosed: true,
          notificationsPollSeconds: '30',
          viberNotificationsEnabled: true,
          viberTradeClosedEnabled: true,
          viberBotStoppedEnabled: true,
          viberCapitalChangeEnabled: true,
          viberFrequency: 'daily',
          viberDigestTime: '09:00',
        }}
        onChange={noop}
        onSendTest={noop}
        testPending={false}
        testNotice={null}
        testError={null}
        openGroups={allOpen('inapp', 'viber')}
        onToggleGroup={noop}
      />,
    );
    expect(html).toContain('aria-label="Интервал обновления списка"');
    expect(html).toContain('aria-label="Частота доставки"');
    expect(html).toContain('Время дайджеста');
    expect(html).toContain('Отправить тест');
    expect(html).not.toContain('Очередь доставки');
    expect(html).not.toContain('Последние доставки');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('type="time"');
  });

  it('renders AI connection, params and audio actions without read-only badges', () => {
    const html = renderToStaticMarkup(
      <AiSectionView
        values={{
          enabled: true,
          model: 'deepseek-flash',
          reasoning: 'fast',
          temperature: '0.30',
          maxTokens: '2000',
          fallbackToRaw: true,
          apiKey: '',
        }}
        hasApiKey
        onChange={noop}
        testResult={null}
        testError={null}
        testPending={false}
        testDisabled={false}
        onTest={noop}
        clearKeyPending={false}
        clearKeyError={null}
        clearKeyNotice={null}
        onClearKey={noop}
        audioMaxMb="8"
        onAudioChange={noop}
        audioDirty={false}
        audioPending={false}
        audioError={null}
        audioNotice={null}
        onApplyAudio={noop}
        openGroups={allOpen('ai-model', 'ai-params', 'ai-audio')}
        onToggleGroup={noop}
      />,
    );
    expect(html).toContain('API-ключ');
    expect(html).toContain('aria-label="Модель DeepSeek"');
    expect(html).toContain('Режим');
    expect(html).toContain('Применить лимит');
    expect(html).toContain('Проверить подключение');
    expect(html).toContain('Удалить ключ');
    expect(html).not.toContain('>Модуль включён<');
    expect(html).not.toContain('>Ключ сохранён<');
    expect(html).not.toContain('<select');
    expect(html).not.toContain('type="time"');
  });
});
