import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import {
  AdminServiceSoftwareController,
  ServiceSoftwareController,
} from '../software.controller';
import { SoftwareViewService } from '../software-view.service';
import { SoftwarePlanService } from '../software-plan.service';
import { SoftwareOperationsService } from '../software-operations.service';

describe('software workflow authorization over HTTP', () => {
  let app: INestApplication;
  const get = jest.fn(),
    preview = jest.fn(),
    apply = jest.fn(),
    detect = jest.fn();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceSoftwareController, AdminServiceSoftwareController],
      providers: [
        { provide: SoftwareViewService, useValue: { get } },
        { provide: SoftwarePlanService, useValue: { preview } },
        { provide: SoftwareOperationsService, useValue: { apply, detect } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const r = context
            .switchToHttp()
            .getRequest<{ headers: Record<string, string>; user: unknown }>();
          if (r.headers['x-auth'] !== 'yes') throw new UnauthorizedException();
          r.user = {
            id: 7,
            roles: ['User'],
            permissions: (r.headers['x-permissions'] ?? '').split(','),
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    get.mockResolvedValue({});
    preview.mockResolvedValue({});
    apply.mockResolvedValue({});
    detect.mockResolvedValue({});
  });
  afterAll(async () => {
    await app?.close();
  });
  it('requires authentication and keeps owner identity bound to every owner operation', async () => {
    await request(app.getHttpServer() as Server)
      .get('/services/s1/software')
      .expect(401);
    await request(app.getHttpServer() as Server)
      .post('/services/s1/software/preview')
      .set('x-auth', 'yes')
      .send({ action: 'RESET' })
      .expect(201);
    expect(preview).toHaveBeenCalledWith(7, 's1', { action: 'RESET' }, 7);
    await request(app.getHttpServer() as Server)
      .post('/services/s1/software/apply')
      .set('x-auth', 'yes')
      .send({ planId: 'p', confirmation: 'Test' })
      .expect(201);
    expect(apply).toHaveBeenCalledWith(
      7,
      's1',
      { planId: 'p', confirmation: 'Test' },
      7,
    );
  });
  it('does not grant software access through old service-management permission', async () => {
    await request(app.getHttpServer() as Server)
      .post('/admin/services/s1/software/preview')
      .set('x-auth', 'yes')
      .set('x-permissions', 'service:manage:any')
      .send({})
      .expect(403);
    expect(preview).not.toHaveBeenCalled();
  });
  it('requires both software permissions for the destructive admin route', async () => {
    await request(app.getHttpServer() as Server)
      .post('/admin/services/s1/software/reset')
      .set('x-auth', 'yes')
      .set('x-permissions', 'service:software:manage:any')
      .send({})
      .expect(403);
    await request(app.getHttpServer() as Server)
      .post('/admin/services/s1/software/reset')
      .set('x-auth', 'yes')
      .set(
        'x-permissions',
        'service:software:manage:any,service:software:reset:any',
      )
      .send({ planId: 'p', confirmation: 'Test' })
      .expect(201);
    expect(apply).toHaveBeenCalledWith(
      7,
      's1',
      { planId: 'p', confirmation: 'Test' },
      undefined,
      true,
    );
  });
  it('keeps clean reset disabled through the ordinary administrative apply route', async () => {
    await request(app.getHttpServer() as Server)
      .post('/admin/services/s1/software/apply')
      .set('x-auth', 'yes')
      .set('x-permissions', 'service:software:manage:any')
      .send({ planId: 'p', confirmation: 'Test' })
      .expect(201);
    expect(apply).toHaveBeenCalledWith(
      7,
      's1',
      { planId: 'p', confirmation: 'Test' },
      undefined,
      false,
    );
  });
});
