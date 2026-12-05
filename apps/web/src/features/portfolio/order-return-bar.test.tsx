import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OrderReturnBar } from './order-return-bar';

describe('OrderReturnBar', () => {
  it('fills right in green for a profit', () => {
    const html = renderToStaticMarkup(<OrderReturnBar value={50} />);

    expect(html).toContain('bg-emerald-500');
    expect(html).toContain('left:50%');
    expect(html).toContain('width:25%');
    expect(html).toContain('+50,00%');
    expect(html).toContain('text-emerald-700');
  });

  it('fills left in red for a loss', () => {
    const html = renderToStaticMarkup(<OrderReturnBar value={-20} />);

    expect(html).toContain('bg-red-500');
    expect(html).toContain('right:50%');
    expect(html).toContain('width:10%');
    expect(html).toContain('-20,00%');
    expect(html).toContain('text-red-600');
  });

  it('caps the bar at the right edge and turns it violet above 100%', () => {
    const html = renderToStaticMarkup(<OrderReturnBar value={150} />);

    expect(html).toContain('bg-violet-500');
    expect(html).toContain('width:50%');
    expect(html).toContain('+150,00%');
    expect(html).toContain('text-emerald-700');
  });

  it('renders an empty scale when there is no return value', () => {
    const html = renderToStaticMarkup(<OrderReturnBar value={null} />);

    expect(html).toContain('—');
    expect(html).not.toContain('bg-emerald-500');
    expect(html).not.toContain('bg-red-500');
    expect(html).not.toContain('bg-violet-500');
  });
});
