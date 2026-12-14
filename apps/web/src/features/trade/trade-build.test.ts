import { describe, expect, it, vi } from 'vitest';
import { quoteAndBuildWithRecovery } from './trade-build';

describe('quoteAndBuildWithRecovery', () => {
  it('cancels the quote and never enters building when cancelled while quoting', async () => {
    let resolveQuote!: (value: { id: string }) => void;
    const pendingQuote = new Promise<{ id: string }>((resolve) => {
      resolveQuote = resolve;
    });
    const cancel = vi.fn(async () => undefined);
    const onQuoted = vi.fn();
    const onBuilding = vi.fn();
    const build = vi.fn(async () => ({ calldata: '0x' }));
    let stale = false;

    const promise = quoteAndBuildWithRecovery({
      quote: () => pendingQuote,
      build,
      cancel,
      isStale: () => stale,
      isStepUpRequired: () => false,
      isBuildRetryable: () => false,
      askStepUp: async () => undefined,
      onQuoted,
      onBuilding,
    });

    stale = true;
    resolveQuote({ id: 'quoted-1' });
    await expect(promise).rejects.toThrow('Отменено');
    expect(cancel).toHaveBeenCalledWith({ id: 'quoted-1' });
    expect(build).not.toHaveBeenCalled();
    expect(onQuoted).not.toHaveBeenCalled();
    expect(onBuilding).not.toHaveBeenCalled();
  });

  it('returns the quoted and built order on success', async () => {
    const steps = {
      quote: vi.fn(async () => ({ id: 'q1' })),
      build: vi.fn(async () => ({ calldata: '0x1' })),
      cancel: vi.fn(async () => undefined),
      isStale: () => false,
      isStepUpRequired: () => false,
      isBuildRetryable: () => false,
      askStepUp: vi.fn(async () => undefined),
      onQuoted: vi.fn(),
      onBuilding: vi.fn(),
    };

    await expect(quoteAndBuildWithRecovery(steps)).resolves.toEqual({
      quoted: { id: 'q1' },
      built: { calldata: '0x1' },
    });
    expect(steps.onQuoted).toHaveBeenCalledWith({ id: 'q1' });
    expect(steps.onBuilding).toHaveBeenCalledOnce();
    expect(steps.cancel).not.toHaveBeenCalled();
  });

  it('cancels the built quote if cancelled while building', async () => {
    let resolveBuild!: (value: { calldata: string }) => void;
    const pendingBuild = new Promise<{ calldata: string }>((resolve) => {
      resolveBuild = resolve;
    });
    const cancel = vi.fn(async () => undefined);
    let stale = false;
    const promise = quoteAndBuildWithRecovery({
      quote: async () => ({ id: 'q2' }),
      build: () => pendingBuild,
      cancel,
      isStale: () => stale,
      isStepUpRequired: () => false,
      isBuildRetryable: () => false,
      askStepUp: async () => undefined,
      onQuoted: () => undefined,
      onBuilding: () => undefined,
    });
    await Promise.resolve();
    await Promise.resolve();
    stale = true;
    resolveBuild({ calldata: '0x2' });
    await expect(promise).rejects.toThrow('Отменено');
    expect(cancel).toHaveBeenCalledWith({ id: 'q2' });
  });
});
