import { describe, expect, it } from 'vitest';
import { fileGroup, fileGroupCounts } from './file-groups';

const file = (name: string, mimeType: string) => ({ name, mimeType });

describe('fileGroup', () => {
  it('groups common file types for the Files folders', () => {
    expect(fileGroup(file('report.pdf', 'application/pdf'))).toBe('documents');
    expect(fileGroup(file('photo.jpg', 'image/jpeg'))).toBe('images');
    expect(fileGroup(file('voice.ogg', 'audio/ogg'))).toBe('audio');
    expect(fileGroup(file('data.json', 'application/json'))).toBe('data');
    expect(fileGroup(file('backup.zip', 'application/zip'))).toBe('archives');
    expect(fileGroup(file('unknown.bin', 'application/octet-stream'))).toBe('other');
  });

  it('counts every group and the total', () => {
    expect(
      fileGroupCounts([
        file('report.pdf', 'application/pdf'),
        file('photo.jpg', 'image/jpeg'),
        file('data.json', 'application/json'),
      ]),
    ).toEqual({
      all: 3,
      documents: 1,
      images: 1,
      audio: 0,
      data: 1,
      archives: 0,
      other: 0,
    });
  });
});
