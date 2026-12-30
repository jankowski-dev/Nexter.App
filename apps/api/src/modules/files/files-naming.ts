import { FILE_FOLDER_NAME_MAX } from '@nexter/contracts';

export type NameErrorCode =
  'FILE_NAME_REQUIRED' | 'FILE_NAME_INVALID' | 'FOLDER_NAME_REQUIRED' | 'FOLDER_NAME_INVALID';

export type NameNormalizationResult =
  { ok: true; name: string } | { ok: false; code: NameErrorCode; message: string };

const FORBIDDEN_NAME_CHARS = /[\\/:*?"<>|]/;

function normalize(
  raw: string,
  kind: 'file' | 'folder',
  maxLength: number,
): NameNormalizationResult {
  const requiredCode = kind === 'file' ? 'FILE_NAME_REQUIRED' : 'FOLDER_NAME_REQUIRED';
  const invalidCode = kind === 'file' ? 'FILE_NAME_INVALID' : 'FOLDER_NAME_INVALID';
  const requiredMessage = kind === 'file' ? 'Укажите имя файла' : 'Укажите название папки';
  const invalidMessage = kind === 'file' ? 'Недопустимое имя файла' : 'Недопустимое название папки';

  const cleaned = raw
    .replace(/\p{Cc}/gu, '')
    .trim()
    .replace(/\s+/g, ' ');

  if (!cleaned) {
    return { ok: false, code: requiredCode, message: requiredMessage };
  }

  if (cleaned === '.' || cleaned === '..' || FORBIDDEN_NAME_CHARS.test(cleaned)) {
    return { ok: false, code: invalidCode, message: invalidMessage };
  }

  if (cleaned.length > maxLength) {
    return {
      ok: false,
      code: invalidCode,
      message:
        kind === 'file'
          ? `Имя файла длиннее ${maxLength} символов`
          : `Название папки длиннее ${maxLength} символов`,
    };
  }

  return { ok: true, name: cleaned };
}

export function normalizeFileName(raw: string, maxLength = 255): NameNormalizationResult {
  return normalize(raw, 'file', maxLength);
}

export function normalizeFolderName(
  raw: string,
  maxLength = FILE_FOLDER_NAME_MAX,
): NameNormalizationResult {
  return normalize(raw, 'folder', maxLength);
}

function fitName(stem: string, extension: string, suffix: string, maxLength: number): string {
  const maxExtensionLength = Math.max(0, maxLength - suffix.length - 1);
  const fittedExtension =
    extension.length > maxExtensionLength ? extension.slice(0, maxExtensionLength) : extension;
  const maxStemLength = Math.max(1, maxLength - suffix.length - fittedExtension.length);
  return `${stem.slice(0, maxStemLength)}${suffix}${fittedExtension}`;
}

/**
 * Returns a unique name within a folder, appending " (2)", " (3)", ... before
 * the extension when the candidate collides case-insensitively. The result
 * never exceeds `maxLength` characters: the stem (and an overlong extension)
 * is truncated while keeping the suffix and extension tail.
 */
export function uniqueFileName(
  name: string,
  takenNames: Iterable<string>,
  maxLength = 255,
): string {
  const taken = new Set(Array.from(takenNames, (value) => value.toLowerCase()));
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';

  if (!taken.has(name.toLowerCase())) {
    return name.length <= maxLength ? name : fitName(stem, extension, '', maxLength);
  }

  for (let index = 2; ; index += 1) {
    const candidate = fitName(stem, extension, ` (${index})`, maxLength);
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
