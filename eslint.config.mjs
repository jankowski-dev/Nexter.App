import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const toPosix = (value) => value.split(sep).join('/');
const relFromRoot = (absolutePath) => toPosix(relative(repoRoot, absolutePath));
const edgeKey = (from, to) => JSON.stringify([from, to]);
const rx = (source, flags = '') => new RegExp(source, flags);
const TICKET_RE = rx('^T-[0-9]+$');

function assertBaselineEntries(name, entries) {
  const seen = new Set();
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length !== 3) {
      throw new Error(`${name}: each baseline entry must be [from, to, ticket]`);
    }
    const [from, to, ticket] = entry;
    if (
      typeof from !== 'string' ||
      typeof to !== 'string' ||
      typeof ticket !== 'string' ||
      !TICKET_RE.test(ticket)
    ) {
      throw new Error(`${name}: invalid baseline entry ${JSON.stringify(entry)}`);
    }
    const key = edgeKey(from, to);
    if (seen.has(key)) throw new Error(`${name}: duplicate baseline entry ${key}`);
    seen.add(key);
  }
}

// Frozen snapshots from T-005/T-019. Do not extend silently:
// every entry needs a ticket, and boundariesBaselineCounts is asserted by
// scripts/lint/boundaries-selftest.mjs (runs as part of pnpm lint).
// [from (repo-relative file), import specifier, ticket]
const FEATURE_CROSS_IMPORT_BASELINE = [
  [
    'apps/web/src/features/dashboard/dashboard-feed.tsx',
    '../notifications/notification-row',
    'T-005',
  ],
  ['apps/web/src/features/dashboard/dashboard-page.tsx', '../tasks/task-row', 'T-005'],
  ['apps/web/src/features/dashboard/dashboard-page.tsx', '../tasks/task-dialog', 'T-005'],
  ['apps/web/src/features/dashboard/dashboard-page.tsx', '../notes/note-drawer', 'T-005'],
  ['apps/web/src/features/dashboard/dashboard-page.tsx', '../settings/use-settings', 'T-005'],
  [
    'apps/web/src/features/dashboard/dashboard-page.tsx',
    '../notifications/notifications-panel-context',
    'T-005',
  ],
  ['apps/web/src/features/files/files-page.tsx', '../workspace/workspace-toolbar', 'T-005'],
  ['apps/web/src/features/files/files-page.tsx', '../workspace/workspace-header', 'T-005'],
  [
    'apps/web/src/features/finance/statistics/crypto-statistics.tsx',
    '../../portfolio/portfolio-equity-chart',
    'T-005',
  ],
  [
    'apps/web/src/features/finance/statistics/crypto-statistics.tsx',
    '../../reports/reports-page',
    'T-005',
  ],
  [
    'apps/web/src/features/finance/statistics/crypto-statistics.tsx',
    '../../settings/use-settings',
    'T-005',
  ],
  ['apps/web/src/features/journal/journal-page.tsx', '../operations/trade-group-drawer', 'T-005'],
  [
    'apps/web/src/features/journal/journal-page.tsx',
    '../operations/manual-operation-dialog',
    'T-005',
  ],
  ['apps/web/src/features/journal/journal-page.tsx', '../workspace/workspace-menu', 'T-005'],
  ['apps/web/src/features/notes/note-drawer.tsx', '../settings/use-settings', 'T-005'],
  ['apps/web/src/features/notes/notes-page.tsx', '../workspace/workspace-toolbar', 'T-005'],
  ['apps/web/src/features/notes/notes-page.tsx', '../workspace/workspace-header', 'T-005'],
  [
    'apps/web/src/features/operations/manual-operation-dialog.tsx',
    '../portfolio/use-asset-price',
    'T-005',
  ],
  ['apps/web/src/features/orders/orders-page.tsx', '../trades/trades-panel', 'T-005'],
  ['apps/web/src/features/orders/orders-page.tsx', '../operations/trade-group-drawer', 'T-005'],
  ['apps/web/src/features/orders/orders-page.tsx', '../workspace/workspace-menu', 'T-005'],
  ['apps/web/src/features/reports/reports-page.tsx', '../settings/use-settings', 'T-005'],
  [
    'apps/web/src/features/settings/security-settings-page.tsx',
    '@/features/auth/form-helpers',
    'T-005',
  ],
  ['apps/web/src/features/tasks/task-dialog.tsx', '../settings/use-settings', 'T-005'],
  ['apps/web/src/features/tasks/task-dialog.tsx', '../notes/note-markdown', 'T-005'],
  ['apps/web/src/features/tasks/tasks-page.tsx', '../workspace/workspace-toolbar', 'T-005'],
  ['apps/web/src/features/tasks/tasks-page.tsx', '../workspace/workspace-header', 'T-005'],
  ['apps/web/src/features/testing/testing-page.tsx', '../settings/use-settings', 'T-005'],
  ['apps/web/src/features/trade/token-trade-drawer.tsx', '../settings/use-settings', 'T-005'],
  [
    'apps/web/src/features/trading/trading-overview.tsx',
    '../portfolio/portfolio-token-row',
    'T-005',
  ],
  ['apps/web/src/features/trading/trading-overview.tsx', '../settings/use-settings', 'T-005'],
  ['apps/web/src/features/trading/trading-overview.tsx', '../trade/swap-recovery-panel', 'T-005'],
  ['apps/web/src/features/trading/trading-overview.tsx', '../trade/swap-review-panel', 'T-005'],
  ['apps/web/src/features/trading/trading-overview.tsx', '../trade/token-trade-drawer', 'T-005'],
  ['apps/web/src/features/trading/trading-overview.tsx', '../watchlist/token-drawer', 'T-005'],
  [
    'apps/web/src/features/trading/trading-overview.tsx',
    '../watchlist/use-watchlist-logos',
    'T-005',
  ],
  ['apps/web/src/features/trading/trading-page.tsx', '../journal/journal-page', 'T-005'],
  ['apps/web/src/features/trading/trading-page.tsx', '../orders/orders-page', 'T-005'],
  ['apps/web/src/features/trading/trading-page.tsx', '../sandbox/sandbox-page', 'T-005'],
  ['apps/web/src/features/trading/trading-page.tsx', '../watchlist/watchlist-page', 'T-005'],
  ['apps/web/src/features/vault/vault-page.tsx', '../workspace/workspace-toolbar', 'T-005'],
  ['apps/web/src/features/vault/vault-page.tsx', '../workspace/workspace-header', 'T-005'],
  ['apps/web/src/features/vault/vault-page.tsx', '../settings/use-settings', 'T-005'],
  ['apps/web/src/features/watchlist/watchlist-page.tsx', '../workspace/workspace-menu', 'T-005'],
  ['apps/web/src/features/watchlist/watchlist-page.tsx', '../workspace/workspace-toolbar', 'T-005'],
  ['apps/web/src/features/watchlist/watchlist-page.tsx', '../trade/token-trade-drawer', 'T-005'],
  ['apps/web/src/features/watchlist/watchlist-page.tsx', '../settings/use-settings', 'T-005'],
  ['apps/web/src/features/workspace/workspace-page.tsx', '../files/files-page', 'T-005'],
  ['apps/web/src/features/workspace/workspace-page.tsx', '../notes/notes-page', 'T-005'],
  ['apps/web/src/features/workspace/workspace-page.tsx', '../tasks/tasks-page', 'T-005'],
  ['apps/web/src/features/workspace/workspace-page.tsx', '../vault/vault-page', 'T-005'],
  [
    'apps/web/src/features/dashboard/dashboard-page.tsx',
    '../operations/manual-operation-dialog',
    'T-027',
  ],
  [
    'apps/web/src/features/dashboard/signal-dashboard.test.tsx',
    '../trading/signal-market',
    'T-027',
  ],
  [
    'apps/web/src/features/dashboard/signal-dashboard.tsx',
    '../notifications/notification-pnl',
    'T-027',
  ],
  ['apps/web/src/features/dashboard/signal-dashboard.tsx', '../trade/token-trade-drawer', 'T-027'],
  ['apps/web/src/features/dashboard/signal-dashboard.tsx', '../trading/signal-market', 'T-027'],
  ['apps/web/src/features/dashboard/signal-dashboard.tsx', '../watchlist/token-drawer', 'T-027'],
  ['apps/web/src/features/files/files-page.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/files/files-page.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/files/files-page.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/files/files-page.tsx', '../workspace/workspace-menu', 'T-027'],
  ['apps/web/src/features/finance/finance-page.tsx', '../workspace/workspace-menu', 'T-027'],
  ['apps/web/src/features/journal/journal-page.tsx', '../trading/trading-section-layout', 'T-027'],
  [
    'apps/web/src/features/journal/signal-journal-page.tsx',
    '../operations/manual-operation-dialog',
    'T-027',
  ],
  [
    'apps/web/src/features/journal/signal-journal-page.tsx',
    '../operations/trade-group-drawer',
    'T-027',
  ],
  [
    'apps/web/src/features/journal/signal-journal-page.tsx',
    '../trading/signal-trading-ui',
    'T-027',
  ],
  ['apps/web/src/features/notes/note-drawer.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/notes/note-drawer.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/notes/note-drawer.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/notes/notes-page.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/notes/notes-page.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/notes/notes-page.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/notes/notes-page.tsx', '../workspace/workspace-menu', 'T-027'],
  ['apps/web/src/features/orders/orders-page.tsx', '../trading/trading-section-layout', 'T-027'],
  [
    'apps/web/src/features/orders/signal-orders-page.tsx',
    '../operations/trade-group-drawer',
    'T-027',
  ],
  ['apps/web/src/features/orders/signal-orders-page.tsx', '../trade/token-trade-drawer', 'T-027'],
  ['apps/web/src/features/orders/signal-orders-page.tsx', '../trading/signal-trading-ui', 'T-027'],
  ['apps/web/src/features/orders/signal-orders-page.tsx', '../watchlist/token-block', 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-page.tsx', '../trading/trading-section-layout', 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-v2-journal.tsx', '../trading/signal-trading-ui', 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-v2-page.tsx', '../trading/signal-trading-ui', 'T-027'],
  [
    'apps/web/src/features/sandbox/sandbox-v2-page.tsx',
    '../trading/trading-section-layout',
    'T-027',
  ],
  [
    'apps/web/src/features/statistics/crypto-statistics-page.tsx',
    '../settings/use-settings',
    'T-027',
  ],
  [
    'apps/web/src/features/statistics/signal-crypto-statistics-page.tsx',
    '../trading/signal-trading-ui',
    'T-027',
  ],
  ['apps/web/src/features/tasks/task-calendar.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/tasks/task-calendar.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/tasks/task-calendar.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/tasks/task-dialog.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/tasks/task-dialog.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/tasks/task-dialog.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/tasks/task-row.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/tasks/task-row.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/tasks/tasks-page.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/tasks/tasks-page.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/tasks/tasks-page.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/tasks/tasks-page.tsx', '../workspace/workspace-menu', 'T-027'],
  ['apps/web/src/features/testing/bot-form-drawer.tsx', '../watchlist/token-groups', 'T-027'],
  ['apps/web/src/features/testing/testing-page.tsx', '../trading/signal-trading-ui', 'T-027'],
  ['apps/web/src/features/testing/testing-page.tsx', '../trading/trading-section-layout', 'T-027'],
  ['apps/web/src/features/testing/testing-page.tsx', '../workspace/workspace-menu', 'T-027'],
  ['apps/web/src/features/trade/token-trade-drawer.tsx', '../trading/signal-trading-ui', 'T-027'],
  ['apps/web/src/features/trade/token-trade-drawer.tsx', '../workspace/signal-icons', 'T-027'],
  [
    'apps/web/src/features/trading/signal-trading-overview.tsx',
    '../operations/manual-operation-dialog',
    'T-027',
  ],
  ['apps/web/src/features/trading/signal-trading-ui.test.tsx', '../sandbox/sandbox-api', 'T-027'],
  ['apps/web/src/features/trading/trading-page.tsx', '../journal/signal-journal-page', 'T-027'],
  ['apps/web/src/features/trading/trading-page.tsx', '../orders/signal-orders-page', 'T-027'],
  ['apps/web/src/features/trading/trading-page.tsx', '../sandbox/sandbox-v2-page', 'T-027'],
  [
    'apps/web/src/features/trading/trading-page.tsx',
    '../statistics/crypto-statistics-page',
    'T-027',
  ],
  [
    'apps/web/src/features/trading/trading-page.tsx',
    '../statistics/signal-crypto-statistics-page',
    'T-027',
  ],
  ['apps/web/src/features/trading/trading-page.tsx', '../testing/testing-page', 'T-027'],
  [
    'apps/web/src/features/trading/use-signal-trading-counts.ts',
    '../journal/signal-journal-query',
    'T-027',
  ],
  [
    'apps/web/src/features/trading/use-signal-trading-counts.ts',
    '../orders/signal-orders-query',
    'T-027',
  ],
  ['apps/web/src/features/trading/use-signal-trading-counts.ts', '../sandbox/sandbox-api', 'T-027'],
  ['apps/web/src/features/vault/vault-page.tsx', '../workspace/signal-icons', 'T-027'],
  ['apps/web/src/features/vault/vault-page.tsx', '../workspace/signal-overlays', 'T-027'],
  ['apps/web/src/features/vault/vault-page.tsx', '../workspace/signal-utils', 'T-027'],
  ['apps/web/src/features/vault/vault-page.tsx', '../workspace/workspace-menu', 'T-027'],
  ['apps/web/src/features/watchlist/watchlist-page.tsx', '../trading/signal-trading-ui', 'T-027'],
  [
    'apps/web/src/features/watchlist/watchlist-page.tsx',
    '../trading/trading-section-layout',
    'T-027',
  ],
  [
    'apps/web/src/features/watchlist/watchlist-page.tsx',
    '../trading/use-signal-trading-counts',
    'T-027',
  ],
];

// T-005 thin composition wrapper + T-027 upstream compatibility edges (components/lib -> features).
// Recommended follow-up: move composition into app/router.tsx (or pass pages via props);
// do not add new entries here without review (each entry requires a ticket).
const COMPONENT_FEATURE_COMPOSITION_ALLOWLIST = [
  ['apps/web/src/components/robots-tab.tsx', '@/features/testing/testing-page', 'T-005'],
  ['apps/web/src/lib/app-lock.tsx', '@/features/auth/form-helpers', 'T-027'],
];

// [from (repo-relative file), import specifier, ticket]
const API_INTERNAL_CROSS_IMPORT_BASELINE = [
  [
    'apps/api/src/modules/accounting/portfolio.service.ts',
    '../market-data/geckoterminal.client',
    'T-019',
  ],
  [
    'apps/api/src/modules/accounting/portfolio.service.ts',
    '../market-data/coingecko.client',
    'T-019',
  ],
  ['apps/api/src/modules/imports/import-auth.hook.ts', '../auth/auth.constants', 'T-019'],
  [
    'apps/api/src/modules/reconciliation/onchain-indexer.service.ts',
    '../swap/swap-allowlists',
    'T-019',
  ],
  [
    'apps/api/src/modules/reconciliation/onchain-indexer.service.ts',
    '../swap/token-registry',
    'T-019',
  ],
  [
    'apps/api/src/modules/reconciliation/reconciliation.service.ts',
    '../swap/token-registry',
    'T-019',
  ],
  [
    'apps/api/src/modules/sandbox/sandbox-data.service.ts',
    '../market-data/binance.client',
    'T-019',
  ],
  [
    'apps/api/src/modules/sandbox/sandbox-data.service.ts',
    '../market-data/coingecko.client',
    'T-019',
  ],
  [
    'apps/api/src/modules/sandbox/sandbox-data.service.ts',
    '../market-data/geckoterminal.client',
    'T-019',
  ],
  [
    'apps/api/src/modules/trading-bots/bot-runner.service.ts',
    '../accounting/report-period',
    'T-019',
  ],
  [
    'apps/api/src/modules/trading-bots/trading-bots.service.ts',
    '../accounting/report-period',
    'T-019',
  ],
  ['apps/api/src/modules/finance/finance.summary.ts', '../accounting/report-period', 'T-027'],
  ['apps/api/src/modules/health-data/health-date.ts', '../accounting/report-period', 'T-027'],
  [
    'apps/api/src/modules/trading-bots/trading-bots.stats.ts',
    '../accounting/report-period',
    'T-027',
  ],
];

// Public auth API used by controllers in other modules (types/decorators only).
const API_PUBLIC_AUTH_FILES = new Set([
  'auth/auth.types',
  'auth/current-auth.decorator',
  'auth/public.decorator',
]);

// [path (repo-relative), current line limit, ticket]
// Refreshed in T-027 after merging origin/main (120 commits, Signal/UI 2.0/Health/Sandbox V2):
// limits equal current actual sizes; pre-existing upstream files remain unchanged and any growth
// triggers max-lines warning. Do not raise limits without splitting the file.
const FILE_SIZE_BASELINE = [
  ['apps/web/src/features/trade/token-trade-drawer.tsx', 3907, 'T-027'],
  ['apps/api/test/swap.e2e.spec.ts', 3806, 'T-027'],
  ['apps/api/src/modules/health-data/health-content.ts', 2890, 'T-027'],
  ['apps/api/test/accounting.e2e.spec.ts', 2672, 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-v2-report.tsx', 1836, 'T-027'],
  ['apps/e2e/tests/health.spec.ts', 1641, 'T-027'],
  ['apps/e2e/tests/signal-p0-order-tasks.spec.ts', 1511, 'T-027'],
  ['apps/api/test/sandbox-replays.e2e.spec.ts', 1382, 'T-027'],
  ['apps/web/src/features/tasks/task-dialog.tsx', 1375, 'T-027'],
  ['apps/web/src/features/notes/note-drawer.tsx', 1372, 'T-027'],
  ['apps/web/src/features/vault/vault-page.tsx', 1372, 'T-027'],
  ['apps/web/src/features/dashboard/signal-dashboard.tsx', 1344, 'T-027'],
  ['apps/api/test/health-data.e2e.spec.ts', 1297, 'T-027'],
  ['apps/api/test/finance.e2e.spec.ts', 1214, 'T-027'],
  ['apps/e2e/tests/sandbox-v2.spec.ts', 1205, 'T-027'],
  ['apps/web/src/features/finance/signal-finance-operation-modal.tsx', 1180, 'T-027'],
  ['apps/web/src/features/watchlist/watchlist-page.tsx', 1161, 'T-027'],
  ['packages/sandbox-core/src/paper/ledger.ts', 1150, 'T-027'],
  ['apps/web/src/features/testing/testing-page.tsx', 1114, 'T-027'],
  ['apps/web/src/features/files/files-page.tsx', 1105, 'T-027'],
  ['packages/sandbox-core/src/paper/ledger.test.ts', 1104, 'T-027'],
  ['apps/api/src/modules/accounting/reporting.service.ts', 1052, 'T-027'],
  ['apps/web/src/features/finance/signal-finance-shared.tsx', 1019, 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-v2-wizard.tsx', 1008, 'T-027'],
  ['apps/web/src/features/statistics/crypto-statistics-page.tsx', 946, 'T-027'],
  ['apps/web/src/features/trading/signal-overview-page.tsx', 946, 'T-027'],
  ['apps/api/test/swap-reconciler.e2e.spec.ts', 933, 'T-027'],
  ['apps/api/src/modules/accounting/trade-groups.service.ts', 910, 'T-027'],
  ['packages/strategies/src/contract.test.ts', 892, 'T-027'],
  ['apps/api/src/modules/accounting/statistics.service.ts', 863, 'T-027'],
  ['apps/api/src/modules/finance/finance-import.service.ts', 861, 'T-027'],
  ['apps/api/test/imports.e2e.spec.ts', 855, 'T-027'],
  ['apps/web/src/features/settings/interface-settings-page.tsx', 852, 'T-027'],
  ['apps/web/src/features/testing/bot-detail-drawer.tsx', 848, 'T-027'],
  ['apps/api/test/trading-bots.e2e.spec.ts', 840, 'T-027'],
  ['packages/contracts/src/sandbox/sandbox.ts', 840, 'T-027'],
  ['apps/web/src/features/health/health-workouts.tsx', 822, 'T-027'],
  ['apps/api/src/modules/trading-bots/bot-runner.service.ts', 815, 'T-027'],
  ['apps/web/src/features/settings/system-status-page.tsx', 815, 'T-027'],
  ['apps/web/src/features/health/health-statistics.tsx', 805, 'T-027'],
  ['packages/sandbox-core/src/paper/paper-runner.ts', 803, 'T-027'],
  ['apps/web/src/features/dashboard/dashboard-page.tsx', 795, 'T-027'],
  ['apps/web/src/features/finance/finance-dialogs.tsx', 781, 'T-027'],
  ['apps/api/src/modules/tasks/tasks.service.ts', 768, 'T-027'],
  ['apps/api/src/modules/imports/notion-import.parser.ts', 757, 'T-027'],
  ['apps/api/src/modules/sandbox/sandbox-replay.repository.ts', 755, 'T-027'],
  ['apps/web/src/features/operations/manual-operation-dialog.tsx', 750, 'T-027'],
  ['apps/web/src/features/settings/finance-settings-page.tsx', 750, 'T-027'],
  ['apps/web/src/features/trade/trade-drawer-ui.tsx', 749, 'T-027'],
  ['apps/api/src/modules/reconciliation/reconciliation.service.ts', 715, 'T-027'],
  ['apps/web/src/features/finance/finance-overview.tsx', 707, 'T-027'],
  ['apps/web/src/features/settings/ai-settings-page.tsx', 705, 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-replay-tab.tsx', 697, 'T-027'],
  ['apps/web/src/app/router.tsx', 695, 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-v2-journal.tsx', 685, 'T-027'],
  ['apps/api/test/token-settings.e2e.spec.ts', 682, 'T-027'],
  ['apps/api/src/modules/sandbox/sandbox-replay.service.spec.ts', 681, 'T-027'],
  ['apps/web/src/features/tasks/task-calendar.tsx', 674, 'T-027'],
  ['apps/api/test/watchlist-groups.e2e.spec.ts', 673, 'T-027'],
  ['apps/e2e/tests/ui-v2-trading-overview.spec.ts', 673, 'T-027'],
  ['apps/web/src/components/ui/icons.tsx', 660, 'T-027'],
  ['apps/api/test/phase5.e2e.spec.ts', 658, 'T-027'],
  ['apps/web/src/features/settings/signal-settings-frame.tsx', 658, 'T-027'],
  ['apps/api/src/modules/reconciliation/onchain-indexer.service.ts', 655, 'T-027'],
  ['apps/web/src/features/finance/finance-page.tsx', 650, 'T-027'],
  ['apps/api/src/modules/swap/swap-reconciler.service.ts', 649, 'T-027'],
  ['apps/web/src/components/nexter-logo-engine.ts', 649, 'T-027'],
  ['apps/api/src/modules/swap/evm-rpc.service.ts', 646, 'T-027'],
  ['apps/web/src/features/sandbox/sandbox-replay-detail.tsx', 643, 'T-027'],
  ['packages/sandbox-core/src/paper/metrics.test.ts', 643, 'T-027'],
  ['apps/web/src/features/tasks/tasks-page.tsx', 639, 'T-027'],
  ['apps/web/src/features/trading/trading-overview-command-positions.tsx', 639, 'T-027'],
  ['apps/api/test/auth.e2e.spec.ts', 625, 'T-027'],
  ['packages/sandbox-core/src/paper/report.ts', 614, 'T-027'],
  ['apps/web/src/features/finance/signal-finance-overview.tsx', 610, 'T-027'],
  ['apps/e2e/tests/ui-v2-stage2b.spec.ts', 603, 'T-027'],
  ['packages/contracts/src/sandbox/sandbox.test.ts', 602, 'T-027'],
];

assertBaselineEntries('FEATURE_CROSS_IMPORT_BASELINE', FEATURE_CROSS_IMPORT_BASELINE);
assertBaselineEntries(
  'COMPONENT_FEATURE_COMPOSITION_ALLOWLIST',
  COMPONENT_FEATURE_COMPOSITION_ALLOWLIST,
);
assertBaselineEntries('API_INTERNAL_CROSS_IMPORT_BASELINE', API_INTERNAL_CROSS_IMPORT_BASELINE);
for (const entry of FILE_SIZE_BASELINE) {
  if (!Array.isArray(entry) || entry.length !== 3) {
    throw new Error('FILE_SIZE_BASELINE: each entry must be [path, maxLines, ticket]');
  }
  const [path, maxLines, ticket] = entry;
  if (
    typeof path !== 'string' ||
    !(path.startsWith('apps/') || path.startsWith('packages/')) ||
    !Number.isInteger(maxLines) ||
    maxLines <= 600 ||
    typeof ticket !== 'string' ||
    !TICKET_RE.test(ticket)
  ) {
    throw new Error(`FILE_SIZE_BASELINE: invalid entry ${JSON.stringify(entry)}`);
  }
}
if (new Set(FILE_SIZE_BASELINE.map(([path]) => path)).size !== FILE_SIZE_BASELINE.length) {
  throw new Error('FILE_SIZE_BASELINE: duplicate path');
}

export const boundariesBaselineCounts = Object.freeze({
  featureCrossImports: FEATURE_CROSS_IMPORT_BASELINE.length,
  apiInternalCrossImports: API_INTERNAL_CROSS_IMPORT_BASELINE.length,
  componentCompositionAllowlist: COMPONENT_FEATURE_COMPOSITION_ALLOWLIST.length,
  fileSizeBaseline: FILE_SIZE_BASELINE.length,
});

const featureCrossImportKeys = new Set(
  FEATURE_CROSS_IMPORT_BASELINE.map(([from, to]) => edgeKey(from, to)),
);
const componentCompositionKeys = new Set(
  COMPONENT_FEATURE_COMPOSITION_ALLOWLIST.map(([from, to]) => edgeKey(from, to)),
);
const apiInternalCrossImportKeys = new Set(
  API_INTERNAL_CROSS_IMPORT_BASELINE.map(([from, to]) => edgeKey(from, to)),
);

const sandboxCorePkg = JSON.parse(
  readFileSync(resolve(repoRoot, 'packages/sandbox-core/package.json'), 'utf8'),
);
const SANDBOX_CORE_ALLOWED_PACKAGES = new Set([
  ...Object.keys(sandboxCorePkg.dependencies ?? {}),
  ...Object.keys(sandboxCorePkg.devDependencies ?? {}),
]);

const SANDBOX_CORE_FORBIDDEN_PATTERNS = [
  { pattern: rx('(^|[/])ai-trading([/.]|$)', 'i'), label: 'ai-trading' },
  { pattern: rx('(^|[/])trading-bots([/.]|$)', 'i'), label: 'trading-bots' },
  { pattern: rx('(^|[/])apps([/]|$)', 'i'), label: 'apps/*' },
  { pattern: rx('(^|[/])ai([/.]|$)', 'i'), label: 'AI modules' },
  { pattern: rx('(^|[/])bot-backtest', 'i'), label: 'bot backtest' },
];

const FORBIDDEN_MODULE_PATTERNS = [
  { pattern: rx('(^|[/])ai-trading([/.]|$)', 'i'), label: 'ai-trading' },
  { pattern: rx('(^|[/])trading-bots/backtest([/.]|$)', 'i'), label: 'trading-bots/backtest' },
  { pattern: rx('(^|[/])bot-backtest', 'i'), label: 'bot-backtest' },
  { pattern: rx('(^|[/])backtest-(panel|chart)([/.]|$)', 'i'), label: 'legacy backtest UI' },
];

const FEATURE_FROM_RE = rx('^apps/web/src/features/([^/]+)/');
const FEATURE_TARGET_RE = rx('^apps/web/src/features/([^/]+)(?:/|$)');
const API_MODULE_FROM_RE = rx('^apps/api/src/modules/([^/]+)/');
const API_MODULE_TARGET_RE = rx('^apps/api/src/modules/([^/]+)(?:/|$)');
const API_PUBLIC_SUFFIX_RE = rx('[.](module|service|types)$');
const STRIP_EXTENSION_RE = rx('[.](ts|tsx|js|jsx|mjs|cjs)$', 'i');

function getFilename(context) {
  if (typeof context.filename === 'string' && context.filename.length > 0) return context.filename;
  if (typeof context.getFilename === 'function') return context.getFilename();
  return '';
}

function importVisitors(handleSource) {
  const handleNode = (node) => {
    if (node && node.type === 'Literal' && typeof node.value === 'string') handleSource(node);
  };
  return {
    ImportDeclaration(node) {
      handleNode(node.source);
    },
    ExportNamedDeclaration(node) {
      if (node.source) handleNode(node.source);
    },
    ExportAllDeclaration(node) {
      handleNode(node.source);
    },
    ImportExpression(node) {
      handleNode(node.source);
    },
    CallExpression(node) {
      if (
        node.callee.type === 'Identifier' &&
        node.callee.name === 'require' &&
        node.arguments.length === 1
      ) {
        handleNode(node.arguments[0]);
      }
    },
  };
}

function resolveWebTargetRel(importerAbs, spec) {
  if (spec.startsWith('@/')) {
    return relFromRoot(resolve(repoRoot, 'apps/web/src', spec.slice(2)));
  }
  if (spec.startsWith('.')) {
    return relFromRoot(resolve(dirname(importerAbs), spec));
  }
  return null;
}

function createWebFeatureBoundaryRule() {
  return {
    meta: {
      type: 'problem',
      docs: {
        description:
          'Forbid cross-feature imports in apps/web and feature imports from components/lib (T-019).',
      },
      schema: [],
      messages: {
        crossFeature:
          "Feature '{{fromFeature}}' must not import feature '{{targetFeature}}' ({{spec}}). Use components/, lib/ or @nexter/contracts; new cross-feature edges are blocked (T-019 baseline in eslint.config.mjs).",
        commonLayer:
          "Common layer '{{layer}}' must not import feature '{{targetFeature}}' ({{spec}}). Compose features in app/ or pass pages via props; only existing allowlist entries (T-005/T-027) are permitted.",
      },
    },
    create(context) {
      const filename = getFilename(context);
      if (!filename || !isAbsolute(filename)) return {};
      const fromRel = relFromRoot(resolve(filename));
      const featureFrom = FEATURE_FROM_RE.exec(fromRel)?.[1] ?? null;
      const layer = fromRel.startsWith('apps/web/src/components/')
        ? 'components'
        : fromRel.startsWith('apps/web/src/lib/')
          ? 'lib'
          : null;
      if (!featureFrom && !layer) return {};

      return importVisitors((sourceNode) => {
        const spec = sourceNode.value;
        const targetRel = resolveWebTargetRel(resolve(filename), spec);
        if (!targetRel) return;
        const targetFeature = FEATURE_TARGET_RE.exec(targetRel)?.[1];
        if (!targetFeature) return;
        const key = edgeKey(fromRel, spec);
        if (featureFrom) {
          if (targetFeature === featureFrom) return;
          if (featureCrossImportKeys.has(key)) return;
          context.report({
            node: sourceNode,
            messageId: 'crossFeature',
            data: { fromFeature: featureFrom, targetFeature, spec },
          });
          return;
        }
        if (componentCompositionKeys.has(key)) return;
        context.report({
          node: sourceNode,
          messageId: 'commonLayer',
          data: { layer: layer ?? 'common', targetFeature, spec },
        });
      });
    },
  };
}

function createApiModuleBoundaryRule() {
  return {
    meta: {
      type: 'problem',
      docs: {
        description:
          'Forbid direct imports of internal files of another API module (T-019); public surface only.',
      },
      schema: [],
      messages: {
        internalImport:
          "Module '{{fromModule}}' imports internal file '{{target}}' of module '{{toModule}}' ({{spec}}). Import public *.service.ts / *.module.ts / *.types.ts (or documented auth public API), or move shared code to src/shared/.",
      },
    },
    create(context) {
      const filename = getFilename(context);
      if (!filename || !isAbsolute(filename)) return {};
      const fromRel = relFromRoot(resolve(filename));
      const fromModule = API_MODULE_FROM_RE.exec(fromRel)?.[1];
      if (!fromModule) return {};

      return importVisitors((sourceNode) => {
        const spec = sourceNode.value;
        if (!spec.startsWith('.')) return;
        const targetRel = relFromRoot(resolve(dirname(resolve(filename)), spec)).replace(
          STRIP_EXTENSION_RE,
          '',
        );
        const targetModule = API_MODULE_TARGET_RE.exec(targetRel)?.[1];
        if (!targetModule || targetModule === fromModule) return;
        const moduleRelative = targetRel.replace('apps/api/src/modules/', '');
        const targetBase = moduleRelative.split('/').pop() ?? '';
        const isPublic =
          API_PUBLIC_SUFFIX_RE.test(targetBase) || API_PUBLIC_AUTH_FILES.has(moduleRelative);
        if (isPublic) return;
        if (apiInternalCrossImportKeys.has(edgeKey(fromRel, spec))) return;
        context.report({
          node: sourceNode,
          messageId: 'internalImport',
          data: {
            fromModule,
            target: moduleRelative,
            toModule: targetModule,
            spec,
          },
        });
      });
    },
  };
}

function createSandboxCoreIsolationRule() {
  return {
    meta: {
      type: 'problem',
      docs: {
        description:
          'Keep packages/sandbox-core isolated from apps/*, AI, trading-bots and undeclared packages (T-019).',
      },
      schema: [],
      messages: {
        forbidden:
          "packages/sandbox-core must not import '{{spec}}' ({{label}}): sandbox-core is isolated from apps/*, AI and trading-bots.",
        escapedRelative:
          "packages/sandbox-core relative import '{{spec}}' escapes packages/sandbox-core/src — import only files inside the package.",
        undeclaredPackage:
          "packages/sandbox-core must not import undeclared package '{{spec}}' — only Node builtins and dependencies declared in packages/sandbox-core/package.json are allowed.",
      },
    },
    create(context) {
      const filename = getFilename(context);
      if (!filename || !isAbsolute(filename)) return {};
      const fromRel = relFromRoot(resolve(filename));
      if (!fromRel.startsWith('packages/sandbox-core/src/')) return {};

      return importVisitors((sourceNode) => {
        const spec = sourceNode.value;
        for (const { pattern, label } of SANDBOX_CORE_FORBIDDEN_PATTERNS) {
          if (pattern.test(spec)) {
            context.report({
              node: sourceNode,
              messageId: 'forbidden',
              data: { spec, label },
            });
            return;
          }
        }
        if (spec.startsWith('.')) {
          const targetRel = relFromRoot(resolve(dirname(resolve(filename)), spec));
          if (!targetRel.startsWith('packages/sandbox-core/src/')) {
            context.report({
              node: sourceNode,
              messageId: 'escapedRelative',
              data: { spec },
            });
          }
          return;
        }
        if (spec.startsWith('node:') || builtinModules.includes(spec)) return;
        if (SANDBOX_CORE_ALLOWED_PACKAGES.has(spec)) return;
        context.report({
          node: sourceNode,
          messageId: 'undeclaredPackage',
          data: { spec },
        });
      });
    },
  };
}

function createForbiddenModulesRule() {
  return {
    meta: {
      type: 'problem',
      docs: {
        description:
          'Forbid imports of removed modules: ai-trading, bot backtest and legacy backtest UI (ADR 0090/0098).',
      },
      schema: [],
      messages: {
        forbidden:
          "Import of removed/forbidden module '{{spec}}' ({{label}}) is blocked: AI trading, bot backtest and sandbox live/Stage 3 were removed (ADR 0090/0098).",
      },
    },
    create(context) {
      return importVisitors((sourceNode) => {
        const spec = sourceNode.value;
        for (const { pattern, label } of FORBIDDEN_MODULE_PATTERNS) {
          if (pattern.test(spec)) {
            context.report({
              node: sourceNode,
              messageId: 'forbidden',
              data: { spec, label },
            });
            return;
          }
        }
      });
    },
  };
}

const nexterPlugin = {
  rules: {
    'no-cross-feature-imports': createWebFeatureBoundaryRule(),
    'no-cross-module-internal-imports': createApiModuleBoundaryRule(),
    'sandbox-core-isolation': createSandboxCoreIsolationRule(),
    'no-forbidden-modules': createForbiddenModulesRule(),
  },
};

const fileSizeBaselineConfigs = FILE_SIZE_BASELINE.map(([path, maxLines]) => ({
  files: [path],
  rules: {
    'max-lines': ['warn', { max: maxLines, skipBlankLines: false, skipComments: false }],
  },
}));

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/drizzle/**',
      '**/*.d.ts',
      'Backups/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    plugins: {
      nexter: nexterPlugin,
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'nexter/no-cross-feature-imports': 'error',
    },
  },
  {
    files: ['apps/api/src/modules/**/*.{ts,tsx,js}'],
    rules: {
      'nexter/no-cross-module-internal-imports': 'error',
    },
  },
  {
    files: ['packages/sandbox-core/src/**/*.{ts,tsx,js,mjs,cjs}'],
    rules: {
      'nexter/sandbox-core-isolation': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    rules: {
      'nexter/no-forbidden-modules': 'error',
    },
  },
  {
    files: ['apps/**/*.{ts,tsx,js,jsx,mjs,cjs}', 'packages/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    rules: {
      'max-lines': ['warn', { max: 600, skipBlankLines: false, skipComments: false }],
    },
  },
  ...fileSizeBaselineConfigs,
  prettier,
);
