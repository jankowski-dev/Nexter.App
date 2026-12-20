import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type {
  SandboxCoverageResponse,
  SandboxToken,
  SandboxTokenCandidatesResponse,
  SandboxTokenCreateRequest,
  SandboxTokenRefreshResponse,
  SandboxTokensResponse,
  SandboxTokenUpdateRequest,
} from '@nexter/contracts';

vi.mock('./sandbox-hooks', () => ({
  useSandboxTokens: vi.fn(),
  useSandboxCoverage: vi.fn(),
  useSandboxTokenCandidates: vi.fn(),
  useCreateSandboxToken: vi.fn(),
  useUpdateSandboxToken: vi.fn(),
  useRefreshSandboxToken: vi.fn(),
}));

import { SandboxV2Tokens } from './sandbox-v2-tokens';
import {
  useCreateSandboxToken,
  useRefreshSandboxToken,
  useSandboxCoverage,
  useSandboxTokenCandidates,
  useSandboxTokens,
  useUpdateSandboxToken,
} from './sandbox-hooks';
import { sandboxTokenId } from './sandbox-test-fixtures';

const mockedTokens = vi.mocked(useSandboxTokens);
const mockedCoverage = vi.mocked(useSandboxCoverage);
const mockedCandidates = vi.mocked(useSandboxTokenCandidates);
const mockedCreate = vi.mocked(useCreateSandboxToken);
const mockedUpdate = vi.mocked(useUpdateSandboxToken);
const mockedRefresh = vi.mocked(useRefreshSandboxToken);

const token: SandboxToken = {
  id: '33333333-3333-4333-8333-333333333333',
  tokenKey: sandboxTokenId,
  symbol: 'AAA',
  name: 'Alpha',
  chain: 'bsc',
  contractAddress: '0x1111111111111111111111111111111111111111',
  coingeckoId: null,
  enabled: true,
  createdAt: '2026-11-24T00:00:00.000Z',
  updatedAt: '2026-11-24T00:00:00.000Z',
};

function mutation<TVariables, TResult>(): UseMutationResult<TResult, Error, TVariables, unknown> {
  return {
    isPending: false,
    variables: undefined,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
  } as unknown as UseMutationResult<TResult, Error, TVariables, unknown>;
}

beforeEach(() => {
  mockedTokens.mockReturnValue({
    isPending: false,
    isError: false,
    data: { tokens: [token] },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxTokensResponse, Error>);
  mockedCoverage.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      tokens: [
        {
          tokenKey: sandboxTokenId,
          timeframe: '1h',
          available: 4320,
          required: 4320,
          firstOpenTime: '2026-05-28T00:00:00.000Z',
          lastOpenTime: '2026-11-24T00:00:00.000Z',
          gaps: 0,
          synthetic: false,
          stale: false,
          status: 'ok',
          warning: null,
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxCoverageResponse, Error>);
  mockedCandidates.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      candidates: [
        {
          assetId: '44444444-4444-4444-8444-444444444444',
          tokenKey: 'binance:BTCUSDT',
          symbol: 'BTC',
          name: 'Bitcoin',
          chain: 'binance',
          contractAddress: null,
          eligible: true,
          reason: null,
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxTokenCandidatesResponse, Error>);
  mockedCreate.mockReturnValue(mutation<SandboxTokenCreateRequest, SandboxToken>());
  mockedUpdate.mockReturnValue(
    mutation<{ tokenId: string; body: SandboxTokenUpdateRequest }, SandboxToken>(),
  );
  mockedRefresh.mockReturnValue(mutation<string, SandboxTokenRefreshResponse>());
});

describe('sandbox v2 tokens screen', () => {
  it('renders candidate add form, universe rows, coverage and back navigation', () => {
    const html = renderToStaticMarkup(<SandboxV2Tokens onBack={vi.fn()} />);
    expect(html).toContain('Токены и покрытие истории');
    expect(html).toContain('Журнал');
    expect(html).toContain('Добавить из «Избранного»');
    expect(html).toContain('Добавить токен');
    expect(html).toContain('AAA');
    expect(html).toContain('Alpha');
    expect(html).toContain('История полная');
    expect(html).toContain('Свечей 1h: 4320 из 4320');
    expect(html).toContain('Отключить AAA');
    expect(html).toContain('Обновить');
    expect(html).toContain('Как работает покрытие');
    expect(html).toContain('role="switch"');
    expect(html).toContain('sandbox-v2');
  });

  it('shows the empty token universe state with an add hint', () => {
    mockedTokens.mockReturnValue({
      isPending: false,
      isError: false,
      data: { tokens: [] },
      error: null,
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxTokensResponse, Error>);
    const html = renderToStaticMarkup(<SandboxV2Tokens onBack={vi.fn()} />);
    expect(html).toContain('В песочнице пока нет токенов');
  });
});
