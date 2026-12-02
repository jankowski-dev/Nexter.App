import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TaskAquarium } from './task-aquarium';

describe('TaskAquarium', () => {
  it('renders the empty tank with the zero state and empty band', () => {
    const html = renderToStaticMarkup(<TaskAquarium total={0} done={0} percent={0} />);

    expect(html).toContain('Задач не было');
    expect(html).toContain('0%');
    expect(html).toContain('aria-valuenow="0"');
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('data-band="empty"');
    expect(html).toContain('data-section-icon="dashboard"');
    expect(html).toContain('Задачи');
    expect(html).toContain('0/0');
    expect(html).toContain('data-aquarium-tank');
  });

  it('renders a partial completion with the correct percentage and label', () => {
    const html = renderToStaticMarkup(<TaskAquarium total={2} done={1} percent={50} />);

    expect(html).toContain('50%');
    expect(html).toContain('Выполнено 1 из 2');
    expect(html).toContain('1/2');
  });

  it('renders a full completion with the emerald band', () => {
    const html = renderToStaticMarkup(<TaskAquarium total={2} done={2} percent={100} />);

    expect(html).toContain('100%');
    expect(html).toContain('Выполнено 2 из 2');
    expect(html).toContain('2/2');
    expect(html).toContain('data-band="emerald"');
  });
});
