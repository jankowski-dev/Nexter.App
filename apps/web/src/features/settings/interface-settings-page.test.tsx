import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SIGNAL_PREFERENCES } from '@/lib/ui-preferences';
import { SignalInterfacePreferences } from './interface-settings-page';

function renderPreferences(
  overrides: Partial<typeof DEFAULT_SIGNAL_PREFERENCES> = {},
  theme: 'signal' | 'signal-dark' = 'signal',
): string {
  const preferences = { ...DEFAULT_SIGNAL_PREFERENCES, ...overrides };
  return renderToStaticMarkup(
    <SignalInterfacePreferences
      theme={theme}
      preferences={preferences}
      onDensityChange={() => undefined}
      onAccentChange={() => undefined}
      onTickerChange={() => undefined}
      onLiveChange={() => undefined}
      onMotionChange={() => undefined}
      onReset={() => undefined}
    />,
  );
}

describe('SignalInterfacePreferences', () => {
  it('renders the Signal preference rows in mock order with the default summary', () => {
    const html = renderPreferences();
    const titles = [
      'Плотность',
      'Акцент',
      'Тикер в шапке',
      'Автообновление котировок',
      'Уменьшить анимации',
    ];

    let previous = -1;
    for (const title of titles) {
      const index = html.indexOf(title);
      expect(index).toBeGreaterThan(previous);
      previous = index;
    }

    expect(html).toContain('Комфортная');
    expect(html).toContain('Стандартная');
    expect(html).toContain('Плотная');
    expect(html).toContain('aria-label="Акцент кобальт" aria-pressed="true"');
    expect(html).toContain('aria-label="Акцент шалфей" aria-pressed="false"');
    expect(html).toContain('aria-label="Акцент роза" aria-pressed="false"');
    expect(html).toContain('aria-label="Акцент янтарь" aria-pressed="false"');
    expect(html).toContain('aria-checked="true" aria-label="Тикер в шапке"');
    expect(html).toContain('aria-checked="true" aria-label="Автообновление котировок"');
    expect(html).toContain('aria-checked="false" aria-label="Уменьшить анимации"');
    expect(html).toContain('Сбросить оформление');
    expect(html).toContain('Текущая тема: Светлая · плотность: Комфортная');
  });

  it('reflects selected density, accent, toggles and Signal Dark summary', () => {
    const html = renderPreferences(
      {
        density: 'dense',
        accent: 'rose',
        ticker: 'off',
        live: 'off',
        motion: 'reduce',
      },
      'signal-dark',
    );

    expect(html).toContain('aria-pressed="true">Плотная</button>');
    expect(html).toContain('aria-label="Акцент роза" aria-pressed="true"');
    expect(html).toContain('aria-label="Акцент кобальт" aria-pressed="false"');
    expect(html).toContain('aria-checked="false" aria-label="Тикер в шапке"');
    expect(html).toContain('aria-checked="false" aria-label="Автообновление котировок"');
    expect(html).toContain('aria-checked="true" aria-label="Уменьшить анимации"');
    expect(html).toContain('Текущая тема: Тёмная · плотность: Плотная');
  });
});
