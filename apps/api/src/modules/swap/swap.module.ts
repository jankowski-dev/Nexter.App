import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting/accounting.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReconciliationModule } from '../reconciliation/reconciliation.module';
import { ApprovalService } from './approval.service';
import { EvmRpcService } from './evm-rpc.service';
import { ExternalApiCallService } from './external-api-call.service';
import { KyberSwapClient } from './kyber-swap.client';
import { SettingsModule } from '../settings/settings.module';
import { SwapTokenRegistryService } from './swap-token-registry.service';
import { SwapController } from './swap.controller';
import { SwapService } from './swap.service';
import { SwapTrackingService } from './swap-tracking.service';
import { SwapReconcilerService } from './swap-reconciler.service';
import { SwapAccountingRepairService } from './swap-accounting-repair.service';

@Module({
  imports: [AccountingModule, SettingsModule, ReconciliationModule, NotificationsModule],
  controllers: [SwapController],
  providers: [
    SwapService,
    SwapTokenRegistryService,
    ApprovalService,
    SwapTrackingService,
    SwapReconcilerService,
    SwapAccountingRepairService,
    ExternalApiCallService,
    {
      provide: KyberSwapClient,
      useFactory: (apiCalls: ExternalApiCallService) => new KyberSwapClient(apiCalls),
      inject: [ExternalApiCallService],
    },
    {
      provide: EvmRpcService,
      useFactory: () => new EvmRpcService(),
    },
  ],
  exports: [SwapTokenRegistryService, EvmRpcService],
})
export class SwapModule {}
