import {
  settingsInputDefaults,
  type AiSettings,
  type Settings,
  type TokenSettings,
} from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import {
  decimalStringsEqual,
  normalizeAiDraft,
  normalizeFinanceDraft,
  normalizeGeneralDraft,
  normalizeInterfacePollDraft,
  normalizeNotesDraft,
  normalizeNotificationsDraft,
  normalizeTasksDraft,
  normalizeTradingSectionDraft,
} from './settings-drafts';

const settings: Settings = {
  ...settingsInputDefaults,
  baseCurrency: 'USD',
  displayCurrency: 'USD',
  taxMethod: 'FIFO',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tokens: TokenSettings = {
  buyGroupId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  robotGroupId: null,
};

const ai: AiSettings = {
  enabled: true,
  provider: 'deepseek',
  model: 'deepseek-flash',
  reasoning: 'fast',
  temperature: 0.3,
  maxTokens: 2000,
  fallbackToRaw: true,
  hasApiKey: true,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('settings draft normalization', () => {
  it('removes unchanged general fields and keeps real changes', () => {
    expect(
      normalizeGeneralDraft(
        { timezone: ' Europe/Minsk ', includeGasInCostBasis: settings.includeGasInCostBasis },
        settings,
      ),
    ).toEqual({});
    expect(
      normalizeGeneralDraft({ timezone: 'Europe/Moscow', includeGasInCostBasis: false }, settings),
    ).toEqual({ timezone: 'Europe/Moscow', includeGasInCostBasis: false });
  });

  it('normalizes numeric poll, task and notes drafts', () => {
    expect(
      normalizeInterfacePollDraft(
        {
          dashboardPollSeconds: ' 10 ',
          portfolioPollSeconds: String(settings.portfolioPollSeconds),
          watchlistPollSeconds: '45',
        },
        settings,
      ),
    ).toEqual({ watchlistPollSeconds: '45' });
    expect(
      normalizeTasksDraft({ taskDefaultDueTime: settings.taskDefaultDueTime }, settings),
    ).toEqual({});
    expect(
      normalizeTasksDraft({ taskReminderLeadMinutes: '15', taskDefaultDueTime: '09:30' }, settings),
    ).toEqual({ taskReminderLeadMinutes: '15', taskDefaultDueTime: '09:30' });
    expect(normalizeNotesDraft({ autosaveIntervalSeconds: '10' }, settings)).toEqual({});
    expect(normalizeNotesDraft({ autosaveIntervalSeconds: '25' }, settings)).toEqual({
      autosaveIntervalSeconds: '25',
    });
  });

  it('normalizes trading settings/tokens and drops empty nested drafts', () => {
    expect(
      normalizeTradingSectionDraft(
        {
          settings: {
            swapDefaultSlippageBps: String(settings.swapDefaultSlippageBps),
            swapMaxGasUsd: '5',
            chartDefaultDays: String(settings.chartDefaultDays),
            botDefaultCooldownMinutes: '30',
          },
          tokens: {
            buyGroupId: tokens.buyGroupId ?? '',
            robotGroupId: '',
          },
        },
        settings,
        tokens,
      ),
    ).toEqual({
      settings: { botDefaultCooldownMinutes: '30' },
    });
    expect(
      normalizeTradingSectionDraft(
        { settings: {}, tokens: { buyGroupId: '', robotGroupId: '  ' } },
        settings,
        { buyGroupId: null, robotGroupId: null },
      ),
    ).toEqual({});
    expect(normalizeTradingSectionDraft({ tokens: { buyGroupId: '' } }, settings, tokens)).toEqual({
      tokens: { buyGroupId: '' },
    });
    expect(decimalStringsEqual('5.00', '5')).toBe(true);
    expect(decimalStringsEqual('2.92100000', '2.9210')).toBe(true);
    expect(decimalStringsEqual('2.921', '2.922')).toBe(false);
  });

  it('normalizes notification drafts including viber frequency and digest time', () => {
    expect(
      normalizeNotificationsDraft(
        {
          notifyBotStopped: settings.notifyBotStopped,
          notificationsPollSeconds: '30',
          viberFrequency: settings.viberFrequency,
          viberDigestTime: settings.viberDigestTime,
        },
        settings,
      ),
    ).toEqual({});
    expect(
      normalizeNotificationsDraft(
        {
          notifyBotStopped: false,
          viberFrequency: 'daily',
          viberDigestTime: '09:30',
        },
        settings,
      ),
    ).toEqual({ notifyBotStopped: false, viberFrequency: 'daily', viberDigestTime: '09:30' });
  });

  it('normalizes AI drafts, empty api keys and audio round-trips', () => {
    expect(
      normalizeAiDraft(
        {
          enabled: ai.enabled,
          model: ai.model,
          reasoning: ai.reasoning,
          temperature: '0.30',
          maxTokens: String(ai.maxTokens),
          fallbackToRaw: ai.fallbackToRaw,
          apiKey: '   ',
          audioMaxMb: '8',
        },
        ai,
        8,
      ),
    ).toEqual({});
    expect(normalizeAiDraft({ audioMaxMb: '12' }, ai, 8)).toEqual({ audioMaxMb: '12' });
    expect(normalizeAiDraft({ audioMaxMb: '12' }, ai, 8)).not.toEqual({});
    expect(normalizeAiDraft({ apiKey: 'sk-new' }, ai, 8)).toEqual({ apiKey: 'sk-new' });
    expect(
      normalizeAiDraft(
        {
          enabled: false,
          model: 'deepseek-v4-pro',
          reasoning: 'reasoning',
          temperature: '0.70',
          maxTokens: '4096',
          fallbackToRaw: false,
        },
        ai,
        8,
      ),
    ).toEqual({
      enabled: false,
      model: 'deepseek-v4-pro',
      reasoning: 'reasoning',
      temperature: '0.70',
      maxTokens: '4096',
      fallbackToRaw: false,
    });
  });

  it('normalizes finance rates/accounts/dashboard against server values', () => {
    const server = {
      accounts: [
        { id: 'acc-1', includeInCapital: true },
        { id: 'acc-2', includeInCapital: true },
        { id: 'acc-3', includeInCapital: false },
      ],
      dashboardAccountIds: ['acc-1', 'acc-2'],
      rates: [
        { currency: 'USD' as const, rate: '2.92100000' },
        { currency: 'EUR' as const, rate: '3.19600000' },
        { currency: 'CNY' as const, rate: '0.40450000' },
      ],
    };
    expect(
      normalizeFinanceDraft(
        {
          rates: { usd: '2.9210', eur: ' 3.1960 ', cny: '0.40450' },
          accounts: {
            'acc-1': { includeInCapital: true, dashboard: true },
            'acc-2': { dashboard: true },
            'acc-3': { includeInCapital: false, dashboard: false },
          },
        },
        server,
      ),
    ).toEqual({});
    expect(
      normalizeFinanceDraft(
        {
          rates: { usd: '2.9500' },
          accounts: {
            'acc-2': { includeInCapital: false },
            'acc-3': { includeInCapital: true, dashboard: true },
          },
        },
        server,
      ),
    ).toEqual({
      rates: { usd: '2.9500' },
      accounts: {
        'acc-2': { includeInCapital: false },
        'acc-3': { includeInCapital: true, dashboard: true },
      },
    });
  });
});
