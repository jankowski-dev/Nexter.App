import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { SandboxController } from './sandbox.controller';
import { SandboxEnabledGuard } from './sandbox-enabled.guard';
import { SandboxPresetsService } from './sandbox-presets.service';
import { SandboxReplayChartService } from './sandbox-replay-chart.service';
import { SandboxReplayPdfService } from './sandbox-replay-pdf.service';
import { SandboxReplayReportService } from './sandbox-replay-report.service';
import { SandboxReplayService } from './sandbox-replay.service';
import { SandboxTokensService } from './sandbox-tokens.service';
import { SANDBOX_ENABLED } from './sandbox.types';

function sandboxSource(file: string): string {
  for (const candidate of [
    resolve(process.cwd(), 'src/modules/sandbox', file),
    resolve(process.cwd(), 'apps/api/src/modules/sandbox', file),
  ]) {
    if (existsSync(candidate)) return readFileSync(candidate, 'utf8');
  }

  throw new Error(`Sandbox source ${file} was not found`);
}

describe('Sandbox module with SANDBOX_ENABLED=0', () => {
  it('keeps status reachable and hides the data API', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SandboxController],
      providers: [
        { provide: SANDBOX_ENABLED, useValue: false },
        { provide: SandboxTokensService, useValue: {} },
        { provide: SandboxReplayService, useValue: {} },
        { provide: SandboxPresetsService, useValue: {} },
        { provide: SandboxReplayReportService, useValue: {} },
        { provide: SandboxReplayPdfService, useValue: {} },
        { provide: SandboxReplayChartService, useValue: {} },
        SandboxEnabledGuard,
      ],
    }).compile();

    try {
      expect(moduleRef.get(SandboxController).status()).toEqual({
        enabled: false,
        version: 'sandbox-stage-2',
      });
      expect(() => moduleRef.get(SandboxEnabledGuard).canActivate()).toThrowError(
        NotFoundException,
      );
    } finally {
      await moduleRef.close();
    }
  });

  it('guards every route except status and gates the runner behind the flag', () => {
    const controller = sandboxSource('sandbox.controller.ts');
    const guarded = controller.match(/@UseGuards\(SandboxEnabledGuard\)/g) ?? [];
    // 22 token/preset/replay routes; only `GET /status` stays reachable when off.
    expect(guarded).toHaveLength(22);
    expect(controller).toContain("@Get('status')");

    const replayWorker = sandboxSource('sandbox-replay-worker.service.ts');
    expect(replayWorker).toContain("if (env.NODE_ENV === 'test' || !this.enabled) return;");
  });

  it('has no live run or overview routes left', () => {
    const controller = sandboxSource('sandbox.controller.ts');
    expect(controller).not.toContain("@Get('overview')");
    expect(controller).not.toContain("@Get('runs')");
    expect(controller).not.toContain("@Get('runs/:id')");
    expect(controller).not.toContain("@Post('runs')");
    expect(controller).not.toContain("@Patch('runs/:id')");
    for (const action of ['start', 'pause', 'resume', 'stop', 'archive']) {
      expect(controller).not.toContain(`@Post('runs/:id/${action}')`);
    }
    expect(controller).not.toContain("@Post('runs/:id/close/:tokenId')");
  });
});
