import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ACCENT_COLORS,
  DEFAULT_SIGNAL_PREFERENCES,
  type SignalPreferences,
} from '@/lib/ui-preferences';
import { GeneralSectionView } from './general-section';
import { InterfaceSectionView } from './interface-section';
import { NotesSectionView } from './notes-section';
import { TasksSectionView } from './tasks-section';
import type { SettingsV3GroupId } from '../settings-model';

const allOpen = (...groups: SettingsV3GroupId[]) => new Set(groups);
const noop = () => undefined;

function renderInterface(preferences: SignalPreferences = DEFAULT_SIGNAL_PREFERENCES): string {
  return renderToStaticMarkup(
    <InterfaceSectionView
      designId="signal-lab"
      designs={[
        { id: 'signal', name: 'Signal' },
        { id: 'signal-lab', name: 'Signal Lab' },
      ]}
      onSelectDesign={noop}
      theme="signal"
      onThemeChange={noop}
      preferences={preferences}
      onDensityChange={noop}
      onAccentChange={noop}
      onTickerChange={noop}
      onLiveChange={noop}
      onMotionChange={noop}
      accentColors={DEFAULT_ACCENT_COLORS}
      colorsSaved={false}
      onAccentColorChange={noop}
      onSaveColors={noop}
      onResetColors={noop}
      pollValues={{
        dashboardPollSeconds: '10',
        portfolioPollSeconds: '15',
        watchlistPollSeconds: '30',
        reportsPollSeconds: '30',
      }}
      onPollChange={noop}
      chain="bsc"
      onChainChange={noop}
      openGroups={allOpen('look', 'tone', 'behavior', 'poll', 'chain')}
      onToggleGroup={noop}
    />,
  );
}

describe('Settings V3 sections A', () => {
  it('renders general timezone and gas without read-only badges or links', () => {
    const html = renderToStaticMarkup(
      <GeneralSectionView
        timezone="Europe/Minsk"
        includeGasInCostBasis
        onTimezoneChange={noop}
        onIncludeGasChange={noop}
        openGroups={allOpen('time', 'purchase')}
        onToggleGroup={noop}
      />,
    );
    expect(html).toContain('aria-label="Часовой пояс (IANA)"');
    expect(html).toContain('Включать газ в стоимость покупки');
    expect(html).not.toContain('Базовая валюта');
    expect(html).not.toContain('Метод списания');
    expect(html).not.toContain('Безопасность');
  });

  it('renders interface controls without the duplicate notifications interval', () => {
    const html = renderInterface();
    expect(html).toContain('aria-label="Дизайн"');
    expect(html).toContain('aria-label="Дизайн Signal"');
    expect(html).toContain('aria-label="Дизайн Signal Lab"');
    expect(html).toContain('aria-label="Тема Светлая"');
    expect(html).toContain('aria-label="Тема Тёмная"');
    expect(html).toContain('aria-label="Плотность"');
    expect(html).toContain('aria-label="Акцент кобальт"');
    expect(html).toContain('aria-label="Акцент шалфей"');
    expect(html).toContain('aria-label="Сохранить цвета"');
    expect(html).toContain('aria-label="Сбросить"');
    expect(html).toContain('aria-label="Позитивный цвет"');
    expect(html).toContain('aria-label="Негативный цвет"');
    expect(html).toContain('aria-label="Тикер в шапке"');
    expect(html).toContain('aria-label="Автообновление котировок"');
    expect(html).toContain('aria-label="Уменьшить анимации"');
    expect(html).toContain('aria-label="Интервал дашборда"');
    expect(html).toContain('aria-label="Интервал портфеля"');
    expect(html).toContain('aria-label="Интервал токенов"');
    expect(html).toContain('aria-label="Интервал статистики"');
    expect(html).not.toContain('Интервал уведомлений');
    expect(html).toContain('aria-label="Дизайн Signal Lab"');
    expect(html).toMatch(/aria-label="Дизайн Signal Lab"|aria-label="Дизайн Signal"/);
    expect(html).toContain('BSC');
    expect(html).toContain('Ethereum');
    expect(html).not.toContain('<select');
  });

  it('renders tasks fields with a custom time picker and no autosave duplicate', () => {
    const html = renderToStaticMarkup(
      <TasksSectionView
        reminderLeadMinutes="5"
        defaultDueTime="12:00"
        onReminderChange={noop}
        onDefaultDueTimeChange={noop}
        openGroups={allOpen('deadlines')}
        onToggleGroup={noop}
      />,
    );
    expect(html).toContain('Напоминание заранее');
    expect(html).toContain('Время задачи по умолчанию');
    expect(html).toContain('12:00');
    expect(html).toContain('role="combobox"');
    expect(html).not.toContain('Интервал автосохранения');
    expect(html).not.toContain('type="time"');
  });

  it('renders notes with only the autosave interval and no AI links', () => {
    const html = renderToStaticMarkup(
      <NotesSectionView
        autosaveIntervalSeconds="10"
        onAutosaveChange={noop}
        openGroups={allOpen('notes-store')}
        onToggleGroup={noop}
      />,
    );
    expect(html).toContain('Интервал автосохранения');
    expect(html).toContain('aria-label="Интервал автосохранения"');
    expect(html).not.toContain('ИИ для заметок');
    expect(html).not.toContain('DeepSeek');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('type="time"');
  });
});
