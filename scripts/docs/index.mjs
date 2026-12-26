/**
 * Generate documentation indexes:
 *  - docs/INDEX.generated.md — inventory of active docs, team docs and archive
 *  - docs/adr/INDEX.md — ADR index with statuses parsed from each ADR
 *
 * Usage:
 *   node scripts/docs/index.mjs          # write indexes
 *   node scripts/docs/index.mjs --check  # fail if indexes are out of date
 */
import { existsSync } from 'node:fs';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

async function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function parseFrontmatter(content) {
  if (!content.startsWith('---\n')) return {};
  const end = content.indexOf('\n---\n', 4);
  if (end === -1) return {};
  const data = {};
  for (const line of content.slice(4, end).split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    data[m[1]] = value;
  }
  return data;
}

function firstHeading(content) {
  for (const line of content.split('\n')) {
    const m = line.match(/^#\s+(.*\S)\s*$/);
    if (m) return m[1].replace(/\s+#+\s*$/, '').trim();
  }
  return '';
}

function parseDoc(root, file) {
  const content = readFileSyncSafe(file);
  const fm = parseFrontmatter(content);
  const relative = rel(root, file);
  const head = content.slice(0, 1500);
  const legacyBanner = /HISTORICAL|ARCHIVED|LEGACY ARCHIVE|NOT CURRENT/i.test(head);
  let status = fm.status || fm.type_status || '';
  if (!status) {
    if (relative.startsWith('docs/archive/')) status = 'archived';
    else if (legacyBanner) status = 'legacy';
    else status = '—';
  }
  return {
    path: relative,
    title: fm.title || firstHeading(content) || path.basename(file, '.md'),
    status,
    date: fm.date || '',
    type: fm.type || '',
  };
}

import { readFileSync } from 'node:fs';
function readFileSyncSafe(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function groupFor(p) {
  if (
    [
      'AGENTS.md',
      'README.md',
      'docs/START_HERE.md',
      'docs/DOCS_SYSTEM.md',
      'docs/INDEX.md',
    ].includes(p)
  )
    return '00 — Entry & rules';
  if (p.startsWith('docs/state/')) return '01 — Current state & board';
  if (p.startsWith('docs/journal/')) return '02 — Journal';
  if (p.startsWith('agents/')) return '03 — Team OS (agents/)';
  if (p.startsWith('docs/agent/') || p.startsWith('apps/') || p.startsWith('packages/'))
    return '04 — Local guides (apps / packages)';
  if (p.startsWith('docs/reference/')) return '05 — Reference';
  if (p.startsWith('docs/adr/')) return '06 — ADR';
  if (p.startsWith('docs/runbooks/')) return '07 — Runbooks';
  if (p.startsWith('docs/work/')) return '08 — Specs & plans (active)';
  if (p.startsWith('docs/archive/')) return '09 — Archive / historical';
  return '10 — Other docs';
}

function adrStatus(content) {
  const fm = parseFrontmatter(content);
  if (fm.status) return fm.status;
  const m =
    content.match(/^[-*]?\s*\*\*Status:?\*\*\s*:?\s*(.+)$/im) ||
    content.match(/^Status:\s*(.+)$/im);
  if (m) return m[1].replace(/\s+/g, ' ').trim().slice(0, 120);
  const section = content.match(/^##\s+Status\s*\n+([^\n#]+)/m);
  if (section) return section[1].replace(/\s+/g, ' ').trim().slice(0, 120);
  return '—';
}

export async function computeOutputs(root = ROOT) {
  const files = [
    path.join(root, 'AGENTS.md'),
    path.join(root, 'README.md'),
    ...(await walk(path.join(root, 'docs'))),
    ...(await walk(path.join(root, 'agents'))),
  ].filter((f) => existsSync(f));

  const excludes = new Set(['docs/INDEX.generated.md', 'docs/adr/INDEX.md', 'docs/adr/README.md']);
  const localGuides = [];
  for (const appDir of ['apps/api', 'apps/web', 'apps/e2e']) {
    const f = path.join(root, appDir, 'AGENTS.md');
    if (existsSync(f)) localGuides.push(f);
  }
  for (const pkg of ['contracts', 'db', 'config', 'strategies', 'sandbox-core', 'ui']) {
    const f = path.join(root, 'packages', pkg, 'README.md');
    if (existsSync(f)) localGuides.push(f);
  }
  const all = [
    ...new Set([...files.filter((f) => !f.includes(`${path.sep}apps${path.sep}`)), ...localGuides]),
  ]
    .map((f) => rel(root, f))
    .filter((p) => !excludes.has(p))
    .sort((a, b) => a.localeCompare(b));

  const docs = all.map((p) => parseDoc(root, path.join(root, p)));
  const groups = new Map();
  for (const doc of docs) {
    const g = groupFor(doc.path);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(doc);
  }

  const lines = [
    '# Index (generated)',
    '',
    '> Сгенерировано `pnpm docs:index` из файлов репозитория. Не редактировать вручную.',
    '> Курируемый путеводитель — `docs/INDEX.md`; правила — `AGENTS.md`.',
    '',
    `Всего документов: ${docs.length}.`,
    '',
  ];
  for (const g of [...groups.keys()].sort()) {
    lines.push(`## ${g}`, '', '| Документ | Заголовок | Статус | Дата |', '|---|---|---|---|');
    for (const d of groups.get(g).sort((a, b) => a.path.localeCompare(b.path))) {
      const link = path.posix.relative('docs', d.path) || path.basename(d.path);
      const href = d.path.startsWith('docs/') ? link : `../${d.path}`;
      const title = d.title.replace(/\|/g, '\\|');
      lines.push(`| [\`${d.path}\`](${href}) | ${title} | ${d.status} | ${d.date || '—'} |`);
    }
    lines.push('');
  }

  // ADR index
  const adrDir = path.join(root, 'docs', 'adr');
  const adrFiles = (await walk(adrDir))
    .filter((f) => !['README.md', 'INDEX.md'].includes(path.basename(f)))
    .sort();
  const adrRows = [];
  for (const file of adrFiles) {
    const content = readFileSyncSafe(file);
    const fm = parseFrontmatter(content);
    const name = path.basename(file);
    const numMatch = name.match(/^(\d{4})/);
    adrRows.push({
      num: numMatch ? numMatch[1] : name,
      name,
      title:
        fm.title ||
        firstHeading(content).replace(/^ADR\s+\d+\s*[—–-]\s*/i, '') ||
        name.replace(/\.md$/, ''),
      status: adrStatus(content),
    });
  }
  const adrLines = [
    '# ADR Index (generated)',
    '',
    '> Сгенерировано `pnpm docs:index`. Правила и шаблон — `docs/adr/README.md` и `agents/templates/adr.md`.',
    '',
    `Всего ADR: ${adrRows.length}.`,
    '',
    '| ADR | Название | Статус |',
    '|---|---|---|',
    ...adrRows.map(
      (r) =>
        `| [${r.num}](${r.name}) | ${r.title.replace(/\|/g, '\\|')} | ${r.status.replace(/\|/g, '\\|')} |`,
    ),
    '',
  ];

  return {
    'docs/INDEX.generated.md': lines.join('\n'),
    'docs/adr/INDEX.md': adrLines.join('\n'),
  };
}

async function main() {
  const check = process.argv.includes('--check');
  const outputs = await computeOutputs(ROOT);
  let stale = 0;
  for (const [relPath, content] of Object.entries(outputs)) {
    const full = path.join(ROOT, relPath);
    const current = existsSync(full) ? await readFile(full, 'utf8') : '';
    const same = current === content;
    if (check) {
      if (!same) {
        stale += 1;
        console.error(`out of date: ${relPath}`);
      }
    } else if (!same) {
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, content, 'utf8');
      console.log(`wrote ${relPath}`);
    } else {
      console.log(`ok    ${relPath}`);
    }
  }
  if (check) {
    if (stale) {
      console.error('Run `pnpm docs:index` to regenerate indexes.');
      process.exitCode = 1;
    } else {
      console.log('Documentation indexes are up to date.');
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
