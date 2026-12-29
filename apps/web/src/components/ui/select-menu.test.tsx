import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SelectMenu, resolveFloatingPosition } from './select-menu';

describe('SelectMenu', () => {
  it('renders an accessible combobox trigger with the selected label and no native select', () => {
    const html = renderToStaticMarkup(
      <SelectMenu
        value="b"
        options={[
          { value: 'a', label: 'Альфа' },
          { value: 'b', label: 'Бета' },
        ]}
        onChange={() => undefined}
        ariaLabel="Группа для покупки"
      />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Группа для покупки"');
    expect(html).toContain('Бета');
    expect(html).not.toContain('<select');
  });

  it('positions the menu below and clamps it inside the viewport', () => {
    const position = resolveFloatingPosition({
      trigger: { left: 1400, top: 100, bottom: 136, width: 220 },
      menu: { width: 220, height: 200 },
      viewport: { width: 1440, height: 900 },
    });
    expect(position.placement).toBe('below');
    expect(position.left).toBe(1212);
    expect(position.top).toBe(142);
    expect(position.width).toBe(220);
  });

  it('flips above when there is no room below', () => {
    const position = resolveFloatingPosition({
      trigger: { left: 100, top: 780, bottom: 816, width: 314 },
      menu: { width: 314, height: 260 },
      viewport: { width: 1440, height: 900 },
    });
    expect(position.placement).toBe('above');
    expect(position.top).toBe(514);
  });
});
