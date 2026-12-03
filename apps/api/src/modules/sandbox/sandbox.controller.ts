import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  sandboxCoverageQuerySchema,
  sandboxPresetCreateRequestSchema,
  sandboxPresetListQuerySchema,
  sandboxPresetPromoteRequestSchema,
  sandboxPresetUpdateRequestSchema,
  sandboxReplayCreateRequestSchema,
  sandboxReplayDecisionsQuerySchema,
  sandboxReplayListQuerySchema,
  sandboxReplayPreflightRequestSchema,
  sandboxReplayUpdateRequestSchema,
  sandboxTokenCreateRequestSchema,
  sandboxTokenUpdateRequestSchema,
  type SandboxCoverageQuery,
  type SandboxCoverageResponse,
  type SandboxPreset,
  type SandboxPresetCreateRequest,
  type SandboxPresetListQuery,
  type SandboxPresetListResponse,
  type SandboxPresetPromoteRequest,
  type SandboxPresetUpdateRequest,
  type SandboxReplayChartResponse,
  type SandboxReplayCreateRequest,
  type SandboxReplayDecisionsQuery,
  type SandboxReplayDecisionsResponse,
  type SandboxReplayDetail,
  type SandboxReplayListQuery,
  type SandboxReplayListResponse,
  type SandboxReplayPreflightRequest,
  type SandboxReplayPreflightResponse,
  type SandboxReplayReportResponse,
  type SandboxReplayUpdateRequest,
  type SandboxToken,
  type SandboxTokenCandidatesResponse,
  type SandboxTokenCreateRequest,
  type SandboxTokenRefreshResponse,
  type SandboxTokensResponse,
  type SandboxTokenUpdateRequest,
} from '@nexter/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodValidationPipe } from '../../shared/validation/zod-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { SandboxEnabledGuard } from './sandbox-enabled.guard';
import { SandboxPresetsService } from './sandbox-presets.service';
import { SandboxReplayChartService } from './sandbox-replay-chart.service';
import { SandboxReplayPdfService } from './sandbox-replay-pdf.service';
import { SandboxReplayReportService } from './sandbox-replay-report.service';
import { SandboxReplayService } from './sandbox-replay.service';
import { SandboxTokensService } from './sandbox-tokens.service';
import { SANDBOX_ENABLED, SANDBOX_VERSION, type SandboxStatus } from './sandbox.types';

@ApiTags('sandbox')
@Controller('sandbox')
export class SandboxController {
  constructor(
    @Inject(SANDBOX_ENABLED) private readonly enabled: boolean,
    private readonly tokens: SandboxTokensService,
    private readonly replay: SandboxReplayService,
    private readonly presets: SandboxPresetsService,
    private readonly replayReports: SandboxReplayReportService,
    private readonly replayPdf: SandboxReplayPdfService,
    private readonly chartService: SandboxReplayChartService,
  ) {}

  @Get('status')
  status(): SandboxStatus {
    return { enabled: this.enabled, version: SANDBOX_VERSION };
  }

  @Get('tokens')
  @UseGuards(SandboxEnabledGuard)
  listTokens(@CurrentAuth() auth: AuthContext): Promise<SandboxTokensResponse> {
    return this.tokens.list(auth.user.id);
  }

  @Get('tokens/candidates')
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  tokenCandidates(@CurrentAuth() auth: AuthContext): Promise<SandboxTokenCandidatesResponse> {
    return this.tokens.candidates(auth.user.id);
  }

