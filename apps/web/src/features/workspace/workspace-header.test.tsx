import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WorkspaceHeader } from './workspace-header';

describe('WorkspaceHeader', () => {
  it('renders the section title and a section-specific search label', () => {
    const html = renderToStaticMarkup(
      <WorkspaceHeader title="Заметки" search="" onSearch={() => undefined} />,
    );
    expect(html).toContain('<h1 class="display-title">Заметки</h1>');
    expect(html).toContain('aria-label="Поиск в разделе «Заметки»"');
    expect(html).not.toContain('Workspace');
    expect(html).not.toContain('рабочему пространству');
  });
});
