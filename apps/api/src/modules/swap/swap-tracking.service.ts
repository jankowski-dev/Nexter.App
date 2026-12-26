import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Database, SwapOrder } from '@nexter/db';
import type { Pool } from 'pg';
import { AuditService } from '../../shared/audit/audit.service';
import { DB, DB_POOL } from '../../shared/db/db.module';
import { AccountsService } from '../accounting/accounts.service';
import { AssetsService } from '../accounting/assets.service';
import { LedgerService } from '../accounting/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EvmRpcService } from './evm-rpc.service';
import type { MatchEvidence } from './swap-match';
import { SwapConfirmationsOperations } from './swap-tracking/confirmations';
import { SwapReorgOperations } from './swap-tracking/reorg';
import { SwapReplacementOperations } from './swap-tracking/replacement';
import { SwapTrackerOperations } from './swap-tracking/tracker';

@Injectable()
export class SwapTrackingService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly tracker: SwapTrackerOperations;
  private readonly replacement: SwapReplacementOperations;
  private readonly reorg: SwapReorgOperations;
  private readonly confirmations: SwapConfirmationsOperations;

  constructor(
    @Inject(DB) db: Database,
    @Inject(DB_POOL) pool: Pool,
    rpc: EvmRpcService,
    accounts: AccountsService,
    assets: AssetsService,
    ledger: LedgerService,
    audit: AuditService,
    notifications: NotificationsService,
  ) {
    const logger = new Logger(SwapTrackingService.name);
    this.reorg = new SwapReorgOperations(db, rpc, accounts, assets, ledger, audit, logger);
    this.confirmations = new SwapConfirmationsOperations(
      db,
      rpc,
      audit,
      notifications,
      logger,
      this.reorg,
      (orderId) => this.accountConfirmedOrder(orderId),
    );
    this.replacement = new SwapReplacementOperations(db, rpc, audit, logger);
    this.tracker = new SwapTrackerOperations(
      db,
      pool,
      rpc,
      audit,
      logger,
      this.replacement,
      this.confirmations,
      this.reorg,
    );
  }

  onApplicationBootstrap(): void {
    this.tracker.onApplicationBootstrap();
  }

  onApplicationShutdown(): void {
    this.tracker.onApplicationShutdown();
  }

  tick(): Promise<void> {
    return this.tracker.tick();
  }

  recoverOrder(
    userId: string,
    orderId: string,
    meta: { ip?: string; userAgent?: string } = {},
  ): Promise<SwapOrder> {
    return this.replacement.recoverOrder(userId, orderId, meta);
  }

  accountConfirmedOrder(orderId: string): Promise<void> {
    return this.reorg.accountConfirmedOrder(orderId);
  }

  confirmFromEvidence(orderId: string, evidence: MatchEvidence): Promise<SwapOrder | null> {
    return this.confirmations.confirmFromEvidence(orderId, evidence);
  }
}
