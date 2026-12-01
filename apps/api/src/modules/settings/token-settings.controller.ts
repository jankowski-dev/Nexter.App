import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { TokenSettings, UpdateTokenSettingsRequest } from '@nexter/contracts';
import { updateTokenSettingsRequestSchema } from '@nexter/contracts';
import type { FastifyRequest } from 'fastify';
import { ZodValidationPipe } from '../../shared/validation/zod-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { TokenSettingsService } from './token-settings.service';

@ApiTags('settings')
@Controller('settings/tokens')
export class TokenSettingsController {
  constructor(private readonly tokenSettings: TokenSettingsService) {}

  @Get()
  get(@CurrentAuth() auth: AuthContext): Promise<TokenSettings> {
    return this.tokenSettings.get(auth.user.id);
  }

  @Patch()
  update(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(updateTokenSettingsRequestSchema))
    body: UpdateTokenSettingsRequest,
    @Req() request: FastifyRequest,
  ): Promise<TokenSettings> {
    return this.tokenSettings.update(auth.user.id, body, {
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
  }
}
