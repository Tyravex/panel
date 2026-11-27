import {
  UnauthorizedException,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import {
  ServiceDescriptionController,
  AdminServiceDescriptionController,
} from '../service-description.controller';
import { ServiceDescriptionService } from '../service-description.service';
import { ServiceDashboardController } from '../../dashboard/service-dashboard.controller';
import { ServiceCardMetricsService } from '../../dashboard/service-card-metrics.service';

describe('Service presentation HTTP boundaries', () => {
  let app: INestApplication<Server>;
  const descriptions = { update: jest.fn() },
    metrics = { read: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        ServiceDescriptionController,
        AdminServiceDescriptionController,
        ServiceDashboardController,
      ],
      providers: [
        PermissionsGuard,
        { provide: ServiceDescriptionService, useValue: descriptions },
        { provide: ServiceCardMetricsService, useValue: metrics },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<{ headers: Record<string, string>; user?: unknown }>();
          if (req.headers['x-owner'] !== '7') throw new UnauthorizedException();
          req.user = {
            id: 7,
            permissions:
              req.headers['x-management'] === '1' ? ['service:manage:any'] : [],
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    descriptions.update.mockResolvedValue({ id: 'service' });
    metrics.read.mockResolvedValue([]);
  });
  it('requires authentication and scopes owner calls to the authenticated identity', async () => {
    await request(app.getHttpServer())
      .post('/services/dashboard/metrics')
      .send({ ids: ['service'] })
      .expect(401);
    await request(app.getHttpServer())
      .patch('/services/service/description')
      .send({ description: 'x' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/services/dashboard/metrics')
      .set('x-owner', '7')
      .send({ ids: ['service'] })
      .expect(200);
    expect(metrics.read).toHaveBeenCalledWith(
      7,
      { ids: ['service'] },
      undefined,
    );
    await request(app.getHttpServer())
      .patch('/services/service/description')
      .set('x-owner', '7')
      .send({ description: 'x' })
      .expect(200);
    expect(descriptions.update).toHaveBeenCalledWith(7, 'service', {
      description: 'x',
    });
  });
  it('requires explicit service management for the administrative description endpoint', async () => {
    await request(app.getHttpServer())
      .patch('/admin/services/service/description')
      .set('x-owner', '7')
      .send({ description: 'x' })
      .expect(403);
    expect(descriptions.update).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .patch('/admin/services/service/description')
      .set('x-owner', '7')
      .set('x-management', '1')
      .send({ description: 'x' })
      .expect(200);
    expect(descriptions.update).toHaveBeenCalledWith(
      7,
      'service',
      { description: 'x' },
      true,
    );
  });
});
