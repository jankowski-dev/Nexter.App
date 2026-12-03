import { Module } from '@nestjs/common';
import { env } from '../../shared/config/env';
import { MarketDataCoreModule } from '../market-data/market-data-core.module';
import { SandboxController } from './sandbox.controller';
import { SandboxDataService } from './sandbox-data.service';
import { SandboxEnabledGuard } from './sandbox-enabled.guard';
import { SandboxPresetsService } from './sandbox-presets.service';
import { SandboxReadService } from './sandbox-read.service';
import { SandboxReportService } from './sandbox-report.service';
import { SANDBOX_REPLAY_EXECUTOR, WorkerThreadReplayExecutor } from './sandbox-replay.executor';
import { SandboxReplayChartService } from './sandbox-replay-chart.service';
import { SandboxReplayPdfService } from './sandbox-replay-pdf.service';
import { SandboxReplayRepository } from './sandbox-replay.repository';
import { SandboxReplayReportService } from './sandbox-replay-report.service';
import { SandboxReplayService } from './sandbox-replay.service';
import { SandboxReplayWorkerService } from './sandbox-replay-worker.service';
import { SandboxRepository } from './sandbox.repository';
import { SandboxRunnerService } from './sandbox-runner.service';
import { SandboxRunService } from './sandbox-run.service';
import { SandboxTokensService } from './sandbox-tokens.service';
import { SANDBOX_ENABLED } from './sandbox.types';

@Module({
  imports: [MarketDataCoreModule],
  controllers: [SandboxController],
  providers: [
    SandboxRepository,
    SandboxDataService,
    SandboxTokensService,
    SandboxRunService,
    SandboxRunnerService,
    SandboxReadService,
    SandboxReportService,
    SandboxReplayRepository,
    SandboxReplayService,
    SandboxPresetsService,
    SandboxReplayReportService,
    SandboxReplayChartService,
    SandboxReplayPdfService,
    SandboxReplayWorkerService,
    {
      provide: SANDBOX_REPLAY_EXECUTOR,
      useFactory: () => new WorkerThreadReplayExecutor(),
    },
    SandboxEnabledGuard,
    { provide: SANDBOX_ENABLED, useValue: env.SANDBOX_ENABLED },
  ],
  exports: [
    SandboxRepository,
    SandboxDataService,
    SandboxTokensService,
    SandboxRunService,
    SandboxRunnerService,
    SandboxReadService,
    SandboxReportService,
    SandboxReplayRepository,
    SandboxReplayService,
    SandboxPresetsService,
    SandboxReplayReportService,
    SandboxReplayChartService,
  ],
})
export class SandboxModule {}
