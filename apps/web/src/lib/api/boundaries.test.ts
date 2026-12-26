import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const apiDir = dirname(fileURLToPath(import.meta.url));

function moduleFiles(): string[] {
  return readdirSync(apiDir).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));
}

function importSources(file: string): string[] {
  const content = readFileSync(join(apiDir, file), 'utf8');
  return [...content.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]);
}

describe('lib/api module boundaries', () => {
  it('keeps core free of local module imports', () => {
    const localImports = importSources('core.ts').filter((source) => source.startsWith('./'));
    expect(localImports).toEqual([]);
  });

  it('lets domain modules import only core, never sibling domains or index', () => {
    const domains = moduleFiles().filter((file) => file !== 'core.ts' && file !== 'index.ts');
    expect(domains.length).toBeGreaterThan(0);

    for (const file of domains) {
      const localImports = importSources(file).filter((source) => source.startsWith('.'));
      for (const source of localImports) {
        expect(source, `${file} must only import ./core`).toBe('./core');
      }
    }
  });

  it('re-exports every domain module from index', () => {
    const indexImports = importSources('index.ts');
    expect(indexImports).toContain('./core');

    const domains = moduleFiles().filter((file) => file !== 'core.ts' && file !== 'index.ts');
    for (const file of domains) {
      const specifier = `./${file.replace(/\.ts$/, '')}`;
      expect(indexImports, `index.ts must re-export ${specifier}`).toContain(specifier);
    }
  });
});
