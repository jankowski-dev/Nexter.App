import {
  settingsInputDefaults,
  type AiSettings,
  type Settings,
  type TokenSettings,
} from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildAiUpdateRequest,
  buildAudioMaxMbPatch,
  buildFinanceSaveRequest,
  buildGeneralPatch,
  buildInterfacePollPatch,
  buildNotesPatch,
  buildNotificationsPatch,
  buildTasksPatch,
  buildTokenSettingsPatch,
  buildTradingSettingsPatch,
  parseAudioMaxMb,
} from './settings-payloads';

const baseSettings: Settings = {
  ...settingsInputDefaults,
  baseCurrency: 'USD',
  displayCurrency: 'USD',
  taxMethod: 'FIFO',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const baseAi: AiSettings = {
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

const tokenSettings: TokenSettings = {
  buyGroupId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  robotGroupId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
};

describe('settings payload builders', () => {
  it('builds partial general patches and null when unchanged', () => {
    expect(buildGeneralPatch(baseSettings, {})).toBeNull();
    expect(buildGeneralPatch(baseSettings, { timezone: ' Europe/Minsk ' })).toBeNull();
    expect(buildGeneralPatch(baseSettings, { timezone: 'Europe/Moscow' })).toEqual({
      timezone: 'Europe/Moscow',
    });
    expect(
      buildGeneralPatch(baseSettings, {
        timezone: 'Europe/Minsk',
        includeGasInCostBasis: false,
      }),
    ).toEqual({ includeGasInCostBasis: false });
  });

  it('builds interface poll patches with only the four poll fields', () => {
    expect(buildInterfacePollPatch(baseSettings, {})).toBeNull();
    expect(
      buildInterfacePollPatch(baseSettings, {
        dashboardPollSeconds: String(baseSettings.dashboardPollSeconds),
        portfolioPollSeconds: '20',
      }),
    ).toEqual({ portfolioPollSeconds: 20 });
    expect(
      buildInterfacePollPatch(baseSettings, {
        dashboardPollSeconds: '15',
        portfolioPollSeconds: '20',
        watchlistPollSeconds: '45',
        reportsPollSeconds: '60',
      }),
    ).toEqual({
      dashboardPollSeconds: 15,
      portfolioPollSeconds: 20,
      watchlistPollSeconds: 45,
      reportsPollSeconds: 60,
    });
    expect(
      buildInterfacePollPatch(baseSettings, {
        notificationsPollSeconds: '99',
      } as unknown as Parameters<typeof buildInterfacePollPatch>[1]),
    ).toBeNull();
  });

  it('builds partial tasks and notes patches', () => {
    expect(buildTasksPatch(baseSettings, {})).toBeNull();
    expect(buildTasksPatch(baseSettings, { taskReminderLeadMinutes: '15' })).toEqual({
      taskReminderLeadMinutes: 15,
    });
    expect(
      buildTasksPatch(baseSettings, {
        taskReminderLeadMinutes: String(baseSettings.taskReminderLeadMinutes),
        taskDefaultDueTime: '09:30',
      }),
    ).toEqual({ taskDefaultDueTime: '09:30' });
    expect(buildNotesPatch(baseSettings, { autosaveIntervalSeconds: '30' })).toEqual({
      autosaveIntervalSeconds: 30,
    });
    expect(
      buildNotesPatch(baseSettings, {
        autosaveIntervalSeconds: String(baseSettings.autosaveIntervalSeconds),
      }),
    ).toBeNull();
  });

  it('builds partial trading settings patches', () => {
    expect(buildTradingSettingsPatch(baseSettings, {})).toBeNull();
    expect(buildTradingSettingsPatch(baseSettings, { swapMaxGasUsd: '7.50' })).toEqual({
      swapMaxGasUsd: '7.50',
    });
    expect(
      buildTradingSettingsPatch(baseSettings, {
        swapDefaultSlippageBps: '60',
        chartDefaultDays: '180',
        botDefaultBudgetUsd: '500.00',
        botDefaultCooldownMinutes: '30',
      }),
    ).toEqual({
      swapDefaultSlippageBps: 60,
      chartDefaultDays: 180,
      botDefaultBudgetUsd: '500.00',
      botDefaultCooldownMinutes: 30,
    });
    expect(
      buildTradingSettingsPatch(baseSettings, {
        swapDefaultSlippageBps: String(baseSettings.swapDefaultSlippageBps),
      }),
    ).toBeNull();
    expect(buildTradingSettingsPatch(baseSettings, { chartDefaultDays: '45' })).toBeNull();
  });

  it('builds token patches with empty values mapped to null', () => {
    expect(buildTokenSettingsPatch(tokenSettings, {})).toBeNull();
    expect(buildTokenSettingsPatch(tokenSettings, { buyGroupId: '', robotGroupId: '' })).toEqual({
      buyGroupId: null,
      robotGroupId: null,
    });
    expect(
      buildTokenSettingsPatch(tokenSettings, {
        buyGroupId: tokenSettings.buyGroupId ?? '',
        robotGroupId: tokenSettings.robotGroupId ?? '',
      }),
    ).toBeNull();
    expect(
      buildTokenSettingsPatch(
        { buyGroupId: null, robotGroupId: null },
        { buyGroupId: '', robotGroupId: '  ' },
      ),
    ).toBeNull();
    expect(
      buildTokenSettingsPatch(tokenSettings, {
        robotGroupId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      }),
    ).toEqual({ robotGroupId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' });
  });

  it('merges notification booleans, interval, frequency and digest time', () => {
    expect(buildNotificationsPatch(baseSettings, {})).toBeNull();
    expect(
      buildNotificationsPatch(baseSettings, {
        notifyTradesClosed: false,
        notificationsPollSeconds: '45',
        viberFrequency: 'daily',
        viberDigestTime: '20:30',
      }),
    ).toEqual({
      notifyTradesClosed: false,
      notificationsPollSeconds: 45,
      viberFrequency: 'daily',
      viberDigestTime: '20:30',
    });
    expect(
      buildNotificationsPatch(baseSettings, {
        notifyBotStopped: baseSettings.notifyBotStopped,
        viberFrequency: baseSettings.viberFrequency,
        viberDigestTime: baseSettings.viberDigestTime,
      }),
    ).toBeNull();
  });

  it('builds AI update requests without empty api keys', () => {
    expect(buildAiUpdateRequest(baseAi, {})).toBeNull();
    expect(buildAiUpdateRequest(baseAi, { apiKey: '   ' })).toBeNull();
    expect(
      buildAiUpdateRequest(baseAi, {
        enabled: baseAi.enabled,
        model: baseAi.model,
        temperature: '0.30',
        maxTokens: '2000',
        fallbackToRaw: true,
        reasoning: 'fast',
      }),
    ).toBeNull();
    expect(
      buildAiUpdateRequest(baseAi, {
        enabled: false,
        apiKey: '  sk-test-key  ',
        temperature: '0.70',
        maxTokens: '4096',
        reasoning: 'reasoning',
        model: 'deepseek-v4-pro',
        fallbackToRaw: false,
      }),
    ).toEqual({
      enabled: false,
      apiKey: 'sk-test-key',
      temperature: 0.7,
      maxTokens: 4096,
      reasoning: 'reasoning',
      model: 'deepseek-v4-pro',
      fallbackToRaw: false,
    });
  });

  it('validates the AI audio limit and builds a patch only when changed', () => {
    expect(parseAudioMaxMb('8')).toBe(8);
    expect(parseAudioMaxMb(' 20 ')).toBe(20);
    expect(parseAudioMaxMb('0')).toBeNull();
    expect(parseAudioMaxMb('21')).toBeNull();
    expect(parseAudioMaxMb('1.5')).toBeNull();
    expect(parseAudioMaxMb('')).toBeNull();
    expect(parseAudioMaxMb('abc')).toBeNull();
    expect(buildAudioMaxMbPatch(baseSettings, String(baseSettings.audioMaxMb))).toBeNull();
    expect(buildAudioMaxMbPatch(baseSettings, '12')).toEqual({ audioMaxMb: 12 });
    expect(buildAudioMaxMbPatch(baseSettings, '25')).toBeNull();
  });

  it('builds finance save requests from changed rates, capital flags and dashboard ids', () => {
    const server = {
      accounts: [
        { id: 'acc-1', includeInCapital: true },
        { id: 'acc-2', includeInCapital: true },
        { id: 'acc-3', includeInCapital: false },
      ],
      dashboardAccountIds: ['acc-1', 'acc-2'],
      rates: [
        { currency: 'USD' as const, rate: '2.9210' },
        { currency: 'EUR' as const, rate: '3.1960' },
        { currency: 'CNY' as const, rate: '0.4045' },
      ],
    };

    expect(buildFinanceSaveRequest(server, {})).toBeNull();
    expect(
      buildFinanceSaveRequest(server, {
        rates: { usd: ' 2.9210 ', eur: '3.2500' },
      }),
    ).toEqual({
      rates: [{ currency: 'EUR', rate: '3.2500' }],
      capital: [],
      dashboardAccountIds: null,
    });
    expect(
      buildFinanceSaveRequest(server, {
        accounts: {
          'acc-2': { includeInCapital: false },
          'acc-3': { includeInCapital: true, dashboard: true },
        },
      }),
    ).toEqual({
      rates: [],
      capital: [
        { id: 'acc-2', includeInCapital: false },
        { id: 'acc-3', includeInCapital: true },
      ],
      dashboardAccountIds: ['acc-1', 'acc-2', 'acc-3'],
    });
    expect(
      buildFinanceSaveRequest(server, {
        accounts: { 'acc-1': { dashboard: false }, 'acc-2': { dashboard: false } },
      }),
    ).toEqual({
      rates: [],
      capital: [],
      dashboardAccountIds: [],
    });
    expect(
      buildFinanceSaveRequest(server, {
        accounts: {
          'acc-1': { dashboard: true },
          'acc-2': { dashboard: true },
          'acc-3': { dashboard: false },
        },
      }),
    ).toBeNull();
  });
});
