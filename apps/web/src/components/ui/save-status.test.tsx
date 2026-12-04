import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SaveStatusIcon } from './save-status';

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
