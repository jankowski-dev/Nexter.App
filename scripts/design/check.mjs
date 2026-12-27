import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const designsDir = join(repoRoot, 'apps/web/src/designs');
const DESIGN_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const RESERVED_IDS = new Set(['studio', 'ui2', 'ui-v2', 'legacy']);
const ALLOWED_THEMES = new Set(['light', 'dark']);

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function findMatchingBrace(css, openIndex) {
  let depth = 0;
  let quote = null;
  for (let i = openIndex; i < css.length; i += 1) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitSelectors(selector) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const ch of selector) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function lineAt(css, index) {
  return css.slice(0, index).split('\n').length;
}

function validateScopedCss(css, designId, errors, file) {
  const clean = stripComments(css);
  const scopeSingle = `html[data-design='${designId}']`;
  const scopeDouble = `html[data-design="${designId}"]`;
  const scoped = (selector) => selector.startsWith(scopeSingle) || selector.startsWith(scopeDouble);

  function scan(source, baseOffset = 0) {
    let i = 0;
    while (i < source.length) {
      while (i < source.length && /\s/.test(source[i])) i += 1;
      if (i >= source.length) break;
      const open = source.indexOf('{', i);
      const semicolon = source.indexOf(';', i);
      if (semicolon !== -1 && (open === -1 || semicolon < open)) {
        const statement = source.slice(i, semicolon).trim();
        if (/^@import\b/i.test(statement)) {
          errors.push(
            `${file}:${lineAt(css, baseOffset + i)}: @import is not allowed in design styles`,
          );
        }
        i = semicolon + 1;
        continue;
      }
      if (open === -1) break;
      const header = source.slice(i, open).trim();
      const close = findMatchingBrace(source, open);
      if (close === -1) {
        errors.push(
          `${file}:${lineAt(css, baseOffset + i)}: unbalanced braces in ${header || 'rule'}`,
        );
        break;
      }
      const body = source.slice(open + 1, close);
      if (header.startsWith('@')) {
        if (/^@(media|supports|layer|container)\b/i.test(header)) {
          scan(body, baseOffset + open + 1);
        } else if (/^@(keyframes|-webkit-keyframes|font-face|property)\b/i.test(header)) {
          // Allowed unscoped at-rules.
        } else {
          errors.push(
            `${file}:${lineAt(css, baseOffset + i)}: unsupported at-rule "${header.split(/\s/)[0]}"`,
          );
        }
      } else {
        for (const selector of splitSelectors(header)) {
          if (!scoped(selector)) {
            errors.push(
              `${file}:${lineAt(css, baseOffset + i)}: selector must start with ${scopeSingle}: ${selector.slice(0, 100)}`,
            );
          }
        }
      }
      i = close + 1;
    }
  }

  scan(clean);
}

function validateManifest(folder, manifest, errors, file) {
  if (!manifest || typeof manifest !== 'object') {
    errors.push(`${file}: invalid JSON object`);
    return;
  }
  if (manifest.id !== folder) {
    errors.push(`${file}: id "${manifest.id}" must match folder "${folder}"`);
  }
  if (!DESIGN_ID_PATTERN.test(manifest.id ?? '')) {
    errors.push(`${file}: invalid id "${manifest.id}" (expected ${DESIGN_ID_PATTERN})`);
  }
  if (RESERVED_IDS.has(manifest.id)) {
    errors.push(`${file}: id "${manifest.id}" is reserved`);
  }
  for (const key of ['name', 'description', 'version']) {
    if (typeof manifest[key] !== 'string' || manifest[key].trim() === '') {
      errors.push(`${file}: "${key}" must be a non-empty string`);
    }
  }
  if (
    !Array.isArray(manifest.themes) ||
    manifest.themes.length === 0 ||
    manifest.themes.some((theme) => !ALLOWED_THEMES.has(theme))
  ) {
    errors.push(`${file}: "themes" must be a non-empty subset of light/dark`);
  }
}

function stripCodeComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const errors = [];
const designDirs = readdirSync(designsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((name) => existsSync(join(designsDir, name, 'manifest.json')))
  .sort();

if (!designDirs.includes('signal'))
  errors.push('apps/web/src/designs: built-in "signal" design is missing');

const report = [];
for (const id of designDirs) {
  const dir = join(designsDir, id);
  const manifestPath = join(dir, 'manifest.json');
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    errors.push(
      `apps/web/src/designs/${id}/manifest.json: ${error instanceof Error ? error.message : String(error)}`,
    );
    continue;
  }
  validateManifest(id, manifest, errors, `apps/web/src/designs/${id}/manifest.json`);

  const indexFile = ['index.tsx', 'index.ts'].find((name) => existsSync(join(dir, name)));
  if (!indexFile) {
    errors.push(`apps/web/src/designs/${id}: index.tsx is missing`);
    continue;
  }
  const code = stripCodeComments(readFileSync(join(dir, indexFile), 'utf8'));
  if (!/export\s+const\s+design\b/.test(code)) {
    errors.push(`apps/web/src/designs/${id}/${indexFile}: must export "design"`);
  }

  if (id !== 'signal') {
    for (const [label, pattern] of [
      ['@/lib/api import', /from\s+['"]@\/lib\/api(?:['"/])/],
      ['fetch call', /\bfetch\s*\(/],
      ['useStudioDesign/useSignalDesign', /\b(?:useStudioDesign|useSignalDesign)\s*\(/],
    ]) {
      if (pattern.test(code)) {
        errors.push(`apps/web/src/designs/${id}/${indexFile}: forbidden ${label}`);
      }
    }
  }

  const stylePath = join(dir, 'styles.css');
  const hasStyles = existsSync(stylePath) && statSync(stylePath).size > 0;
  if (id !== 'signal') {
    if (!hasStyles) {
      errors.push(`apps/web/src/designs/${id}: styles.css is missing or empty`);
    } else {
      const css = readFileSync(stylePath, 'utf8');
      validateScopedCss(css, id, errors, `apps/web/src/designs/${id}/styles.css`);
    }
    if (!/import\s+['"]\.\/styles\.css['"]/.test(code)) {
      errors.push(`apps/web/src/designs/${id}/${indexFile}: must import "./styles.css"`);
    }
  }
  report.push(`${id}${id === 'signal' ? ' (built-in)' : ''}`);
}

if (errors.length > 0) {
  console.error(`design:check failed — ${errors.length} error(s):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`design:check OK — ${designDirs.length} design(s): ${report.join(', ')}`);