  @Post('tokens')
  @UseGuards(SandboxEnabledGuard)
  createToken(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(sandboxTokenCreateRequestSchema))
    body: SandboxTokenCreateRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxToken> {
    return this.tokens.create(auth.user.id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Patch('tokens/:id')
  @UseGuards(SandboxEnabledGuard)
  updateToken(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(sandboxTokenUpdateRequestSchema))
    body: SandboxTokenUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxToken> {
    return this.tokens.update(auth.user.id, id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Post('tokens/:id/refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SandboxEnabledGuard)
  refreshToken(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<SandboxTokenRefreshResponse> {
    return this.tokens.refresh(auth.user.id, id, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Get('coverage')
  @UseGuards(SandboxEnabledGuard)
  coverage(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(sandboxCoverageQuerySchema)) query: SandboxCoverageQuery,
  ): Promise<SandboxCoverageResponse> {
    return this.tokens.coverage(auth.user.id, query.tokenKey);
  }

  @Get('presets')
  @UseGuards(SandboxEnabledGuard)
  listPresets(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(sandboxPresetListQuerySchema)) query: SandboxPresetListQuery,
  ): Promise<SandboxPresetListResponse> {
    return this.presets.list(auth.user.id, query);
  }

  @Post('presets')
  @UseGuards(SandboxEnabledGuard)
  createPreset(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(sandboxPresetCreateRequestSchema))
    body: SandboxPresetCreateRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxPreset> {
    return this.presets.create(auth.user.id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Patch('presets/:id')
  @UseGuards(SandboxEnabledGuard)
  updatePreset(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(sandboxPresetUpdateRequestSchema))
    body: SandboxPresetUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxPreset> {
    return this.presets.update(auth.user.id, id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Post('presets/:id/promote')
  @UseGuards(SandboxEnabledGuard)
  promotePreset(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(sandboxPresetPromoteRequestSchema))
    body: SandboxPresetPromoteRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxPreset> {
    return this.presets.promote(auth.user.id, id, body.sourceRunId, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Post('presets/:id/archive')
  @UseGuards(SandboxEnabledGuard)
  archivePreset(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<SandboxPreset> {
    return this.presets.archive(auth.user.id, id, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Post('replays/preflight')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  replayPreflight(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(sandboxReplayPreflightRequestSchema))
    body: SandboxReplayPreflightRequest,
  ): Promise<SandboxReplayPreflightResponse> {
    return this.replay.preflight(auth.user.id, body);
  }

  @Post('replays')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  createReplay(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(sandboxReplayCreateRequestSchema))
    body: SandboxReplayCreateRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxReplayDetail> {
    return this.replay.create(auth.user.id, body, auditMeta(request));
  }

  @Get('replays')
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  listReplays(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(sandboxReplayListQuerySchema)) query: SandboxReplayListQuery,
  ): Promise<SandboxReplayListResponse> {
    return this.replay.list(auth.user.id, query);
  }

  @Get('replays/:id')
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  getReplay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SandboxReplayDetail> {
    return this.replay.detail(auth.user.id, id);
  }

  @Get('replays/:id/report.json')
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  replayReportJson(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SandboxReplayReportResponse> {
    return this.replayReports.getReport(auth.user.id, id);
  }

  @Get('replays/:id/chart')
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  replayChart(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SandboxReplayChartResponse> {
    return this.chartService.getChart(auth.user.id, id);
  }

  @Get('replays/:id/decisions')
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  replayDecisions(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query(new ZodValidationPipe(sandboxReplayDecisionsQuerySchema))
    query: SandboxReplayDecisionsQuery,
  ): Promise<SandboxReplayDecisionsResponse> {
    return this.chartService.getDecisions(auth.user.id, id, query);
  }

  @Get('replays/:id/report.pdf')
  @UseGuards(SandboxEnabledGuard)
  async replayReportPdf(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const response = await this.replayReports.getReport(auth.user.id, id);
    const replay = await this.replay.detail(auth.user.id, id);
    const { buffer, filename } = await this.replayPdf.build(response, {
      id: replay.id,
      name: replay.name,
      periodDays: replay.periodDays,
      fromTime: new Date(replay.fromTime),
      toTime: new Date(replay.toTime),
    });
    reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="${filename}"`)
      .header('cache-control', 'no-store')
      .send(buffer);
  }

  @Post('replays/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  cancelReplay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<SandboxReplayDetail> {
    return this.replay.cancel(auth.user.id, id, auditMeta(request));
  }

  @Patch('replays/:id')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  updateReplay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(sandboxReplayUpdateRequestSchema))
    body: SandboxReplayUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<SandboxReplayDetail> {
    return this.replay.update(auth.user.id, id, body, auditMeta(request));
  }

  @Post('replays/:id/archive')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SandboxEnabledGuard)
  @Header('Cache-Control', 'no-store')
  archiveReplay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<SandboxReplayDetail> {
    return this.replay.archive(auth.user.id, id, auditMeta(request));
  }
}

function auditMeta(request: FastifyRequest) {
  return { ip: request.ip, userAgent: request.headers['user-agent'] };
}
