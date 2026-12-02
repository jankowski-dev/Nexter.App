#!/usr/bin/env node
/**
 * Creates a strategy source and fixture test under packages/strategies.
 *
 * Usage: pnpm strategy:new <snake_case_key>
 * Then add the definition to src/registry.ts and run `pnpm strategy:check`.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const key = process.argv[2];
if (!key || !/^[a-z][a-z0-9_]*$/.test(key)) {
  console.error('Usage: pnpm strategy:new <snake_case_key>');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const strategiesDir = join(root, 'src', 'strategies');
mkdirSync(strategiesDir, { recursive: true });

const camel = key.replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase());
const file = join(strategiesDir, `${key}.ts`);
const testFile = join(strategiesDir, `${key}.test.ts`);
if (existsSync(file) || existsSync(testFile)) {
  console.error(`Strategy ${key} already exists`);
  process.exit(1);
}

const source = `import { z } from 'zod';
import { defineStrategy } from '../define-strategy';
import { hold } from '../types';

const paramsSchema = z.object({
  lookback: z.number().int().min(2).max(240).default(20),
});

export const ${camel} = defineStrategy({
  key: '${key}',
  version: 1,
  icon: 'beaker',
  kind: 'system',
  name: 'Новая стратегия',
  description: 'Опишите гипотезу стратегии.',
  guide: 'Опишите логику входа и выхода.',
  bestFor: 'Опишите подходящий рынок.',
  risks: 'Опишите основные риски.',
  paramFields: [
    { key: 'lookback', label: 'Окно', min: 2, max: 240, step: 1, integer: true },
  ],
  defaultParams: paramsSchema.parse({}),
  parseParams: (value) => paramsSchema.parse(value),
  evaluate: () => hold('стратегия ещё не реализована'),
});
`;

const test = `import { describe, expect, it } from 'vitest';
import { ${camel} } from './${key}';

describe('${key}', () => {
  it('has valid defaults', () => {
    expect(${camel}.parseParams(${camel}.defaultParams)).toEqual(${camel}.defaultParams);
  });
});
`;

writeFileSync(file, source);
writeFileSync(testFile, test);
console.log(`Created ${file}`);
console.log(`Created ${testFile}`);
console.log(`Add ${camel} to src/registry.ts, then run pnpm strategy:check.`);
