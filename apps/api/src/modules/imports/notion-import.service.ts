import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { importRows, imports, type Database } from '@nexter/db';
import type {
  ImportReconciliationResponse,
  ImportResponse,
  ImportRowStatus,
  ImportStatus,
  ImportSummary,
  ImportsResponse,
  NotionImportRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { AccountingBootstrapService } from '../accounting/accounting-bootstrap.service';
import { commitImport } from './notion-import.commit';
import type { ImportMeta } from './notion-import.control';
import { previewImport } from './notion-import.preview';
import { rollbackImport } from './notion-import.rollback';

export type { ImportMeta };

@Injectable()
export class NotionImportService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly bootstrap: AccountingBootstrapService,
    private readonly audit: AuditService,
  ) {}

  async preview(
    userId: string,
    payload: NotionImportRequest,
    meta: ImportMeta,
  ): Promise<ImportResponse> {
    const importId = await previewImport({ db: this.db, audit: this.audit }, userId, payload, meta);

    return this.get(userId, importId);
  }

  async commit(userId: string, importId: string, meta: ImportMeta): Promise<ImportResponse> {
    await commitImport(
      { db: this.db, bootstrap: this.bootstrap, audit: this.audit },
      userId,
      importId,
      meta,
    );

    return this.get(userId, importId);
  }

  async rollback(userId: string, importId: string, meta: ImportMeta): Promise<ImportResponse> {
    await rollbackImport({ db: this.db, audit: this.audit }, userId, importId, meta);

    return this.get(userId, importId);
  }

  async reconciliation(userId: string, importId: string): Promise<ImportReconciliationResponse> {
    const result = await this.get(userId, importId);

    return {
      importId: result.import.id,
      status: result.import.status,
      control: result.import.summary.control,
      currentDeltas: result.import.summary.currentDeltas,
      valuation: result.import.summary.valuation,
    };
  }

  async list(userId: string): Promise<ImportsResponse> {
    const rows = await this.db
      .select()
      .from(imports)
      .where(eq(imports.userId, userId))
      .orderBy(sql`${imports.createdAt} desc`);

    return { imports: rows.map((row) => this.toContract(row)) };
  }

  async get(userId: string, importId: string): Promise<ImportResponse> {
    const [row] = await this.db
      .select()
      .from(imports)
      .where(and(eq(imports.id, importId), eq(imports.userId, userId)))
      .limit(1);

    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Import not found' });

    const rows = await this.db.select().from(importRows).where(eq(importRows.importId, importId));

    return {
      import: this.toContract(row),
      rows: rows.map((item) => ({
        id: item.id,
        entityType: item.entityType,
        sourceId: item.sourceId,
        status: item.status as ImportRowStatus,
        error: item.error,
      })),
    };
  }

  private toContract(row: typeof imports.$inferSelect): ImportResponse['import'] {
    return {
      id: row.id,
      status: row.status as ImportStatus,
      source: row.source,
      fileName: row.fileName,
      createdAt: row.createdAt.toISOString(),
      committedAt: row.committedAt?.toISOString() ?? null,
      rolledBackAt: row.rolledBackAt?.toISOString() ?? null,
      summary: row.summary as unknown as ImportSummary,
    };
  }
}
