/**
 * Documentation and team-instruction gate for Nexter.
 * Zero-dependency: runs in CI without build.
 *
 * Checks:
 *  - required docs/team files exist
 *  - AGENTS.md stays within context budget
 *  - relative Markdown links in active docs resolve
 *  - .opencode adapters are in sync with agents/ (team:sync)
 *  - generated documentation indexes are up to date (docs:index)
 */
import { existsSync, statSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTeamSync } from '../team/sync-agents.mjs';
import { computeOutputs } from './index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const AGENTS_MAX_BYTES = 12 * 1024;
const AGENTS_MAX_LINES = 260;

const requiredFiles = [
  'AGENTS.md',
  'README.md',
  'docs/START_HERE.md',
  'docs/DOCS_SYSTEM.md',
  'docs/INDEX.md',
  'docs/INDEX.generated.md',
  'docs/state/CURRENT.md',
  'docs/state/BOARD.md',
  'docs/state/tasks/README.md',
  'docs/state/handoffs/README.md',
  'docs/agent/PITFALLS.md',
  'docs/agent/CONTEXT_MANIFEST.md',
  'docs/work/specs/README.md',
  'docs/work/plans/README.md',
  'docs/reference/README.md',
  'docs/reference/ARCHITECTURE.md',
  'docs/reference/DATA_MODEL.md',
  'docs/reference/API.md',
  'docs/reference/SECURITY.md',
  'docs/reference/OPERATIONS.md',
  'docs/reference/TRADING_BOTS.md',
  'docs/reference/TROUBLESHOOTING.md',
  'docs/runbooks/README.md',
  'docs/runbooks/operations.md',
  'docs/runbooks/railway.md',
  'docs/runbooks/restore.md',
  'docs/runbooks/auth-recovery.md',
  'docs/runbooks/security-incident.md',
  'docs/runbooks/swap.md',
  'docs/runbooks/swap-reconciler.md',
  'docs/runbooks/reconciliation.md',
  'docs/runbooks/notion-import.md',
  'docs/runbooks/sandbox.md',
  'docs/runbooks/clean-cutover.md',
  'docs/runbooks/audit.md',
  'docs/adr/README.md',
  'docs/adr/INDEX.md',
  'docs/archive/README.md',
  'agents/README.md',
  'agents/BOOTSTRAP.md',
  'agents/PROTOCOL.md',
  'agents/roles/team-lead.md',
  'agents/roles/analyst-architect.md',
  'agents/roles/backend-engineer.md',
  'agents/roles/frontend-engineer.md',
  'agents/roles/qa-reviewer.md',
  'agents/roles/docs-curator.md',
  'agents/roles/platform-security.md',
  'agents/templates/task.md',
  'agents/templates/handoff.md',
  'agents/templates/journal-entry.md',
  'agents/templates/spec.md',
  'agents/templates/adr.md',
  'agents/templates/audit-report.md',
  'apps/api/AGENTS.md',
  'apps/web/AGENTS.md',
];

const problems = [];
const warnings = [];

async function listMd(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listMd(full)));
    else if (e.isFile() && e.name.endsWith('.md')) out.push(full);
  }
  return out;
}

const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

const archivedOnlyPaths = [
  'docs/decisions.md',
  'docs/mega-prompt.md',
  'docs/uat.md',
  'docs/ui-redesign.md',
  'docs/superpowers',
  'docs/reviews',
  'docs/specs',
  'docs/plans',
  'docs/sandbox',
  'docs/project',
  'docs/project/agent-guide.md',
  'docs/runbooks/cleanup-0050.md',
  'docs/runbooks/sandbox-stage-3.md',
];

async function checkArchivedOnly() {
  for (const relPath of archivedOnlyPaths) {
    if (existsSync(path.join(ROOT, relPath))) {
      problems.push(`legacy path still active (move to docs/archive/): ${relPath}`);
    }
  }
}

async function checkRequired() {
  for (const f of requiredFiles) {
    if (!existsSync(path.join(ROOT, f))) problems.push(`missing required file: ${f}`);
  }
}

