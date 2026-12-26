import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function repoRoot(): string {
  for (const candidate of [process.cwd(), resolve(process.cwd(), '../..')]) {
    try {
      readdirSync(resolve(candidate, 'apps/api/src/modules/sandbox'));
      return candidate;
    } catch {
      // Try the next location; the suite runs from the package or the repo root.
    }
  }

  throw new Error('Repository root was not found');
}

const root = repoRoot();
const sandboxDir = resolve(root, 'apps/api/src/modules/sandbox');
const sandboxSources = readdirSync(sandboxDir)
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
  .map((file) => ({ file, source: readFileSync(resolve(sandboxDir, file), 'utf8') }));

const contractsSource = readFileSync(
  resolve(root, 'packages/contracts/src/sandbox/sandbox.ts'),
  'utf8',
);

describe('legacy AI removal', () => {
  it('removes the AI trading module and its registration', () => {
    expect(existsSync(resolve(root, 'apps/api/src/modules/ai-trading'))).toBe(false);
    const appModule = readFileSync(resolve(root, 'apps/api/src/app.module.ts'), 'utf8');
    expect(appModule).not.toContain('AiTradingModule');
    expect(appModule).not.toContain('ai-trading');
  });

  it('removes the AI trading contracts export', () => {
    expect(existsSync(resolve(root, 'packages/contracts/src/ai-trading.ts'))).toBe(false);
    const index = readFileSync(resolve(root, 'packages/contracts/src/index.ts'), 'utf8');
    expect(index).not.toContain("'./ai-trading'");
  });

  it('removes the legacy bot backtest module and contracts', () => {
    expect(existsSync(resolve(root, 'apps/api/src/modules/trading-bots/backtest'))).toBe(false);
    expect(
      existsSync(resolve(root, 'apps/api/src/modules/trading-bots/backtest.controller.ts')),
    ).toBe(false);
    const module = readFileSync(
      resolve(root, 'apps/api/src/modules/trading-bots/trading-bots.module.ts'),
      'utf8',
    );
    expect(module).not.toContain('Backtest');
    const contracts = readFileSync(
      resolve(root, 'packages/contracts/src/trading-bots/trading-bots.ts'),
      'utf8',
    );
    expect(contracts).not.toContain('BotBacktest');
    const settings = readFileSync(
      resolve(root, 'packages/contracts/src/settings/settings.ts'),
      'utf8',
    );
    expect(settings).not.toContain('backtestDefault');
  });
});

