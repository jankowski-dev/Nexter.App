import { Injectable, Logger } from '@nestjs/common';
import { env } from '../../shared/config/env';
import { ExternalApiCallService } from './external-api-call.service';

export interface KyberRouteRequest {
  chain: string;
  tokenIn: string;
  tokenOut: string;
  amountInBase: string;
  walletAddress?: string;
  slippageBps: number;
}

export interface KyberRouteResult {
  routeSummary: Record<string, unknown>;
  routerAddress: string;
  amountIn: string;
  amountOut: string;
  amountInUsd: string | null;
  amountOutUsd: string | null;
  gas: string | null;
  gasUsd: string | null;
  priceImpact: string | null;
}

export interface KyberBuildRequest {
  chain: string;
  routeSummary: Record<string, unknown>;
  sender: string;
  recipient: string;
  slippageBps: number;
  deadline: number;
}

export interface KyberBuildResult {
  data: string;
  routerAddress: string;
  amountIn: string;
  amountOut: string;
  transactionValue: string;
  gas: string | null;
  gasUsd: string | null;
}

export class KyberApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'KyberApiError';
  }
}

export interface KyberSwapClientOptions {
  /**
   * Gateway API key. Pass `undefined` explicitly to ignore an env-provided key;
   * omit the property to keep `KYBERSWAP_API_KEY`.
   */
  apiKey?: string;
  /** Client id used on the public fallback; defaults to `KYBERSWAP_CLIENT_ID`. */
  clientId?: string;
  /** Base URL override; defaults to the gateway when keyed, otherwise the public host. */
  baseUrl?: string;
}

const KYBER_GATEWAY_BASE_URL = 'https://api.kyberswap.com/swap';
const KYBER_PUBLIC_BASE_URL = 'https://aggregator-api.kyberswap.com';
/**
 * Nomiswap stable routes put the pool itself in `srcReceivers`, while the calldata guard
 * only trusts the configured executor. Exclude that source on BSC so Kyber builds a route
 * with the normal executor receiver.
 */
const BSC_EXCLUDED_SOURCES = 'nomiswap-stable';

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, '');
}

interface KyberEnvelope {
  code?: unknown;
  message?: unknown;
  data?: unknown;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function truncate(value: string, max = 500): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

const ROUTE_MIN_INTERVAL_MS = 1500;

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  const contentLength = response.headers.get('content-length');

  if (contentLength && Number(contentLength) > maxBytes) {
    await response.body?.cancel();
    throw new Error('RESPONSE_TOO_LARGE');
  }

  if (!response.body) {
    const text = await response.text();
    if (text.length > maxBytes) throw new Error('RESPONSE_TOO_LARGE');
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('RESPONSE_TOO_LARGE');
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally {
    reader.releaseLock();
  }
}

@Injectable()
export class KyberSwapClient {
  private readonly logger = new Logger(KyberSwapClient.name);
  private readonly baseUrl: string;
  private readonly apiKey: string | undefined;
  private readonly clientId: string;
  private readonly fetchImpl: typeof fetch;
  private routeChain: Promise<unknown> = Promise.resolve();
  private lastRouteAt = 0;

  constructor(
    private readonly apiCalls: ExternalApiCallService,
    fetchImpl?: typeof fetch,
    options: KyberSwapClientOptions = {},
  ) {
    this.apiKey = 'apiKey' in options ? options.apiKey : env.KYBERSWAP_API_KEY;
    this.clientId = options.clientId ?? env.KYBERSWAP_CLIENT_ID;
    this.fetchImpl = fetchImpl ?? fetch;
    this.baseUrl = normalizeBaseUrl(
      options.baseUrl ??
        env.KYBERSWAP_BASE_URL ??
        (this.apiKey ? KYBER_GATEWAY_BASE_URL : KYBER_PUBLIC_BASE_URL),
    );
  }

  get configured(): boolean {
    return Boolean(this.baseUrl);
  }

  private get isGateway(): boolean {
    return Boolean(this.apiKey) && this.baseUrl === KYBER_GATEWAY_BASE_URL;
  }

  get mode(): 'gateway' | 'fallback' {
    return this.isGateway ? 'gateway' : 'fallback';
  }

  async getRoutes(input: KyberRouteRequest): Promise<KyberRouteResult> {
    const params = new URLSearchParams({
      tokenIn: input.tokenIn,
      tokenOut: input.tokenOut,
      amountIn: input.amountInBase,
      saveGas: '0',
      gasInclude: '1',
      isAggregator: 'true',
      slippageTolerance: String(input.slippageBps),
    });

    if (input.walletAddress) {
      params.set('to', input.walletAddress);
    }
    if (input.chain === 'bsc') {
      params.set('excludedSources', BSC_EXCLUDED_SOURCES);
    }

    const data = await this.scheduleRoute(() =>
      this.request(
        'GET',
        `/${input.chain}/api/v1/routes?${params.toString()}`,
        undefined,
        'routes',
      ),
    );
    const routeSummary = record(data.routeSummary);
    const routerAddress = stringValue(data.routerAddress);
    const amountIn = stringValue(routeSummary.amountIn) ?? stringValue(data.amountIn);
    const amountOut = stringValue(routeSummary.amountOut) ?? stringValue(data.amountOut);

    if (!routerAddress || !amountIn || !amountOut) {
      throw new KyberApiError('SWAP_QUOTE_FAILED', 'Provider returned an incomplete route', 502);
    }

    return {
      routeSummary,
      routerAddress,
      amountIn,
      amountOut,
      amountInUsd: stringValue(routeSummary.amountInUsd),
      amountOutUsd: stringValue(routeSummary.amountOutUsd),
      gas: stringValue(routeSummary.gas),
      gasUsd: stringValue(routeSummary.gasUsd),
      priceImpact: stringValue(routeSummary.priceImpact),
    };
  }

