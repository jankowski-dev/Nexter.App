import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { boundariesBaselineCounts } from '../../eslint.config.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const eslint = new ESLint({ cwd: repoRoot });
const NEWLINE = String.fromCharCode(10);

async function lint(code, filePath) {
  const results = await eslint.lintText(code, { filePath: resolve(repoRoot, filePath) });
  const result = results[0];
  assert.ok(result, `ESLint returned no result for ${filePath}`);
  return result.messages;
}

function errorsFor(messages, ruleId) {
  return messages.filter((message) => message.ruleId === ruleId && message.severity === 2);
}

function warningsFor(messages, ruleId) {
  return messages.filter((message) => message.ruleId === ruleId && message.severity === 1);
}

function formatMessages(messages) {
  return messages
    .map((message) => `${message.ruleId ?? 'parse'}:${message.line ?? 0} ${message.message}`)
    .join(' | ');
}

let passed = 0;
function pass(label) {
  passed += 1;
  console.log(`PASS ${label}`);
}

async function expectError(filePath, code, ruleId, label) {
  const messages = await lint(code, filePath);
  const found = errorsFor(messages, ruleId);
  assert.ok(
    found.length > 0,
    `${label}: expected ${ruleId} error, got: ${formatMessages(messages) || '(no messages)'}`,
  );
  pass(label);
}

async function expectNoError(filePath, code, ruleId, label) {
  const messages = await lint(code, filePath);
  const found = errorsFor(messages, ruleId);
  assert.equal(found.length, 0, `${label}: unexpected ${ruleId}: ${formatMessages(found)}`);
  pass(label);
}

async function expectWarning(filePath, code, ruleId, label) {
  const messages = await lint(code, filePath);
  const found = warningsFor(messages, ruleId);
  assert.ok(
    found.length > 0,
    `${label}: expected ${ruleId} warning, got: ${formatMessages(messages) || '(no messages)'}`,
  );
  pass(label);
}

async function expectNoWarning(filePath, code, ruleId, label) {
  const messages = await lint(code, filePath);
  const found = warningsFor(messages, ruleId);
  assert.equal(found.length, 0, `${label}: unexpected ${ruleId}: ${formatMessages(found)}`);
  pass(label);
}

