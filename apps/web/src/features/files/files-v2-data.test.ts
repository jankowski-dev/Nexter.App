import { ApiError } from '@/lib/api';
import { describe, expect, it } from 'vitest';
import {
  filesV2Keys,
  mapFileSizeError,
  mapFilesError,
  mapInlineError,
  mapUploadError,
  toFilesListQuery,
  type FilesV2QueryState,
} from './files-v2-data';

const base: FilesV2QueryState = {
  tab: 'all',
  folderId: null,
  query: '',
  sort: 'updated',
  direction: 'desc',
};

describe('files-v2 data adapter helpers', () => {
  it('maps the all tab to the current folder (root or uuid)', () => {
    expect(toFilesListQuery(base)).toEqual({
      sort: 'updated',
      direction: 'desc',
      limit: 200,
      folderId: 'root',
    });
    expect(toFilesListQuery({ ...base, folderId: '11111111-1111-4111-8111-111111111111' })).toEqual(
      {
        sort: 'updated',
        direction: 'desc',
        limit: 200,
        folderId: '11111111-1111-4111-8111-111111111111',
      },
    );
  });

  it('searches the whole store from the all tab and keeps sort/direction', () => {
    expect(
      toFilesListQuery({ ...base, query: '  отчёт ', sort: 'name', direction: 'asc' }),
    ).toEqual({
      sort: 'name',
      direction: 'asc',
      limit: 200,
      search: 'отчёт',
    });
  });

  it('maps type, favorites and trash tabs to global sections', () => {
    expect(toFilesListQuery({ ...base, tab: 'documents' })).toEqual({
      sort: 'updated',
      direction: 'desc',
      limit: 200,
      group: 'documents',
    });
    expect(toFilesListQuery({ ...base, tab: 'media', query: 'clip' })).toEqual({
      sort: 'updated',
      direction: 'desc',
      limit: 200,
      search: 'clip',
      group: 'media',
    });
    expect(toFilesListQuery({ ...base, tab: 'favorites' })).toEqual({
      sort: 'updated',
      direction: 'desc',
      limit: 200,
      favorite: true,
    });
    expect(toFilesListQuery({ ...base, tab: 'trash', query: 'old' })).toEqual({
      sort: 'updated',
      direction: 'desc',
      limit: 200,
      search: 'old',
      trashed: true,
    });
  });

  it('builds stable query keys', () => {
    expect(filesV2Keys.all).toEqual(['files-v2']);
    expect(filesV2Keys.folders()).toEqual(['files-v2', 'folders']);
    expect(filesV2Keys.stats(null)).toEqual(['files-v2', 'stats', null]);
    const query = toFilesListQuery(base);
    expect(filesV2Keys.list(query)).toEqual(['files-v2', 'list', query]);
  });
});

describe('mapUploadError', () => {
  it('formats quota errors from details', () => {
    const error = new ApiError('FILES_QUOTA_EXCEEDED', 'server message', undefined, {
      usedBytes: 512 * 1024 * 1024,
      quotaBytes: 536870912,
      fileBytes: 12,
    });
    expect(mapUploadError(error)).toBe('Недостаточно места: занято 512\u00A0МБ из 512\u00A0МБ');
  });

  it('covers file too large, network and unknown errors', () => {
    expect(mapUploadError(new ApiError('FILE_TOO_LARGE', 'too large'))).toBe('Файл больше 10 МБ');
    expect(mapUploadError(new ApiError('NETWORK_ERROR', 'offline'))).toBe(
      'Нет соединения с сервером',
    );
    expect(mapUploadError(new Error('boom'))).toBe('Не удалось загрузить файл');
  });

  it('rejects files above 10 MiB before reading them', () => {
    expect(mapFileSizeError({ name: 'big.bin', size: 10 * 1024 * 1024 + 1 })).toBe(
      'Файл «big.bin» больше 10 МБ',
    );
    expect(mapFileSizeError({ name: 'ok.bin', size: 10 * 1024 * 1024 })).toBeNull();
  });
});

describe('mapInlineError', () => {
  it('explains forbidden inline previews', () => {
    expect(mapInlineError(new ApiError('FILE_INLINE_FORBIDDEN', 'forbidden'))).toBe(
      'Предпросмотр недоступен — скачайте файл',
    );
    expect(mapInlineError(new Error('x'))).toBe('Не удалось открыть файл');
  });
});

describe('mapFilesError', () => {
  it('maps folder/file conflict and validation codes to Russian', () => {
    expect(mapFilesError(new ApiError('FOLDER_NAME_TAKEN', 'x'), 'f')).toBe(
      'Папка с таким названием уже есть',
    );
    expect(mapFilesError(new ApiError('FOLDER_CYCLE', 'x'), 'f')).toBe(
      'Папку нельзя переместить внутрь себя',
    );
    expect(mapFilesError(new ApiError('FILE_TRASHED', 'x'), 'f')).toBe(
      'Файл в корзине — сначала восстановите его',
    );
    expect(mapFilesError(new Error('boom'), 'Не удалось')).toBe('Не удалось');
  });
});
