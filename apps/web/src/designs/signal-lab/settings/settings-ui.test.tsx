import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SETTINGS_V3_SECTIONS } from './settings-model';
import { SettingsV3Band, SettingsV3Header } from './settings-ui';

const saveAction = {
  dirty: true,
  pending: false,
  saved: false,
  error: null,
  onSave: async () => undefined,
};

describe('Settings V3 shell UI', () => {
  it('renders the dynamic section title, ten tabs and both header actions', () => {
    const html = renderToStaticMarkup(
      <SettingsV3Header
        title="Трейдинг"
        sections={SETTINGS_V3_SECTIONS}
        activeSection="trading"
        allCollapsed
        onToggleAll={() => undefined}
        onNavigate={() => undefined}
        saveAction={saveAction}
      />,
    );
    expect(html).toContain('>Трейдинг<');
    expect(html).not.toContain('>Настройки<');
    expect(html).toContain('aria-label="Разделы настроек"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('href="/settings/trading"');
    expect(html).toContain('Развернуть все');
    expect(html).toContain('Сохранить настройки');
    expect(html.match(/data-section=/g)).toHaveLength(10);
  });

  it('hides the save action when the section has no server form', () => {
    const html = renderToStaticMarkup(
      <SettingsV3Header
        title="Доступ"
        sections={SETTINGS_V3_SECTIONS}
        activeSection="access"
        allCollapsed
        onToggleAll={() => undefined}
        onNavigate={() => undefined}
        saveAction={null}
      />,
    );
    expect(html).not.toContain('Сохранить настройки');
    expect(html).toContain('Развернуть все');
  });

  it('renders a collapsed accordion with aria-expanded=false and aria-hidden body', () => {
    const group = SETTINGS_V3_SECTIONS[0]!.groups[0]!;
    const html = renderToStaticMarkup(
      <SettingsV3Band group={group} open={false} onToggle={() => undefined}>
        <span>body</span>
      </SettingsV3Band>,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('aria-controls="sl-v3-band-body-time"');
    expect(html).not.toContain('role="tablist"');
  });

  it('renders save status states accessibly', () => {
    const errorHtml = renderToStaticMarkup(
      <SettingsV3Header
        title="Общие"
        sections={SETTINGS_V3_SECTIONS}
        activeSection="general"
        allCollapsed={false}
        onToggleAll={() => undefined}
        onNavigate={() => undefined}
        saveAction={{ ...saveAction, error: 'Ошибка сервера' }}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Ошибка сервера');
    const pendingHtml = renderToStaticMarkup(
      <SettingsV3Header
        title="Общие"
        sections={SETTINGS_V3_SECTIONS}
        activeSection="general"
        allCollapsed={false}
        onToggleAll={() => undefined}
        onNavigate={() => undefined}
        saveAction={{ ...saveAction, pending: true }}
      />,
    );
    expect(pendingHtml).toContain('Сохраняю…');
    expect(pendingHtml).toContain('aria-busy="true"');
    expect(pendingHtml).toContain('disabled');
  });
});
