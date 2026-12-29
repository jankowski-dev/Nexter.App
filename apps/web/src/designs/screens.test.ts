import { describe, expect, it } from 'vitest';
import { resolveDesignScreenId } from './screens';

describe('resolveDesignScreenId', () => {
  it('maps the four standalone sections to their screen ids', () => {
    expect(resolveDesignScreenId('/tasks')).toBe('tasks');
    expect(resolveDesignScreenId('/notes')).toBe('notes');
    expect(resolveDesignScreenId('/secrets')).toBe('secrets');
    expect(resolveDesignScreenId('/files')).toBe('files');
  });

  it('no longer maps the removed workspace routes', () => {
    for (const path of [
      '/workspace',
      '/workspace/tasks',
      '/workspace/notes',
      '/workspace/secrets',
      '/workspace/files',
    ]) {
      expect(resolveDesignScreenId(path)).toBeNull();
    }
  });
});
