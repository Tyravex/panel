import {
  Controller,
  Get,
  INestApplication,
  Logger,
  type ExecutionContext,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { PerformanceController } from '../performance.controller';
import { PerformanceMetricsService } from '../performance-metrics.service';
import { HttpPerformanceMiddleware } from '../http-performance.middleware';

@Controller('sample')
class SampleController {
  @Get(':id') sample() {
    return { ok: true };
  }
}

describe('HTTP performance privacy and access', () => {
  let app: INestApplication<Server>;
  let metrics: PerformanceMetricsService;
  let permissions: string[] | null;
  beforeEach(async () => {
    permissions = null;
    const module = await Test.createTestingModule({
      controllers: [PerformanceController, SampleController],
      providers: [
        PerformanceMetricsService,
        HttpPerformanceMiddleware,
        PermissionsGuard,
        {
          provide: PrismaService,
          useValue: { getPerformanceSnapshot: () => ({ pool: { max: 10 } }) },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (permissions === null) return false;
          context
            .switchToHttp()
            .getRequest<{ user?: { permissions: string[] } }>().user = {
            permissions,
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    metrics = module.get(PerformanceMetricsService);
    const middleware = module.get(HttpPerformanceMiddleware);
    app.use(middleware.use.bind(middleware));
    await app.init();
  });
  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });
  it('requires authentication and settings:read; returns a non-cacheable aggregate', async () => {
    await request(app.getHttpServer()).get('/admin/performance').expect(403);
    permissions = ['user:read'];
    await request(app.getHttpServer()).get('/admin/performance').expect(403);
    permissions = ['settings:read'];
    const response = await request(app.getHttpServer())
      .get('/admin/performance')
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toMatchObject({
      scope: 'current_backend_process_since_startup',
      database: { pool: { max: 10 } },
    });
  });
  it('aggregates by route template, replaces untrusted request IDs and counts once', async () => {
    const response = await request(app.getHttpServer())
      .get('/sample/private-id?token=secret')
      .set('X-Request-Id', 'untrusted')
      .expect(200);
    expect(response.headers['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
    await request(app.getHttpServer()).get('/sample/another-id').expect(200);
    await request(app.getHttpServer())
      .get('/unmatched/private-id?token=secret')
      .expect(404);
    const snapshot = metrics.snapshot();
    expect(snapshot.activeRequests).toBe(0);
    expect(snapshot.requests.count).toBe(3);
    expect(snapshot.routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ route: 'GET /sample/:id', count: 2 }),
      ]),
    );
    expect(JSON.stringify(snapshot)).not.toMatch(
      /private-id|another-id|secret|token|untrusted/,
    );
  });
  it('logs slow requests without URL query or body', async () => {
    const spy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    Object.defineProperty(app.get(HttpPerformanceMiddleware), 'slowMs', {
      value: 0,
    });
    await request(app.getHttpServer())
      .get('/sample/private-id?password=secret')
      .expect(200);
    const log = JSON.parse(String(spy.mock.calls[0][0])) as {
      requestId: string;
    };
    expect(log).toMatchObject({
      event: 'slow_http_request',
      route: 'GET /sample/:id',
      status: 200,
    });
    expect(log.requestId).toMatch(/^[a-f0-9-]{36}$/);
    expect(JSON.stringify(log)).not.toMatch(/private-id|password|secret/);
  });
});
