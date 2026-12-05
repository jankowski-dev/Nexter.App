import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SaveStatusIcon, TitleSaveIcon } from './save-status';

describe('TitleSaveIcon', () => {
  it('renders the base icon at rest', () => {
    const html = renderToStaticMarkup(
      <TitleSaveIcon state="idle">
        <span>base</span>
      </TitleSaveIcon>,
    );
    expect(html).toContain('base');
    expect(html).not.toContain('aria-label="Сохранение"');
    expect(html).not.toContain('aria-label="Сохранено"');
  });

  it('renders a spinner and a check instead of the base icon', () => {
    const saving = renderToStaticMarkup(
      <TitleSaveIcon state="saving">
        <span>base</span>
      </TitleSaveIcon>,
    );
    expect(saving).toContain('aria-label="Сохранение"');
    expect(saving).toContain('base');

    const saved = renderToStaticMarkup(
      <TitleSaveIcon state="saved">
        <span>base</span>
      </TitleSaveIcon>,
    );
    expect(saved).toContain('aria-label="Сохранено"');
    expect(saved).toContain('base');
  });
});

describe('SaveStatusIcon', () => {
  it('renders nothing while idle', () => {
    expect(renderToStaticMarkup(<SaveStatusIcon state="idle" />)).toBe('');
  });

  it('renders a thick gray spinner without a text label while saving', () => {
    const html = renderToStaticMarkup(<SaveStatusIcon state="saving" />);

    expect(html).toContain('aria-label="Сохранение"');
    expect(html).toContain('border-zinc-400');
    expect(html).toContain('border-[3px]');
    expect(html).not.toContain('Сохранение…');
  });

  it('renders a green check after saving', () => {
    const html = renderToStaticMarkup(<SaveStatusIcon state="saved" />);

    expect(html).toContain('aria-label="Сохранено"');
    expect(html).toContain('text-emerald-600');
  });

  it('keeps the inline error text', () => {
    expect(renderToStaticMarkup(<SaveStatusIcon state="error" />)).toContain('Ошибка сохранения');
  });
});
