import type { StrategyDefinition } from './types';

/**
 * Registers one code-defined strategy and validates the invariants every
 * strategy shares. The registry itself rejects duplicate keys.
 */
export function defineStrategy(definition: StrategyDefinition): StrategyDefinition {
  if (!/^[a-z][a-z0-9_]*$/.test(definition.key)) {
    throw new Error(`Invalid strategy key "${definition.key}"`);
  }
  if (!Number.isInteger(definition.version) || definition.version < 1) {
    throw new Error(`Strategy ${definition.key} needs a positive integer version`);
  }
  if (definition.name.trim().length === 0) {
    throw new Error(`Strategy ${definition.key} needs a name`);
  }
  if (definition.paramFields.length === 0) {
    throw new Error(`Strategy ${definition.key} needs at least one parameter field`);
  }

  const parsedDefaults = definition.parseParams(definition.defaultParams);
  if (JSON.stringify(parsedDefaults) !== JSON.stringify(definition.defaultParams)) {
    throw new Error(`Strategy ${definition.key} defaults do not survive parseParams`);
  }

  return definition;
}
