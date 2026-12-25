import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { AdminServiceJobsController } from '../admin-service-jobs.controller';
import { ServiceJobsService } from '../service-jobs.service';
import { ServiceInstallCancellationService } from '../service-install-cancellation.service';

describe('Installation cancellation permissions', () => {
  let app: INestApplication<import('node:http').Server>;
  const cancel = jest.fn();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminServiceJobsController],
      providers: [
        { provide: ServiceJobsService, useValue: {} },
        { provide: ServiceInstallCancellationService, useValue: { cancel } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (!req.headers['x-test-permission'])
            throw new UnauthorizedException();
          req.user = { id: 7, permissions: [req.headers['x-test-permission']] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    cancel.mockReset();
    cancel.mockResolvedValue({ id: 'job-1', status: 'CANCELLED' });
  });
  it('requires authentication and installation permission', async () => {
    await request(app.getHttpServer())
      .post('/admin/services/service-1/jobs/job-1/cancel')
      .expect(401);
    await request(app.getHttpServer())
      .post('/admin/services/service-1/jobs/job-1/cancel')
      .set('x-test-permission', 'service:read:any')
      .expect(403);
    expect(cancel).not.toHaveBeenCalled();
  });
  it('passes the authenticated actor and exact service/job target', async () => {
    await request(app.getHttpServer())
      .post('/admin/services/service-1/jobs/job-1/cancel')
      .set('x-test-permission', 'service:install:any')
      .expect(201);
    expect(cancel).toHaveBeenCalledWith(7, 'service-1', 'job-1');
  });
});
