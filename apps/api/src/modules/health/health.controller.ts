import { Controller, Get, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import type { HealthResponse, ReadinessResponse } from '@nexter/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Public } from '../auth/public.decorator';
import { HealthService } from './health.service';

@ApiTags('health')
@Public()
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('health')
  @ApiOkResponse({ description: 'Liveness probe' })
  getHealth(@Req() request: FastifyRequest, @Res() reply: FastifyReply): HealthResponse | void {
    const acceptHeader = request.headers.accept ?? '';
    const accept = Array.isArray(acceptHeader) ? acceptHeader.join(',') : acceptHeader;
    if (accept.toLowerCase().includes('text/html')) {
      void reply.redirect('/health/nutrition', 302);
      return;
    }
    void reply.send(this.healthService.liveness());
  }

  @Get('ready')
  @ApiOkResponse({ description: 'Readiness probe' })
  @ApiServiceUnavailableResponse({ description: 'Database is not ready' })
  getReady(): Promise<ReadinessResponse> {
    return this.healthService.readiness();
  }
}
