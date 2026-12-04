import type { Server } from 'node:http';
import { ExecutionContext, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceJobsController } from '../service-jobs.controller';
import { AdminServiceJobsController } from '../admin-service-jobs.controller';
import { ServiceJobsService } from '../service-jobs.service';
import { ServiceInstallCancellationService } from '../service-install-cancellation.service';

describe('Job HTTP responses contain explicit public summaries', () => {
  let app: INestApplication<Server>;
  const job = {
    id: 'job',
    type: 'START',
    serviceId: 'service',
    status: 'PENDING',
    progress: 0,
    installConfig: {
      nodeId: 'private-node',
      runtime: 'private-version',
      ports: [{ hostPort: 25565 }],
      environmentEncrypted: 'private-ciphertext',
    },
    queueJobId: 'private-queue',
    agentCommands: [{ sessionId: 'private-session' }],
    errorMessage: 'private-error',
  };
  const jobs = {
    create: jest.fn(),
    createLifecycle: jest.fn(),
    createOwnerLifecycle: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceJobsController, AdminServiceJobsController],
      providers: [
        { provide: ServiceJobsService, useValue: jobs },
        { provide: ServiceInstallCancellationService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          context.switchToHttp().getRequest<{ user: unknown }>().user = {
            id: 7,
            permissions: ['service:manage:any', 'service:install:any'],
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
    for (const create of Object.values(jobs)) create.mockResolvedValue(job);
  });
  it.each([
    '/services/service/jobs',
    '/services/service/jobs/power',
    ...['install', 'start', 'stop', 'kill', 'restart'].map(
      (action) => `/admin/services/service/jobs/${action}`,
    ),
  ])(
    'redacts persisted snapshots and transport metadata from POST %s',
    async (path) => {
      const response = await request(app.getHttpServer())
        .post(path)
        .send({ action: 'START', type: 'INSTALL' })
        .expect(201);
      expect(response.text).toContain('"id":"job"');
      expect(response.text).toContain('"status":"PENDING"');
      expect(response.text).not.toMatch(
        /installConfig|queueJobId|agentCommands|errorMessage|private-|25565|nodeId|environment/,
      );
    },
  );
});