describe('sandbox factory isolation', () => {
  it('keeps the sandbox module free of old AI and trading-bot imports', () => {
    for (const { file, source } of sandboxSources) {
      expect(source, file).not.toMatch(/from '[^']*ai-trading/);
      expect(source, file).not.toMatch(/from '[^']*\/ai\//);
      expect(source, file).not.toMatch(/from '[^']*trading-bots/);
      expect(source, file).not.toMatch(/AiTradingModule|TradingBotsModule|AiModule/);
    }
  });

  it('never reads or writes old candle and AI tables', () => {
    for (const { file, source } of sandboxSources) {
      expect(source, file).not.toMatch(/\bmarketCandles\b/);
      expect(source, file).not.toMatch(/\bmarket_candles\b/);
      expect(source, file).not.toMatch(/\bai_[a-z_]+/);
      expect(source, file).not.toMatch(/\btrading_bots\b/);
      expect(source, file).not.toMatch(/\btradingBots\b/);
      expect(source, file).not.toMatch(/\bbot_backtest_runs\b/);
    }
  });

  it('has no wallets, keys or signing in the sandbox module', () => {
    for (const { file, source } of sandboxSources) {
      expect(source, file).not.toMatch(/privateKey|seedPhrase|mnemonic|WalletConnect|viem/);
    }
  });

  it('has no DELETE path in the sandbox module', () => {
    for (const { file, source } of sandboxSources) {
      expect(source, file).not.toMatch(/\.delete\(/);
      expect(source, file).not.toMatch(/delete\s+from/i);
      expect(source, file).not.toMatch(/\bdeleteFn\b/);
    }
  });

  it('keeps sandbox contracts independent of old AI contracts', () => {
    expect(contractsSource).not.toMatch(/ai-trading|trading-bots|market_candles|\bai_/);
  });

  it('uses a separate, released advisory lock for the historical replay worker', () => {
    const worker = sandboxSources.find(
      (entry) => entry.file === 'sandbox-replay-worker.service.ts',
    );
    expect(worker).toBeDefined();
    expect(worker?.source).toContain('pg_try_advisory_lock');
    expect(worker?.source).toContain("'nexter:sandbox-replay-worker'");
    expect(worker?.source).toContain('pg_advisory_unlock');
    // Stale-running recovery must be lock-gated: the guard precedes the call site.
    const source = worker?.source ?? '';
    const guard = 'if (!locked) return;';
    const callSite = 'await this.requeueStaleReplays(now);';
    expect(source).toContain(guard);
    expect(source).toContain(callSite);
    expect(source.indexOf(callSite)).toBeGreaterThan(source.indexOf(guard));
  });

  it('reads replay candles only from sandbox_candles and never calls a provider', () => {
    const repository = sandboxSources.find(
      (entry) => entry.file === 'sandbox-replay.repository.ts',
    );
    expect(repository).toBeDefined();
    expect(repository?.source).toContain('sandboxCandles');
    expect(repository?.source).not.toMatch(/geckoterminal|binance|coingecko|market-data/i);
  });

  it('reuses only the HTTP market-data clients', () => {
    const dataService = sandboxSources.find((entry) => entry.file === 'sandbox-data.service.ts');
    expect(dataService).toBeDefined();

    const importPaths = [...(dataService?.source ?? '').matchAll(/from '([^']+)'/g)].map(
      (match) => match[1],
    );
    expect(importPaths).toContain('../market-data/geckoterminal.client');
    expect(importPaths).toContain('../market-data/binance.client');
    expect(importPaths).toContain('../market-data/coingecko.client');
    expect(importPaths.every((path) => !path.includes('ai-trading'))).toBe(true);
  });
});

describe('sandbox cleanup documentation and tooling surface', () => {
  const currentDocs = [
    'docs/reference/DATA_MODEL.md',
    'docs/reference/OPERATIONS.md',
    'docs/reference/README.md',
    'docs/runbooks/operations.md',
  ] as const;

  it('does not describe dropped tables, live routes or the live runner in current docs', () => {
    for (const file of currentDocs) {
      const source = readFileSync(resolve(root, file), 'utf8');
      expect(source, file).not.toMatch(
        /sandbox_runs|sandbox_run_tokens|sandbox_events|sandbox_positions|sandbox_trades|sandbox_ledger_entries|sandbox_equity_points|sandbox_intents|sandbox_reports|nexter:sandbox-runner|\/sandbox\/overview|\/sandbox\/runs/,
      );
    }
  });

  it('keeps the live-smoke workflow on the surviving data-provider spec only', () => {
    const workflow = readFileSync(
      resolve(root, '.github/workflows/sandbox-live-smoke.yml'),
      'utf8',
    );
    expect(workflow).toContain('sandbox-data-smoke.e2e.spec.ts');
    expect(workflow).not.toContain('sandbox-live-tick-smoke.e2e.spec.ts');
    const dataSmoke = readFileSync(
      resolve(root, 'apps/api/test/sandbox-data-smoke.e2e.spec.ts'),
      'utf8',
    );
    expect(dataSmoke).not.toContain('sandbox-live-smoke.e2e.spec.ts');
  });

  it('does not ship the broken diagnostics CLI', () => {
    expect(existsSync(resolve(root, 'apps/api/scripts/replay-diagnostics.mjs'))).toBe(false);
    const packageJson = JSON.parse(
      readFileSync(resolve(root, 'apps/api/package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(packageJson.scripts?.diagnostics).toBeUndefined();
  });
});
