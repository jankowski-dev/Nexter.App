import { describe, expect, it } from 'vitest';
import { isLockShortcut } from './lock-shortcut';

const base = {
  key: 'l',
  shiftKey: true,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: { tagName: 'DIV', isContentEditable: false },
};

describe('isLockShortcut', () => {
  it('accepts Shift+L', () => {
    expect(isLockShortcut(base)).toBe(true);
    expect(isLockShortcut({ ...base, key: 'L' })).toBe(true);
  });

  it('accepts the physical L key on a non-Latin keyboard layout', () => {
    expect(isLockShortcut({ ...base, key: 'Д', code: 'KeyL' })).toBe(true);
  });

  it('ignores L without Shift and other modifiers', () => {
    expect(isLockShortcut({ ...base, shiftKey: false })).toBe(false);
    expect(isLockShortcut({ ...base, ctrlKey: true })).toBe(false);
    expect(isLockShortcut({ ...base, metaKey: true })).toBe(false);
    expect(isLockShortcut({ ...base, altKey: true })).toBe(false);
  });

  it('does not fire while typing', () => {
    expect(
      isLockShortcut({ ...base, target: { tagName: 'INPUT', isContentEditable: false } }),
    ).toBe(false);
    expect(
      isLockShortcut({ ...base, target: { tagName: 'TEXTAREA', isContentEditable: false } }),
    ).toBe(false);
    expect(
      isLockShortcut({ ...base, target: { tagName: 'SELECT', isContentEditable: false } }),
    ).toBe(false);
    expect(isLockShortcut({ ...base, target: { tagName: 'DIV', isContentEditable: true } })).toBe(
      false,
    );
  });
});
