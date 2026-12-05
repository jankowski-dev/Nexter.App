import { describe, expect, it } from 'vitest';
import { router } from '@/app/router';

describe('sandbox route', () => {
  it('registers /trading/sandbox inside the authenticated app layout', () => {
    const route = router.routesById['/app/trading/sandbox'];
    expect(route).toBeDefined();
    expect(route?.fullPath).toBe('/trading/sandbox');
    expect(route?.parentRoute?.id).toBe('/app');
  });
});