try {
  assert.deepEqual(boundariesBaselineCounts, {
    featureCrossImports: 90,
    apiInternalCrossImports: 14,
    componentCompositionAllowlist: 1,
    fileSizeBaseline: 69,
  });
  pass(
    'baseline counts are frozen (90 feature edges / 14 API edges / 1 common-layer / 69 size files)',
  );

  await expectError(
    'apps/web/src/features/dashboard/__t019_violator__.tsx',
    'export { VaultPage } from "../vault/vault-page";',
    'nexter/no-cross-feature-imports',
    'web: relative cross-feature import is blocked',
  );
  await expectError(
    'apps/web/src/features/settings/__t019_violator__.tsx',
    'export { LoginPage } from "@/features/auth/login-page";',
    'nexter/no-cross-feature-imports',
    'web: alias cross-feature import is blocked',
  );
  await expectError(
    'apps/web/src/features/dashboard/__t019_violator__.tsx',
    'export const load = () => import("../vault/vault-page");',
    'nexter/no-cross-feature-imports',
    'web: dynamic cross-feature import is blocked',
  );
  await expectNoError(
    'apps/web/src/features/trading/trading-page.tsx',
    'export { SignalJournalPage } from "../journal/signal-journal-page";',
    'nexter/no-cross-feature-imports',
    'web: T-027 baseline edge stays allowed',
  );
  await expectNoError(
    'apps/web/src/lib/app-lock.tsx',
    'export { FormError } from "@/features/auth/form-helpers";',
    'nexter/no-cross-feature-imports',
    'web: T-027 auth form-helpers composition stays allowed',
  );
  await expectError(
    'apps/web/src/components/__t019_violator__.tsx',
    'export { TestingPage } from "@/features/testing/testing-page";',
    'nexter/no-cross-feature-imports',
    'web: components -> features import is blocked without allowlist entry',
  );

  await expectError(
    'apps/api/src/modules/finance/__t019_violator__.ts',
    'export { X } from "../swap/swap-allowlists";',
    'nexter/no-cross-module-internal-imports',
    'api: cross-module internal file import is blocked',
  );
  await expectNoError(
    'apps/api/src/modules/finance/__t019_allowed__.ts',
    'export { EvmRpcService } from "../swap/evm-rpc.service";',
    'nexter/no-cross-module-internal-imports',
    'api: public *.service module import stays allowed',
  );
  await expectNoError(
    'apps/api/src/modules/trading-bots/trading-bots.service.ts',
    'export { ReportPeriod } from "../accounting/report-period";',
    'nexter/no-cross-module-internal-imports',
    'api: T-019 baseline internal edge stays allowed',
  );

  await expectError(
    'packages/sandbox-core/src/__t019_violator__.ts',
    'import "../../../apps/api/src/modules/swap/swap.module";',
    'nexter/sandbox-core-isolation',
    'sandbox-core: apps/* import is blocked',
  );
  await expectError(
    'packages/sandbox-core/src/__t019_violator__.ts',
    'import "@nexter/contracts";',
    'nexter/sandbox-core-isolation',
    'sandbox-core: undeclared workspace package is blocked',
  );
  await expectNoError(
    'packages/sandbox-core/src/__t019_allowed__.ts',
    'import { z } from "zod"; export { PaperClock } from "./clock"; export { z };',
    'nexter/sandbox-core-isolation',
    'sandbox-core: relative and declared dependency imports stay allowed',
  );

  await expectError(
    'apps/api/src/modules/swap/__t019_violator__.ts',
    'import "@nexter/ai-trading";',
    'nexter/no-forbidden-modules',
    'removed module: ai-trading import is blocked',
  );
  await expectError(
    'apps/web/src/features/testing/__t019_violator__.tsx',
    'export { Panel } from "./backtest-panel";',
    'nexter/no-forbidden-modules',
    'removed module: legacy bot backtest UI import is blocked',
  );

  const longCode = Array.from({ length: 601 }, (_, index) => `// line ${index + 1}`).join(NEWLINE);
  await expectWarning(
    'packages/contracts/src/__t019_size_violator__.ts',
    longCode,
    'max-lines',
    'size: 601-line file triggers max-lines warning (>600)',
  );
  const baselineSizedCode = Array.from({ length: 650 }, (_, index) => `// line ${index + 1}`).join(
    NEWLINE,
  );
  await expectNoWarning(
    'apps/api/test/swap.e2e.spec.ts',
    baselineSizedCode,
    'max-lines',
    'size: baseline file limit stays in effect (no warning below recorded size)',
  );
  const loweredBaselineCode = Array.from(
    { length: 3908 },
    (_, index) => `// line ${index + 1}`,
  ).join(NEWLINE);
  await expectWarning(
    'apps/web/src/features/trade/token-trade-drawer.tsx',
    loweredBaselineCode,
    'max-lines',
    'size: T-027 refreshed token-trade-drawer limit warns above 3907 lines',
  );
  const refreshedTestingCode = Array.from(
    { length: 1115 },
    (_, index) => `// line ${index + 1}`,
  ).join(NEWLINE);
  await expectWarning(
    'apps/web/src/features/testing/testing-page.tsx',
    refreshedTestingCode,
    'max-lines',
    'size: T-027 refreshed testing-page limit warns above 1114 lines',
  );
  const removedBaselineCode = Array.from(
    { length: 601 },
    (_, index) => `// line ${index + 1}`,
  ).join(NEWLINE);
  await expectWarning(
    'apps/api/src/modules/auth/auth.service.ts',
    removedBaselineCode,
    'max-lines',
    'size: T-024 removed auth.service baseline entry follows the 600-line limit',
  );

  console.log(`boundaries selftest: PASS (${passed} checks)`);
} catch (error) {
  console.error('boundaries selftest: FAIL');
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