  async buildRoute(input: KyberBuildRequest): Promise<KyberBuildResult> {
    const data = await this.request(
      'POST',
      `/${input.chain}/api/v1/route/build`,
      {
        routeSummary: input.routeSummary,
        sender: input.sender,
        recipient: input.recipient,
        slippageTolerance: input.slippageBps,
        deadline: input.deadline,
        source: this.clientId,
        // Do not ask Kyber to simulate the swap during build: for an ERC-20
        // without an existing router allowance its eth_estimateGas simulation
        // reverts with TransferHelper: TRANSFER_FROM_FAILED, which blocks the
        // APPROVAL_REQUIRED flow. The API validates allowance/balance and
        // estimates/simulates gas with its own RPC instead.
        enableGasEstimation: false,
      },
      'route/build',
    );
    const calldata = stringValue(data.data);
    const routerAddress = stringValue(data.routerAddress);
    const amountIn = stringValue(data.amountIn);
    const amountOut = stringValue(data.amountOut);
    const transactionValue = stringValue(data.transactionValue);

    if (!calldata || !routerAddress || !amountIn || !amountOut || transactionValue === null) {
      throw new KyberApiError('SWAP_BUILD_FAILED', 'Provider returned incomplete calldata', 502);
    }

    return {
      data: calldata,
      routerAddress,
      amountIn,
      amountOut,
      transactionValue,
      gas: stringValue(data.gas),
      gasUsd: stringValue(data.gasUsd),
    };
  }

  private scheduleRoute<T>(task: () => Promise<T>): Promise<T> {
    const run = this.routeChain.then(async () => {
      const wait = Math.max(0, this.lastRouteAt + ROUTE_MIN_INTERVAL_MS - Date.now());
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      this.lastRouteAt = Date.now();
      return task();
    });
    this.routeChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body: Record<string, unknown> | undefined,
    endpoint: string,
  ): Promise<Record<string, unknown>> {
    const started = Date.now();
    const gatewayApiKey = this.isGateway ? this.apiKey : undefined;
    let lastError: unknown;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method,
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(gatewayApiKey ? { 'X-Api-Key': gatewayApiKey } : { 'X-Client-Id': this.clientId }),
          },
          body: body ? JSON.stringify(body) : undefined,
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        });
        let text: string;

        try {
          text = await readCapped(response, 2_000_000);
        } catch (error) {
          if (error instanceof Error && error.message === 'RESPONSE_TOO_LARGE') {
            await this.apiCalls.record({
              provider: 'kyberswap',
              endpoint,
              status: response.status,
              latencyMs: Date.now() - started,
              errorCode: 'RESPONSE_TOO_LARGE',
            });
            throw new KyberApiError(
              'SWAP_PROVIDER_ERROR',
              'Swap provider response is too large',
              502,
            );
          }
          throw error;
        }

        let parsed: KyberEnvelope = {};

        try {
          parsed = JSON.parse(text) as KyberEnvelope;
        } catch {
          // Keep the response opaque; provider HTML must never reach logs.
        }

        const latencyMs = Date.now() - started;
        await this.apiCalls.record({
          provider: 'kyberswap',
          endpoint,
          status: response.status,
          latencyMs,
          errorCode: response.ok ? null : `HTTP_${response.status}`,
        });

        if (!response.ok) {
          const message = truncate(
            stringValue(parsed.message) ?? `KyberSwap request failed (${response.status})`,
          );

          if (response.status >= 500 && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
            continue;
          }

          throw new KyberApiError(
            response.status === 429 ? 'SWAP_RATE_LIMITED' : 'SWAP_PROVIDER_ERROR',
            message,
            response.status,
          );
        }

        const code = parsed.code;
        if (code !== undefined && code !== 0 && code !== '0') {
          throw new KyberApiError(
            'SWAP_PROVIDER_ERROR',
            truncate(stringValue(parsed.message) ?? 'KyberSwap returned an error'),
            502,
          );
        }

        const data = record(parsed.data);
        if (Object.keys(data).length === 0) {
          throw new KyberApiError('SWAP_PROVIDER_ERROR', 'KyberSwap returned no data', 502);
        }

        return data;
      } catch (error) {
        lastError = error;

        if (error instanceof KyberApiError) {
          throw error;
        }

        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          continue;
        }
      }
    }

    await this.apiCalls.record({
      provider: 'kyberswap',
      endpoint,
      status: 0,
      latencyMs: Date.now() - started,
      errorCode: 'NETWORK_ERROR',
    });
    this.logger.warn(`KyberSwap ${endpoint} unavailable: ${String(lastError)}`);
    throw new KyberApiError('SWAP_PROVIDER_UNAVAILABLE', 'Swap provider is unavailable', 503);
  }
}
