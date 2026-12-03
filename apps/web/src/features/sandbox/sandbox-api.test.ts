import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSandboxReplay,
  createSandboxToken,
  fetchSandboxReplays,
  fetchSandboxStatus,
  fetchSandboxTokenCandidates,
  fetchSandboxTokens,
  sandboxQueryKeys,
  updateSandboxToken,
} from './sandbox-api';
import { invalidateSandboxQueries, invalidateSandboxUniverseQueries } from './sandbox-hooks';
import {
  sandboxReplayDetailFixture,
  sandboxReplaySummaryFixture,
  sandboxTokenId,
} from './sandbox-test-fixtures';
import { QueryClient } from '@tanstack/react-query';
import type { SandboxToken } from '@nexter/contracts';

const tokenKey = sandboxTokenId;
const createdAt = '2026-11-24T00:00:00.000Z';

const token: SandboxToken = {
  id: '22222222-2222-4222-8222-222222222222',
  tokenKey,
  symbol: 'AAA',
  name: 'Alpha',
  chain: 'bsc',
  contractAddress: '0x1111111111111111111111111111111111111111',
  coingeckoId: null,
  enabled: true,
  createdAt,
  updatedAt: createdAt,
};

interface FetchCall {
  url: string;
  init: RequestInit;
}

const calls: FetchCall[] = [];
let payload: unknown = {};

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  calls.length = 0;
  payload = {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return jsonResponse(payload);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sandbox api', () => {
  it('reads the feature status', async () => {
    payload = { enabled: true, version: 'sandbox-stage-2' };
    await expect(fetchSandboxStatus()).resolves.toEqual({
      enabled: true,
      version: 'sandbox-stage-2',
    });
    expect(calls[0]?.url).toBe('/api/v1/sandbox/status');
    expect(calls[0]?.init.method).toBe('GET');
  });

  it('reads the token universe and candidates', async () => {
    payload = { tokens: [token] };
    await expect(fetchSandboxTokens()).resolves.toEqual({ tokens: [token] });
    expect(calls[0]?.url).toBe('/api/v1/sandbox/tokens');

    payload = { candidates: [] };
    await expect(fetchSandboxTokenCandidates()).resolves.toEqual({ candidates: [] });
    expect(calls[1]?.url).toBe('/api/v1/sandbox/tokens/candidates');
  });

  it('creates and updates a token with the expected payloads', async () => {
    payload = token;
    await createSandboxToken({
      tokenKey,
      symbol: 'AAA',
      name: 'Alpha',
    });
    expect(calls[0]?.url).toBe('/api/v1/sandbox/tokens');
    expect(calls[0]?.init.method).toBe('POST');

    await updateSandboxToken(token.id, { enabled: false });
    expect(calls[1]?.url).toBe(`/api/v1/sandbox/tokens/${token.id}`);
    expect(calls[1]?.init.method).toBe('PATCH');
  });

  it('queues a replay with its frozen strategy and lists the journal', async () => {
    payload = sandboxReplayDetailFixture();
    await createSandboxReplay({
      name: 'Momentum replay',
      tokenKeys: [tokenKey],
      periodDays: 180,
      initialCapitalUsd: '1000.00',
      strategyKey: 'momentum_breakout',
      strategyParams: {},
      allowPartial: false,
    });
    expect(calls[0]?.url).toBe('/api/v1/sandbox/replays');
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({
      name: 'Momentum replay',
      strategyKey: 'momentum_breakout',
    });

    payload = {
      replays: [sandboxReplaySummaryFixture()],
      total: 1,
      limit: 50,
      offset: 0,
    };
    const list = await fetchSandboxReplays();
    expect(list.replays).toHaveLength(1);
    expect(calls[1]?.url).toBe('/api/v1/sandbox/replays?includeArchived=false&limit=50&offset=0');
  });
});

describe('sandbox cache invalidation', () => {
  it('invalidates every sandbox query after a mutation', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(sandboxQueryKeys.replays('all', false, 50, 0), {
      replays: [],
      total: 0,
      limit: 50,
      offset: 0,
    });
    queryClient.setQueryData(sandboxQueryKeys.presets('all', false), {
      presets: [],
      total: 0,
    });
    queryClient.setQueryData(['portfolio-token-summaries'], { data: [] });

    await invalidateSandboxQueries(queryClient);

    expect(
      queryClient.getQueryState(sandboxQueryKeys.replays('all', false, 50, 0))?.isInvalidated,
    ).toBe(true);
    expect(queryClient.getQueryState(sandboxQueryKeys.presets('all', false))?.isInvalidated).toBe(
      true,
    );
    expect(queryClient.getQueryState(['portfolio-token-summaries'])?.isInvalidated).toBeFalsy();
  });

  it('invalidates tokens, coverage and replay preflight after a universe mutation', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(sandboxQueryKeys.tokens, { tokens: [] });
    queryClient.setQueryData(sandboxQueryKeys.coverage, { tokens: [] });
    queryClient.setQueryData(sandboxQueryKeys.replayPreflight([tokenKey], 180, true), {
      status: 'ok',
    });

    await invalidateSandboxUniverseQueries(queryClient);

    expect(queryClient.getQueryState(sandboxQueryKeys.tokens)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(sandboxQueryKeys.coverage)?.isInvalidated).toBe(true);
    expect(
      queryClient.getQueryState(sandboxQueryKeys.replayPreflight([tokenKey], 180, true))
        ?.isInvalidated,
    ).toBe(true);
  });
});
