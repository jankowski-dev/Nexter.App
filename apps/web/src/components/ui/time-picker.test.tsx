import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TimePicker, buildTimeSlots } from './time-picker';

describe('buildTimeSlots', () => {
  it('builds 48 half-hour slots from 00:00 to 23:30', () => {
    const slots = buildTimeSlots('09:00');
    expect(slots).toHaveLength(48);
    expect(slots[0]).toBe('00:00');
    expect(slots[47]).toBe('23:30');
  });

  it('keeps a non-standard current value sorted into the list', () => {
    const slots = buildTimeSlots('09:15');
    expect(slots).toHaveLength(49);
    expect(slots.indexOf('09:15')).toBe(slots.indexOf('09:00') + 1);
  });
});

describe('TimePicker', () => {
  it('renders a combobox trigger with the HH:MM value and no native time input', () => {
    const html = renderToStaticMarkup(
      <TimePicker value="09:00" onChange={() => undefined} ariaLabel="Время задачи по умолчанию" />,
    );
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-label="Время задачи по умолчанию"');
    expect(html).toContain('09:00');
    expect(html).not.toContain('type="time"');
  });
});
