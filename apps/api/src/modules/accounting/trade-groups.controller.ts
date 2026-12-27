import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type {
  TradeGroupDetail,
  TradeGroupListQuery,
  TradeGroupNotesRequest,
  TradeGroupProtectionRequest,
  TradeGroupsResponse,
  TradeGroupSellRequest,
  TradeGroupVisibilityRequest,
  TradeGroupVisibilityResponse,
} from '@nexter/contracts';
import {
  tradeGroupListQuerySchema,
  tradeGroupNotesRequestSchema,
  tradeGroupProtectionRequestSchema,
  tradeGroupSellRequestSchema,
  tradeGroupVisibilityRequestSchema,
} from '@nexter/contracts';
import type { FastifyRequest } from 'fastify';
import { ZodValidationPipe } from '../../shared/validation/zod-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { TradeGroupsService } from './trade-groups.service';

@ApiTags('accounting')
@Controller('trade-groups')
export class TradeGroupsController {
  constructor(private readonly tradeGroups: TradeGroupsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(tradeGroupListQuerySchema)) query: TradeGroupListQuery,
  ): Promise<TradeGroupsResponse> {
    return this.tradeGroups.list(auth.user.id, query);
  }

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TradeGroupDetail> {
    return this.tradeGroups.get(auth.user.id, id);
  }

  @Patch('visibility')
  setVisibility(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(tradeGroupVisibilityRequestSchema))
    body: TradeGroupVisibilityRequest,
    @Req() request: FastifyRequest,
  ): Promise<TradeGroupVisibilityResponse> {
    return this.tradeGroups.setAssetVisibility(auth.user.id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Patch(':id')
  updateNotes(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(tradeGroupNotesRequestSchema))
    body: TradeGroupNotesRequest,
    @Req() request: FastifyRequest,
  ): Promise<TradeGroupDetail> {
    return this.tradeGroups.updateNotes(auth.user.id, id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Patch(':id/protection')
  setProtection(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(tradeGroupProtectionRequestSchema))
    body: TradeGroupProtectionRequest,
    @Req() request: FastifyRequest,
  ): Promise<TradeGroupDetail> {
    return this.tradeGroups.setProtection(auth.user.id, id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Post(':id/write-off-dust')
  @HttpCode(HttpStatus.OK)
  writeOffDust(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: FastifyRequest,
  ): Promise<TradeGroupDetail> {
    return this.tradeGroups.writeOffDust(auth.user.id, id, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }

  @Post(':id/sells')
  @HttpCode(HttpStatus.CREATED)
  sell(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(tradeGroupSellRequestSchema))
    body: TradeGroupSellRequest,
    @Req() request: FastifyRequest,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<TradeGroupDetail> {
    return this.tradeGroups.sell(
      auth.user.id,
      id,
      body,
      {
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      idempotencyKey?.trim().slice(0, 200) || undefined,
    );
  }
}
