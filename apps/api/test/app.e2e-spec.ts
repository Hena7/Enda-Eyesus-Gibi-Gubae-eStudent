import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

describe('HealthController (e2e)', () => {
  let app: INestApplication<App>;
  const mockPrismaService = {
    isHealthy: jest.fn().mockResolvedValue(true),
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.SKIP_DB_CONNECT = 'true';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health/live returns ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'estudent-api',
    });
  });

  it('GET /api/v1/health/ready returns ok when DB is up and 503 when down', async () => {
    mockPrismaService.isHealthy.mockResolvedValueOnce(true);
    await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
      });

    mockPrismaService.isHealthy.mockResolvedValueOnce(false);
    await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(503)
      .expect((res) => {
        expect(res.body).toMatchObject({ status: 'degraded', database: 'down' });
      });
  });
});
