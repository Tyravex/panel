import { Test } from '@nestjs/testing';
import { type INestApplication, type ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { PanelUpdateHostChannel } from '../execution/host-channel';
import { PanelInstallationRepository } from '../execution/installation.repository';
import { PanelInstallationController } from '../execution/installation.controller';

jest.mock('../panel-build', () => ({
  PANEL_BUILD: { version: '1.0.0', channel: 'stable' },
}));
describe('Panel installer HTTP approval boundary', () => {
  let app: INestApplication;
  const enqueue = jest.fn().mockResolvedValue({ id: 'queued' });
  const password = jest.fn().mockResolvedValue(undefined);
  const plan = {
    id: randomUUID(),
    planHash: 'a'.repeat(64),
    version: '1.0.1',
    previousVersion: '1.0.0',
    pendingMigrations: ['20261213030000_panel_update_installer'],
  };
  const channel = { status: jest.fn().mockReturnValue({ available: true }) };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PanelInstallationController],
      providers: [
        { provide: PanelUpdateHostChannel, useValue: channel },
        {
          provide: PanelInstallationRepository,
          useValue: {
            enqueue,
            plan: jest.fn().mockResolvedValue(plan),
            list: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: SensitiveActionsService,
          useValue: { verifyPassword: password },
        },
        {
          provide: ConfigurationRepository,
          useValue: {
            read: jest
              .fn()
              .mockResolvedValue({ value: DEFAULT_CONFIGURATION.updates }),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context
            .switchToHttp()
            .getRequest<{ headers: Record<string, string>; user?: unknown }>();
          req.user = {
            id: 1,
            username: 'operator',
            permissions: (req.headers['x-permissions'] ?? '').split(','),
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    enqueue.mockClear();
    password.mockClear();
  });
  const url = '/admin/panel-updates/installer';
  const rights = 'settings:manage,system:manage,backup:create';
  it('exposes history only to settings readers and requires both management rights for downloads', async () => {
    await request(app.getHttpServer() as Server)
      .get(url)
      .expect(403);
    await request(app.getHttpServer() as Server)
      .get(url)
      .set('x-permissions', 'settings:read')
      .expect(200)
      .expect({ executor: { available: true }, operations: [] });
    await request(app.getHttpServer() as Server)
      .post(url + '/download')
      .set('x-permissions', 'settings:manage')
      .send({ version: '1.0.1' })
      .expect(403);
    expect(enqueue).not.toHaveBeenCalled();
    await request(app.getHttpServer() as Server)
      .post(url + '/download')
      .set('x-permissions', rights)
      .send({ version: '1.0.1', command: 'ignored', directory: 'ignored' })
      .expect(201);
    expect(enqueue).toHaveBeenCalledWith(
      'DOWNLOAD',
      '1.0.1',
      {},
      expect.objectContaining({ id: 1 }),
    );
  });
  it('requires backup permission, explicit migration approval and password before installation', async () => {
    const input = {
      planId: plan.id,
      planHash: plan.planHash,
      approveMigrations: false,
      approvePrerelease: false,
      confirmationPassword: 'test-password',
    };
    await request(app.getHttpServer() as Server)
      .post(url + '/install')
      .set('x-permissions', 'settings:manage,system:manage')
      .send(input)
      .expect(403);
    await request(app.getHttpServer() as Server)
      .post(url + '/install')
      .set('x-permissions', rights)
      .send(input)
      .expect(400);
    expect(password).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
    await request(app.getHttpServer() as Server)
      .post(url + '/install')
      .set('x-permissions', rights)
      .send({ ...input, approveMigrations: true })
      .expect(201);
    expect(password).toHaveBeenCalledWith(1, 'test-password');
    expect(enqueue).toHaveBeenCalledWith(
      'INSTALL',
      '1.0.1',
      expect.objectContaining({
        planId: plan.id,
        approveMigrations: true,
        automatic: false,
      }),
      expect.any(Object),
      `panel-update:install:${plan.id}:${plan.planHash}`,
    );
  });
  it('refuses pre-release targets on stable policy and an unavailable host', async () => {
    await request(app.getHttpServer() as Server)
      .post(url + '/plan')
      .set('x-permissions', rights)
      .send({ version: '1.1.0-rc.1' })
      .expect(400);
    channel.status.mockReturnValueOnce({ available: false });
    await request(app.getHttpServer() as Server)
      .post(url + '/plan')
      .set('x-permissions', rights)
      .send({ version: '1.0.1' })
      .expect(400);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
