import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WorkspaceToolbar } from './workspace-toolbar';

describe('WorkspaceToolbar', () => {
  it('renders only the section action without a workspace tab bar', () => {
    const html = renderToStaticMarkup(
      <WorkspaceToolbar action={<button type="button">Новая задача</button>} />,
    );
    expect(html).toContain('Новая задача');
    expect(html).not.toContain('tablist');
    expect(html).not.toContain('role="tab"');
  });
});
