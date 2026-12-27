import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const toPosix = (value) => value.split(sep).join('/');

const SCAN_DIRS = [
  'apps/web/src',
  'apps/web/public',
  'apps/api/src',
  'apps/api/test',
  'packages/contracts/src',
  'apps/e2e/tests',
];
const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.html']);

// Migration code is allowed to name the removed themes and storage key so it can
// rewrite/clean them once. Everything else (hooks, flags, CSS selectors, tests)
// must not mention the removed presentation layers.
const MIGRATION_FILES = new Set([
  'apps/web/public/theme.js',
  'apps/web/src/lib/ui-preferences.ts',
  'apps/web/src/lib/ui-preferences.test.ts',
]);

const RULES = [
  { id: 'ui-v2-flag', source: 'UI_V2', flags: '' },
  { id: 'ui-v2-camel', source: 'uiV2', flags: '' },
  { id: 'ui-v2-file', source: 'ui-v2', flags: 'i' },
  { id: 'ui2-name', source: 'ui2', flags: 'i' },
  { id: 'design-skin-hook', source: 'useStudioDesign|useSignalDesign', flags: '' },
  { id: 'design-provider', source: 'DesignProvider|DesignSkin|useDesignSkin', flags: '' },
  { id: 'scope-provider', source: 'Ui2ScopeProvider|useUi2Scope|Ui2Scope', flags: '' },
  { id: 'data-ui-attr', source: 'data-ui', flags: '' },
  {
    id: 'legacy-ui-version',
    source: 'nexter-ui-version',
    flags: '',
    allowInMigrationFiles: true,
  },
  { id: 'studio-design-attr', source: 'data-design\\s*=\\s*[\'"]studio[\'"]', flags: 'i' },
  { id: 'studio-token', source: 'studio', flags: 'i', allowInMigrationFiles: true },
];

function collectFiles(dir, files = []) {
  const absolute = resolve(repoRoot, dir);
  let entries;
  try {
    entries = readdirSync(absolute);
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = resolve(absolute, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      collectFiles(toPosix(relative(repoRoot, full)), files);
      continue;
    }
    if (SCAN_EXTENSIONS.has(extname(entry))) files.push(full);
  }
  return files;
}

const files = SCAN_DIRS.flatMap((dir) => collectFiles(dir));
const violations = [];

for (const file of files) {
  const rel = toPosix(relative(repoRoot, file));
  const content = readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);
  for (const rule of RULES) {
    if (rule.allowInMigrationFiles && MIGRATION_FILES.has(rel)) continue;
    const regex = new RegExp(rule.source, `${rule.flags}g`);
    for (let index = 0; index < lines.length; index += 1) {
      const lineText = lines[index];
      regex.lastIndex = 0;
      const match = regex.exec(lineText);
      if (!match) continue;
      const column = match.index + 1;
      violations.push({
        file: rel,
        line: index + 1,
        column,
        rule: rule.id,
        text: lineText.trim().slice(0, 160),
      });
    }
  }
}

if (violations.length > 0) {
  console.error(`Signal-only guard failed: ${violations.length} forbidden token(s) found.`);
  for (const violation of violations) {
    console.error(
      `${violation.file}:${violation.line}:${violation.column} [${violation.rule}] ${violation.text}`,
    );
  }
  process.exit(1);
}

console.log(`Signal-only guard passed (${files.length} files scanned).`);
