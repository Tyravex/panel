import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import request from 'supertest';
import { AccountCredentialStore } from '../../credentials/account-credential.store';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import { ClientApiController } from '../client-api.controller';
import { ClientApiGuard } from '../client-api.guard';
import { ClientApiService } from '../client-api.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceAccessService } from '@/modules/services/access/service-access.service';
import { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import { ServiceJobsService } from '@/modules/jobs/service-jobs.service';

describe('limited client API HTTP boundaries', () => {
  let app: INestApplication<import('node:http').Server>;
  const principal = {
    id: 'fixture',
    userId: 8,
    scopes: ['services:read'],
    serviceIds: ['allowed'],
  };
  const authenticate = jest.fn(),
    requireAccess = jest.fn(),
    power = jest.fn(),
    metrics = jest.fn(),
    bucket = jest.fn();
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ClientApiController],
      providers: [
        ClientApiGuard,
        ClientApiService,
        { provide: AccountCredentialStore, useValue: { authenticate } },
        {
          provide: RegistrationRateLimitStore,
          useValue: { consumeBucket: bucket },
        },
        {
          provide: PrismaService,
          useValue: {
            service: {
              findUniqueOrThrow: () => ({
                id: 'allowed',
                name: 'Fixture',
                installStatus: 'INSTALLED',
              }),
              findMany: () => [],
            },
          },
        },
        { provide: ServiceAccessService, useValue: { require: requireAccess } },
        { provide: ServiceWorkspaceBroker, useValue: { metrics } },
        {
          provide: ServiceJobsService,
          useValue: { createOwnerLifecycle: power },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    authenticate.mockResolvedValue(principal);
    requireAccess.mockResolvedValue({ permissions: [] });
    bucket.mockResolvedValue({ allowed: true });
  });
  afterAll(() => app.close());
  it('requires an explicit API bearer and does not accept a session cookie', async () => {
    await request(app.getHttpServer())
      .get('/client/v1/services')
      .set('Cookie', 'access_token=session')
      .expect(401);
    expect(authenticate).not.toHaveBeenCalled();
  });
  it('returns only the service projection and disables caching', async () => {
    const result = await request(app.getHttpServer())
      .get('/client/v1/services/allowed')
      .set('Authorization', 'Bearer tyx_fixture')
      .expect(200);
    expect(result.body).toEqual({
      id: 'allowed',
      name: 'Fixture',
      installStatus: 'INSTALLED',
    });
    expect(result.headers['cache-control']).toBe('no-store');
    expect(requireAccess).toHaveBeenCalledWith(8, 'allowed', 'service:view');
  });
  it('blocks another service before contacting runtime operations', async () => {
    await request(app.getHttpServer())
      .get('/client/v1/services/other/resources')
      .set('Authorization', 'Bearer tyx_fixture')
      .expect(403);
    expect(metrics).not.toHaveBeenCalled();
  });
  it('does not turn a read key into power access', async () => {
    await request(app.getHttpServer())
      .post('/client/v1/services/allowed/power')
      .set('Authorization', 'Bearer tyx_fixture')
      .send({ action: 'restart' })
      .expect(403);
    expect(power).not.toHaveBeenCalled();
  });
  it('rejects removed membership even with a matching key scope', async () => {
    authenticate.mockResolvedValue({
      ...principal,
      scopes: ['resources:read'],
    });
    requireAccess.mockRejectedValue(new ForbiddenException());
    await request(app.getHttpServer())
      .get('/client/v1/services/allowed/resources')
      .set('Authorization', 'Bearer tyx_fixture')
      .expect(403);
    expect(metrics).not.toHaveBeenCalled();
  });
  it('rate limits before expensive authentication', async () => {
    bucket.mockResolvedValue({ allowed: false });
    await request(app.getHttpServer())
      .get('/client/v1/services')
      .set('Authorization', 'Bearer tyx_fixture')
      .expect(429);
    expect(authenticate).not.toHaveBeenCalled();
  });
});
