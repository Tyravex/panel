import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceJobsController } from '../service-jobs.controller';
import { ServiceJobsService } from '../service-jobs.service';

describe('Owner service power HTTP boundaries', () => {
  let app: INestApplication<import('node:http').Server>;
  const jobs = {
    createOwnerLifecycle: jest.fn().mockResolvedValue({ id: 'job-1' }),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceJobsController],
      providers: [{ provide: ServiceJobsService, useValue: jobs }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (req.headers['x-owner'] !== '7') throw new UnauthorizedException();
          req.user = { id: 7, permissions: [] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());
  it('uses the authenticated owner ID without requiring administrative permissions', async () => {
    await request(app.getHttpServer())
      .post('/services/service-1/jobs/power')
      .send({ action: 'START' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/services/service-1/jobs/power')
      .set('x-owner', '7')
      .send({ action: 'STOP' })
      .expect(201);
    expect(jobs.createOwnerLifecycle).toHaveBeenCalledWith(
      7,
      'service-1',
      'STOP',
    );
  });
  it.each([
    { action: 'INSTALL' },
    { action: 'EXEC' },
    { action: 'STOP', userId: 99 },
  ])('rejects unsupported or forged fields %j', async (body) => {
    await request(app.getHttpServer())
      .post('/services/service-1/jobs/power')
      .set('x-owner', '7')
      .send(body)
      .expect(400);
    expect(jobs.createOwnerLifecycle).not.toHaveBeenCalled();
  });
  it('accepts Kill only for an authenticated owner and forbids force flags supplied directly', async () => {
    await request(app.getHttpServer())
      .post('/services/service-1/jobs/power')
      .send({ action: 'KILL' })
      .expect(401);
    await request(app.getHttpServer())
      .post('/services/service-1/jobs/power')
      .set('x-owner', '7')
      .send({ action: 'KILL' })
      .expect(201);
    expect(jobs.createOwnerLifecycle).toHaveBeenCalledWith(
      7,
      'service-1',
      'KILL',
    );
    await request(app.getHttpServer())
      .post('/services/service-1/jobs/power')
      .set('x-owner', '7')
      .send({ action: 'STOP', force: true })
      .expect(400);
  });
});
