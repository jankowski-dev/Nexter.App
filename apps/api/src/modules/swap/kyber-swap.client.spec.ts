import { describe, expect, it, vi } from 'vitest';
import type { ExternalApiCallService } from './external-api-call.service';
import { KyberApiError, KyberSwapClient, type KyberSwapClientOptions } from './kyber-swap.client';

const routeSummary = {
  tokenIn: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
  tokenOut: '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d',
  amountIn: '1000000000000000000',
  amountOut: '2000000000000000000',
  amountInUsd: '1.00',
  amountOutUsd: '1.99',
  gas: '120000',
  gasUsd: '0.05',
  priceImpact: '0.10',
  routeID: 'route-1',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function fakeCalls() {
  return { record: vi.fn().mockResolvedValue(undefined) } as unknown as ExternalApiCallService;
}

// Both KYBERSWAP_API_KEY and KYBERSWAP_BASE_URL are set explicitly; a local .env cannot change this path.
const noKeyOptions: KyberSwapClientOptions = {
  apiKey: undefined,
  clientId: 'nexter',
  baseUrl: 'https://aggregator-api.kyberswap.com',
};

const ROUTER_ADDRESS = '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5';

function routeResponse() {
  return jsonResponse({
    code: 0,
    data: {
      routeSummary,
      routerAddress: ROUTER_ADDRESS,
    },
  });
}

function requestHeaders(fetchMock: ReturnType<typeof vi.fn>): Record<string, string> {
  const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return init.headers as Record<string, string>;
}

function routeRequest() {
  return {
    chain: 'bsc',
    tokenIn: routeSummary.tokenIn,
    tokenOut: routeSummary.tokenOut,
    amountInBase: routeSummary.amountIn,
    slippageBps: 50,
  };
}

describe('KyberSwapClient', () => {
  it('requests a route and preserves the route summary', async () => {
    const calls = fakeCalls();
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(calls, fetchMock as unknown as typeof fetch, noKeyOptions);

    const result = await client.getRoutes({
      chain: 'bsc',
      tokenIn: routeSummary.tokenIn,
      tokenOut: routeSummary.tokenOut,
      amountInBase: routeSummary.amountIn,
      walletAddress: '0x1111111111111111111111111111111111111111',
      slippageBps: 50,
    });

    expect(result.routeSummary).toEqual(routeSummary);
    expect(result.amountOut).toBe('2000000000000000000');
    expect(result.priceImpact).toBe('0.10');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/bsc/api/v1/routes?');
    expect(url).toContain('amountIn=1000000000000000000');
    expect(url).toContain('slippageTolerance=50');
    expect((init.headers as Record<string, string>)['X-Client-Id']).toBe('nexter');
    expect(calls.record).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'kyberswap', status: 200 }),
    );
  });

  it('excludes nomiswap-stable from BSC route requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(
      fakeCalls(),
      fetchMock as unknown as typeof fetch,
      noKeyOptions,
    );

    await client.getRoutes({ ...routeRequest(), chain: 'bsc' });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).searchParams.get('excludedSources')).toBe('nomiswap-stable');
  });

  it('does not send the BSC source exclusion on ethereum', async () => {
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(
      fakeCalls(),
      fetchMock as unknown as typeof fetch,
      noKeyOptions,
    );

    await client.getRoutes({ ...routeRequest(), chain: 'ethereum' });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).searchParams.has('excludedSources')).toBe(false);
  });

  it('sends only the API key and uses the gateway when a key is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(fakeCalls(), fetchMock as unknown as typeof fetch, {
      apiKey: 'test-key',
      clientId: 'ignored-when-keyed',
      baseUrl: 'https://api.kyberswap.com/swap',
    });

    await client.getRoutes(routeRequest());

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestHeaders(fetchMock);
    expect(url.startsWith('https://api.kyberswap.com/swap/')).toBe(true);
    expect(headers['X-Api-Key']).toBe('test-key');
    expect(headers).not.toHaveProperty('X-Client-Id');
    expect(client.mode).toBe('gateway');
  });

  it('sends the client id and uses the public aggregator when no key is configured', async () => {
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(fakeCalls(), fetchMock as unknown as typeof fetch, {
      apiKey: undefined,
      clientId: 'nexter',
      baseUrl: 'https://aggregator-api.kyberswap.com',
    });

    await client.getRoutes(routeRequest());

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestHeaders(fetchMock);
    expect(url.startsWith('https://aggregator-api.kyberswap.com/')).toBe(true);
    expect(headers['X-Client-Id']).toBe('nexter');
    expect(headers).not.toHaveProperty('X-Api-Key');
    expect(client.mode).toBe('fallback');
  });

  it('never sends the key when a keyed client overrides the base URL away from the gateway', async () => {
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(fakeCalls(), fetchMock as unknown as typeof fetch, {
      apiKey: 'test-key',
      clientId: 'nexter',
      baseUrl: 'https://aggregator-api.kyberswap.com/',
    });

    await client.getRoutes(routeRequest());

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestHeaders(fetchMock);
    expect(new URL(url).origin).toBe('https://aggregator-api.kyberswap.com');
    expect(new URL(url).pathname).toBe('/bsc/api/v1/routes');
    expect(headers['X-Client-Id']).toBe('nexter');
    expect(headers).not.toHaveProperty('X-Api-Key');
    expect(client.mode).toBe('fallback');
  });

  it('treats a trailing slash on the gateway base URL as the gateway', async () => {
    const fetchMock = vi.fn().mockResolvedValue(routeResponse());
    const client = new KyberSwapClient(fakeCalls(), fetchMock as unknown as typeof fetch, {
      apiKey: 'test-key',
      clientId: 'ignored-when-keyed',
      baseUrl: 'https://api.kyberswap.com/swap/',
    });

    await client.getRoutes(routeRequest());

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestHeaders(fetchMock);
    expect(new URL(url).origin).toBe('https://api.kyberswap.com');
    expect(new URL(url).pathname).toBe('/swap/bsc/api/v1/routes');
    expect(headers['X-Api-Key']).toBe('test-key');
    expect(headers).not.toHaveProperty('X-Client-Id');
    expect(client.mode).toBe('gateway');
  });

  it('builds calldata with the exact route summary', async () => {
    const calls = fakeCalls();
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        code: 0,
        data: {
          data: '0x12345678',
          routerAddress: '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5',
          amountIn: routeSummary.amountIn,
          amountOut: routeSummary.amountOut,
          transactionValue: '0',
          gas: '120000',
          gasUsd: '0.05',
        },
      }),
    );
    const client = new KyberSwapClient(calls, fetchMock as unknown as typeof fetch, noKeyOptions);

    const result = await client.buildRoute({
      chain: 'bsc',
      routeSummary,
      sender: '0x1111111111111111111111111111111111111111',
      recipient: '0x1111111111111111111111111111111111111111',
      slippageBps: 50,
      deadline: 1_800_000_000,
    });

    expect(result.data).toBe('0x12345678');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.routeSummary).toEqual(routeSummary);
    expect(body.sender).toBe('0x1111111111111111111111111111111111111111');
    expect(body.slippageTolerance).toBe(50);
    expect(body.source).toBe('nexter');
    expect(body.enableGasEstimation).toBe(false);
  });

  it('does not retry a 429 and surfaces the rate limit', async () => {
    const calls = fakeCalls();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ message: 'rate limited' }, 429));
    const client = new KyberSwapClient(calls, fetchMock as unknown as typeof fetch, noKeyOptions);

    await expect(
      client.getRoutes({
        chain: 'bsc',
        tokenIn: routeSummary.tokenIn,
        tokenOut: routeSummary.tokenOut,
        amountInBase: routeSummary.amountIn,
        slippageBps: 50,
      }),
    ).rejects.toMatchObject({ code: 'SWAP_RATE_LIMITED', status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces provider errors without raw bodies', async () => {
    const calls = fakeCalls();
    const failing = new KyberSwapClient(
      calls,
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ code: 4001, message: 'bad route' }, 200),
        ) as unknown as typeof fetch,
      noKeyOptions,
    );
    await expect(
      failing.getRoutes({
        chain: 'bsc',
        tokenIn: routeSummary.tokenIn,
        tokenOut: routeSummary.tokenOut,
        amountInBase: routeSummary.amountIn,
        slippageBps: 50,
      }),
    ).rejects.toMatchObject({ code: 'SWAP_PROVIDER_ERROR', message: 'bad route' });
  });

  it('rejects oversized provider responses', async () => {
    const client = new KyberSwapClient(
      fakeCalls(),
      vi.fn().mockResolvedValue(
        new Response('x'.repeat(2_000_001), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ) as unknown as typeof fetch,
      noKeyOptions,
    );

    await expect(
      client.getRoutes({
        chain: 'bsc',
        tokenIn: routeSummary.tokenIn,
        tokenOut: routeSummary.tokenOut,
        amountInBase: routeSummary.amountIn,
        slippageBps: 50,
      }),
    ).rejects.toMatchObject({ code: 'SWAP_PROVIDER_ERROR', status: 502 });
  });

  it('rejects incomplete provider responses', async () => {
    const client = new KyberSwapClient(
      fakeCalls(),
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ code: 0, data: { routeSummary } }),
        ) as unknown as typeof fetch,
      noKeyOptions,
    );

    await expect(
      client.getRoutes({
        chain: 'bsc',
        tokenIn: routeSummary.tokenIn,
        tokenOut: routeSummary.tokenOut,
        amountInBase: routeSummary.amountIn,
        slippageBps: 50,
      }),
    ).rejects.toBeInstanceOf(KyberApiError);
  });
});
