import { describe, expect, it } from 'vitest';
import {
  FILE_GROUPS,
  FILE_KINDS,
  FILE_KIND_EXTENSIONS,
  FILE_KIND_MIME_PREFIXES,
  FILE_KIND_MIME_RULES,
  fileGroupOf,
  fileGroupOfKind,
  fileKindOf,
} from './groups';

describe('Files V2 classifier', () => {
  it('exposes 10 kinds and 5 tab groups', () => {
    expect(FILE_KINDS).toEqual([
      'pdf',
      'doc',
      'sheet',
      'text',
      'json',
      'image',
      'audio',
      'video',
      'archive',
      'other',
    ]);
    expect(FILE_GROUPS).toEqual(['documents', 'images', 'media', 'archives', 'other']);
    expect(Object.keys(FILE_KIND_EXTENSIONS).sort()).toEqual(
      FILE_KINDS.filter((kind) => kind !== 'other').sort(),
    );
    expect(Object.keys(FILE_KIND_MIME_PREFIXES).length).toBeGreaterThan(0);
    expect(FILE_KIND_MIME_RULES.length).toBeGreaterThan(0);
  });

  it('classifies prototype examples by name and MIME', () => {
    expect(fileKindOf({ name: 'report.pdf', mimeType: 'application/pdf' })).toBe('pdf');
    expect(fileKindOf({ name: 'photo.jpg', mimeType: 'image/jpeg' })).toBe('image');
    expect(fileKindOf({ name: 'voice.ogg', mimeType: 'audio/ogg' })).toBe('audio');
    expect(fileKindOf({ name: 'clip.mp4', mimeType: 'video/mp4' })).toBe('video');
    expect(fileKindOf({ name: 'backup.zip', mimeType: 'application/zip' })).toBe('archive');
    expect(fileKindOf({ name: 'a.json', mimeType: 'application/json' })).toBe('json');
    expect(fileKindOf({ name: 'table.xlsx', mimeType: '' })).toBe('sheet');
    expect(fileKindOf({ name: 'list.csv', mimeType: 'text/csv' })).toBe('sheet');
    expect(fileKindOf({ name: 'doc.docx', mimeType: '' })).toBe('doc');
    expect(fileKindOf({ name: 'readme.md', mimeType: 'text/markdown' })).toBe('text');
    expect(fileKindOf({ name: 'bin', mimeType: 'application/octet-stream' })).toBe('other');
  });

  it('prefers MIME over the extension and falls back to the extension', () => {
    expect(fileKindOf({ name: 'fake.jpg', mimeType: 'application/pdf' })).toBe('pdf');
    expect(fileKindOf({ name: 'report.pdf', mimeType: 'text/plain' })).toBe('text');
    expect(fileKindOf({ name: 'IMAGE.PNG', mimeType: '' })).toBe('image');
    expect(fileKindOf({ name: 'no-extension', mimeType: 'image/webp' })).toBe('image');
    expect(fileKindOf({ name: 'notes', mimeType: 'text/plain; charset=utf-8' })).toBe('text');
    expect(fileKindOf({ name: 'meta', mimeType: 'application/ld+json' })).toBe('json');
    expect(fileKindOf({ name: 'icon.svg', mimeType: 'image/svg+xml' })).toBe('image');
  });

  it('maps kinds into the five tab groups', () => {
    expect(fileGroupOfKind('pdf')).toBe('documents');
    expect(fileGroupOfKind('doc')).toBe('documents');
    expect(fileGroupOfKind('sheet')).toBe('documents');
    expect(fileGroupOfKind('text')).toBe('documents');
    expect(fileGroupOfKind('json')).toBe('documents');
    expect(fileGroupOfKind('image')).toBe('images');
    expect(fileGroupOfKind('audio')).toBe('media');
    expect(fileGroupOfKind('video')).toBe('media');
    expect(fileGroupOfKind('archive')).toBe('archives');
    expect(fileGroupOfKind('other')).toBe('other');

    expect(fileGroupOf({ name: 'report.pdf', mimeType: 'application/pdf' })).toBe('documents');
    expect(fileGroupOf({ name: 'photo.png', mimeType: 'image/png' })).toBe('images');
    expect(fileGroupOf({ name: 'voice.ogg', mimeType: 'audio/ogg' })).toBe('media');
    expect(fileGroupOf({ name: 'backup.zip', mimeType: '' })).toBe('archives');
    expect(fileGroupOf({ name: 'unknown', mimeType: 'application/octet-stream' })).toBe('other');
  });
});
