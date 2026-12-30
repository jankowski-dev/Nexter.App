import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

type NameKind = 'file' | 'folder';

const NAME_ISSUE_CODES = new Set(['too_small', 'too_big', 'invalid_type']);

/**
 * Validates a body with a Zod contract while translating name boundary issues
 * (required/empty, too long) to the Files domain error codes.
 */
export class FilesNameValidationPipe implements PipeTransform {
  constructor(
    private readonly schema: ZodType,
    private readonly kind: NameKind,
  ) {}

  transform(value: unknown): unknown {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const issues = result.error.issues;
    const nameOnly =
      issues.length > 0 &&
      issues.every(
        (issue) =>
          issue.path.length === 1 && issue.path[0] === 'name' && NAME_ISSUE_CODES.has(issue.code),
      );

    if (nameOnly) {
      const invalid = issues[0]?.code === 'too_big';
      const prefix = this.kind === 'file' ? 'FILE' : 'FOLDER';
      let message = this.kind === 'file' ? 'Укажите имя файла' : 'Укажите название папки';
      if (invalid) {
        message = this.kind === 'file' ? 'Недопустимое имя файла' : 'Недопустимое название папки';
      }
      throw new BadRequestException({
        code: `${prefix}_NAME_${invalid ? 'INVALID' : 'REQUIRED'}`,
        message,
      });
    }

    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: issues,
    });
  }
}
