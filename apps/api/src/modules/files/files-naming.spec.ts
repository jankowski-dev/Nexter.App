import { describe, expect, it } from 'vitest';
import { normalizeFileName, normalizeFolderName, uniqueFileName } from './files-naming';

describe('file naming helpers', () => {
  it('normalizes valid file names (trim, collapse whitespace, strip control chars)', () => {
    expect(normalizeFileName('  Отчёт   2026.pdf  ')).toEqual({ ok: true, name: 'Отчёт 2026.pdf' });
    expect(normalizeFileName('a\u0000b\nc.txt')).toEqual({ ok: true, name: 'abc.txt' });
  });

  it('rejects empty file names and forbidden characters', () => {
    expect(normalizeFileName('   ')).toMatchObject({ ok: false, code: 'FILE_NAME_REQUIRED' });
    expect(normalizeFileName('')).toMatchObject({ ok: false, code: 'FILE_NAME_REQUIRED' });
    for (const bad of [
      '.',
      '..',
      'a/b.txt',
      'a\\b.txt',
      'a:b.txt',
      'a*b.txt',
      'a?b.txt',
      'a"b.txt',
      'a<b.txt',
      'a>b.txt',
      'a|b.txt',
    ]) {
      expect(normalizeFileName(bad), bad).toMatchObject({ ok: false, code: 'FILE_NAME_INVALID' });
    }
  });

  it('enforces the length limits for files (255) and folders (120)', () => {
    expect(normalizeFileName('a'.repeat(255))).toEqual({ ok: true, name: 'a'.repeat(255) });
    expect(normalizeFileName('a'.repeat(256))).toMatchObject({
      ok: false,
      code: 'FILE_NAME_INVALID',
    });
    expect(normalizeFolderName('a'.repeat(120))).toEqual({ ok: true, name: 'a'.repeat(120) });
    expect(normalizeFolderName('a'.repeat(121))).toMatchObject({
      ok: false,
      code: 'FOLDER_NAME_INVALID',
    });
    expect(normalizeFolderName('  ')).toMatchObject({ ok: false, code: 'FOLDER_NAME_REQUIRED' });
    expect(normalizeFolderName('..')).toMatchObject({ ok: false, code: 'FOLDER_NAME_INVALID' });
    expect(normalizeFolderName('a/b')).toMatchObject({ ok: false, code: 'FOLDER_NAME_INVALID' });
    expect(normalizeFolderName('  Мои   файлы ')).toEqual({ ok: true, name: 'Мои файлы' });
  });

  it('adds a numeric suffix to duplicate upload names case-insensitively', () => {
    expect(uniqueFileName('report.pdf', [])).toBe('report.pdf');
    expect(uniqueFileName('report.pdf', ['report.pdf'])).toBe('report (2).pdf');
    expect(uniqueFileName('report.pdf', ['REPORT.PDF', 'Report (2).PDF'])).toBe('report (3).pdf');
    expect(uniqueFileName('notes', ['notes'])).toBe('notes (2)');
    expect(uniqueFileName('archive.tar.gz', ['archive.tar.gz'])).toBe('archive.tar (2).gz');
  });
});
