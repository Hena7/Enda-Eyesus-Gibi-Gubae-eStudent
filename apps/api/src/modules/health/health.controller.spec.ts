import { ServiceUnavailableException } from '@nestjs/common';

import type { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns liveness status', () => {
    const controller = new HealthController({ isHealthy: jest.fn() } as unknown as PrismaService);
    const result = controller.getLiveness();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('estudent-api');
  });

  it('returns readiness ok when PostgreSQL responds', async () => {
    const controller = new HealthController({
      isHealthy: jest.fn().mockResolvedValue(true),
    } as unknown as PrismaService);

    const result = await controller.getReadiness();
    expect(result.status).toBe('ok');
    expect(result.database).toBe('up');
  });

  it('throws 503 ServiceUnavailableException when PostgreSQL is unreachable', async () => {
    const controller = new HealthController({
      isHealthy: jest.fn().mockResolvedValue(false),
    } as unknown as PrismaService);

    await expect(controller.getReadiness()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
