import type { HealthStatusResponse } from '@estudent/contracts';
import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiResponse({ status: 200, description: 'API process is responsive' })
  getLiveness(): HealthStatusResponse {
    return {
      status: 'ok',
      service: 'estudent-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Database connectivity readiness probe' })
  @ApiResponse({ status: 200, description: 'API and PostgreSQL are ready' })
  @ApiResponse({ status: 503, description: 'Database connectivity unavailable' })
  async getReadiness(): Promise<HealthStatusResponse> {
    const dbUp = await this.prisma.isHealthy();
    const payload: HealthStatusResponse = {
      status: dbUp ? 'ok' : 'degraded',
      service: 'estudent-api',
      database: dbUp ? 'up' : 'down',
      timestamp: new Date().toISOString(),
    };

    if (!dbUp) {
      throw new ServiceUnavailableException(payload);
    }

    return payload;
  }
}
