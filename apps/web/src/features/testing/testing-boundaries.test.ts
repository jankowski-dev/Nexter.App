import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const featureDir = dirname(fileURLToPath(import.meta.url));
const featuresRoot = resolve(featureDir, '..');
const webSrc = resolve(featureDir, '../..');

function featureSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      files.push(...featureSourceFiles(join(dir, entry.name)));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      files.push(join(dir, entry.name));
    }
  }
  return files;
}

function importedSpecifiers(source: string): string[] {
  return [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
}

function importsFeature(source: string, feature: string): string[] {
  return importedSpecifiers(source).filter((specifier) => {
    if (specifier.startsWith(`@/features/${feature}`)) return true;
    return specifier.startsWith('.') && specifier.split('/').includes(feature);
  });
}

describe('cross-feature imports (T-005)', () => {
  it('keeps features other than testing from importing features/testing', () => {
    const offenders: string[] = [];
    for (const entry of readdirSync(featuresRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'testing') continue;
      for (const file of featureSourceFiles(join(featuresRoot, entry.name))) {
        const found = importsFeature(readFileSync(file, 'utf8'), 'testing');
        if (found.length > 0) {
          offenders.push(`${file.slice(webSrc.length + 1)} -> ${found.join(', ')}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps features/testing from importing features/sandbox', () => {
    const offenders: string[] = [];
    for (const file of featureSourceFiles(featureDir)) {
      const found = importsFeature(readFileSync(file, 'utf8'), 'sandbox');
      if (found.length > 0) {
        offenders.push(`${file.slice(webSrc.length + 1)} -> ${found.join(', ')}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