async function checkAgentsBudget() {
  const file = path.join(ROOT, 'AGENTS.md');
  if (!existsSync(file)) return;
  const buf = await readFile(file);
  const lines = buf.toString('utf8').split('\n').length;
  if (buf.length > AGENTS_MAX_BYTES) {
    problems.push(
      `AGENTS.md is ${buf.length} bytes (budget ${AGENTS_MAX_BYTES}). Move history/state to docs/state or docs/journal.`,
    );
  }
  if (lines > AGENTS_MAX_LINES) {
    problems.push(`AGENTS.md is ${lines} lines (budget ${AGENTS_MAX_LINES}).`);
  }
}

function stripCodeFences(content) {
  return content.replace(/```[\s\S]*?```/g, '');
}

async function activeDocFiles() {
  const files = [
    'AGENTS.md',
    'README.md',
    'docs/START_HERE.md',
    'docs/DOCS_SYSTEM.md',
    'docs/INDEX.md',
  ];
  const addTree = async (d, skip = () => false) => {
    for (const f of await listMd(path.join(ROOT, d))) {
      const r = rel(f);
      if (!skip(r)) files.push(r);
    }
  };
  await addTree('docs/state');
  await addTree('docs/journal');
  await addTree('docs/agent');
  await addTree('docs/work');
  await addTree('docs/reference');
  await addTree('agents');
  await addTree('docs/adr');
  await addTree('docs/runbooks');
  for (const f of ['apps/api/AGENTS.md', 'apps/web/AGENTS.md', 'apps/e2e/AGENTS.md']) {
    if (existsSync(path.join(ROOT, f))) files.push(f);
  }
  for (const pkg of ['contracts', 'db', 'config', 'strategies', 'sandbox-core', 'ui']) {
    const f = `packages/${pkg}/README.md`;
    if (existsSync(path.join(ROOT, f))) files.push(f);
  }
  return [...new Set(files)];
}

async function checkLinks() {
  const files = await activeDocFiles();
  for (const f of files) {
    const full = path.join(ROOT, f);
    if (!existsSync(full)) continue;
    const content = stripCodeFences(await readFile(full, 'utf8'));
    const linkRe = /\[[^\]]*\]\(([^)]+)\)/g;
    let m;
    while ((m = linkRe.exec(content))) {
      let target = m[1].trim();
      if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
      if (!target) continue;
      if (/^(https?:|mailto:|tel:|data:|#)/i.test(target)) continue;
      target = target.split(/\s+/)[0];
      if (target.startsWith('#')) continue;
      const clean = target.split('#')[0];
      if (!clean || clean.includes('$') || clean.includes('{')) continue;
      let resolved;
      try {
        resolved = clean.startsWith('/')
          ? path.join(ROOT, clean)
          : path.resolve(path.dirname(full), decodeURIComponent(clean));
      } catch {
        continue;
      }
      if (!existsSync(resolved)) {
        problems.push(`broken link in ${f}: (${m[1].trim()}) -> ${rel(resolved) || resolved}`);
      }
    }
  }
}

async function checkIndexes() {
  const outputs = await computeOutputs(ROOT);
  for (const [relPath, expected] of Object.entries(outputs)) {
    const full = path.join(ROOT, relPath);
    if (!existsSync(full)) {
      problems.push(`missing generated index: ${relPath}`);
      continue;
    }
    const actual = await readFile(full, 'utf8');
    if (actual !== expected) {
      problems.push(`generated index is out of date: ${relPath} (run pnpm docs:index)`);
    }
  }
}

async function main() {
  await checkRequired();
  await checkArchivedOnly();
  await checkAgentsBudget();
  await checkLinks();
  for (const p of await checkTeamSync(ROOT)) problems.push(`team sync: ${p}`);
  await checkIndexes();

  if (problems.length) {
    console.error(`docs:check FAILED (${problems.length}):`);
    for (const p of problems) console.error(`- ${p}`);
    process.exitCode = 1;
    return;
  }
  const agentsStat = existsSync(path.join(ROOT, 'AGENTS.md'))
    ? statSync(path.join(ROOT, 'AGENTS.md'))
    : null;
  console.log(
    `docs:check OK — AGENTS.md ${agentsStat ? agentsStat.size : 0} bytes; team docs, links and indexes verified.`,
  );
  for (const w of warnings) console.warn(`warning: ${w}`);
}

await main();
