/**
 * Sync canonical team definitions from agents/roles and agents/commands
 * into OpenCode adapters (.opencode/agents, .opencode/commands).
 *
 * Usage:
 *   node scripts/team/sync-agents.mjs          # write adapters
 *   node scripts/team/sync-agents.mjs --check  # verify adapters are in sync
 */
import { existsSync } from 'node:fs';
import { readFile, readdir, unlink, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
export const REQUIRED_ROLES = [
  'team-lead',
  'analyst-architect',
  'backend-engineer',
  'frontend-engineer',
  'qa-reviewer',
  'docs-curator',
  'platform-security',
];
const MARKER_RE = /\n?<!--\s*generated-from:\s*([^\s]+)[^>]*-->\n?$/;

function adapterBody(source, sourceRelPath) {
  const clean = source.replace(MARKER_RE, '').trimEnd();
  return `${clean}\n\n<!-- generated-from: ${sourceRelPath} — do not edit directly; run pnpm team:sync -->\n`;
}

async function listMd(dir) {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => e.name)
    .sort();
}

export async function computeTeamOutputs(root = ROOT) {
  const rolesDir = path.join(root, 'agents', 'roles');
  const commandsDir = path.join(root, 'agents', 'commands');
  const outputs = [];
  const missing = [];

  const roleFiles = await listMd(rolesDir);
  for (const role of REQUIRED_ROLES) {
    if (!roleFiles.includes(`${role}.md`)) missing.push(`agents/roles/${role}.md`);
  }
  for (const file of roleFiles) {
    const srcRel = `agents/roles/${file}`;
    const source = await readFile(path.join(rolesDir, file), 'utf8');
    outputs.push({
      sourceRel: srcRel,
      targetRel: `.opencode/agents/${file}`,
      expected: adapterBody(source, srcRel),
    });
  }

  const commandFiles = await listMd(commandsDir);
  for (const file of commandFiles) {
    const srcRel = `agents/commands/${file}`;
    const source = await readFile(path.join(commandsDir, file), 'utf8');
    outputs.push({
      sourceRel: srcRel,
      targetRel: `.opencode/commands/${file}`,
      expected: adapterBody(source, srcRel),
    });
  }
  return { outputs, missing };
}

export async function checkTeamSync(root = ROOT) {
  const problems = [];
  const { outputs, missing } = await computeTeamOutputs(root);
  for (const rel of missing) problems.push(`missing role source: ${rel}`);
  for (const { sourceRel, targetRel, expected } of outputs) {
    const targetPath = path.join(root, targetRel);
    if (!existsSync(targetPath)) {
      problems.push(`missing adapter: ${targetRel} (source: ${sourceRel})`);
      continue;
    }
    const actual = await readFile(targetPath, 'utf8');
    if (actual !== expected) problems.push(`out of sync: ${targetRel} != ${sourceRel}`);
  }
  return problems;
}

export async function writeTeamAdapters(root = ROOT) {
  const { outputs, missing } = await computeTeamOutputs(root);
  for (const { targetRel, expected } of outputs) {
    const targetPath = path.join(root, targetRel);
    await mkdir(path.dirname(targetPath), { recursive: true });
    let changed = true;
    if (existsSync(targetPath)) {
      changed = (await readFile(targetPath, 'utf8')) !== expected;
    }
    if (changed) await writeFile(targetPath, expected, 'utf8');
    console.log(`${changed ? 'wrote' : 'ok   '} ${targetRel}`);
  }
  for (const rel of missing) console.error(`MISSING source role: ${rel}`);
  return missing.length === 0;
}

async function main() {
  const check = process.argv.includes('--check');
  if (check) {
    const problems = await checkTeamSync(ROOT);
    if (problems.length) {
      console.error('Team adapters are out of sync:');
      for (const p of problems) console.error(`- ${p}`);
      console.error('Run: pnpm team:sync');
      process.exitCode = 1;
    } else {
      console.log('Team adapters are in sync with agents/.');
    }
    return;
  }
  const ok = await writeTeamAdapters(ROOT);
  if (!ok) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
