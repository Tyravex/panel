import {
  ExecutionContext,
  type INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { AlertManagementController } from '../management/alert-management.controller';
import {
  AlertManagementService,
  type AlertActor,
} from '../management/alert-management.service';
import { AlertDeliveryHistoryController } from '../management/alert-delivery-history.controller';
import { AlertDeliveryHistoryService } from '../management/alert-delivery-history.service';
describe('Alert management real HTTP guards', () => {
  let app: INestApplication<Server>, actor: AlertActor | null;
  const management = {
      state: jest.fn(),
      directory: jest.fn(),
      simulate: jest.fn(),
      acknowledge: jest.fn(),
    },
    history = { list: jest.fn(), retry: jest.fn() },
    sensitive = { verifyPassword: jest.fn() };
  const origin = process.env.CORS_ORIGIN;
  beforeAll(async () => {
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    const module = await Test.createTestingModule({
      controllers: [AlertManagementController, AlertDeliveryHistoryController],
      providers: [
        { provide: AlertManagementService, useValue: management },
        { provide: AlertDeliveryHistoryService, useValue: history },
        { provide: SensitiveActionsService, useValue: sensitive },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          if (!actor) throw new UnauthorizedException();
          context.switchToHttp().getRequest<{ user: AlertActor }>().user =
            actor;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    if (origin === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = origin;
  });
  beforeEach(() => {
    jest.resetAllMocks();
    actor = { id: 7, username: 'admin', permissions: ['system:read'] };
    management.state.mockResolvedValue({ activeIncidents: 0 });
    history.list.mockResolvedValue({ items: [], nextCursor: null });
  });
  const root = '/admin/system/alerts/management';
  it('requires authentication and global read permission before looking up any data', async () => {
    actor = null;
    await request(app.getHttpServer()).get(root).expect(401);
    actor = { id: 7, username: 'user', permissions: ['user:read'] };
    await request(app.getHttpServer()).get(root).expect(403);
    expect(management.state).not.toHaveBeenCalled();
  });
  it('returns a no-store response and keeps management rights separate from reading', async () => {
    await request(app.getHttpServer())
      .get(root)
      .expect(200)
      .expect('Cache-Control', 'no-store');
    await request(app.getHttpServer())
      .post(`${root}/simulate`)
      .send({ event: 'nodeOffline', resourceId: 'node' })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`${root}/incidents/episode/acknowledgement`)
      .send({ acknowledged: true, expectedVersion: 0 })
      .expect(403);
    expect(management.simulate).not.toHaveBeenCalled();
    expect(management.acknowledge).not.toHaveBeenCalled();
  });
  it('rejects cross-origin cookie mutations and accepts the trusted panel origin', async () => {
    actor!.permissions.push('system:manage');
    await request(app.getHttpServer())
      .post(`${root}/simulate`)
      .set('Cookie', 'access_token=fixture')
      .set('Origin', 'https://untrusted.example')
      .send({})
      .expect(403);
    expect(management.simulate).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post(`${root}/simulate`)
      .set('Cookie', 'access_token=fixture')
      .set('Origin', 'https://panel.example.test')
      .send({ event: 'nodeOffline', resourceId: 'node' })
      .expect(201);
    expect(management.simulate).toHaveBeenCalledWith(actor, {
      event: 'nodeOffline',
      resourceId: 'node',
    });
  });
  it('requires mail visibility for delivery history and current password plus mail management for retries', async () => {
    await request(app.getHttpServer()).get(`${root}/deliveries`).expect(403);
    expect(history.list).not.toHaveBeenCalled();
    actor!.permissions.push('mail:read');
    await request(app.getHttpServer())
      .get(`${root}/deliveries`)
      .expect(200)
      .expect('Cache-Control', 'no-store');
    actor!.permissions.push('system:manage');
    await request(app.getHttpServer())
      .post(`${root}/deliveries/delivery/retry`)
      .send({ confirmationPassword: 'fixture' })
      .expect(403);
    actor!.permissions.push('mail:manage');
    await request(app.getHttpServer())
      .post(`${root}/deliveries/delivery/retry`)
      .set('Origin', 'https://panel.example.test')
      .send({ confirmationPassword: 'fixture', recipientId: 99 })
      .expect(400);
    expect(sensitive.verifyPassword).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post(`${root}/deliveries/delivery/retry`)
      .set('Origin', 'https://panel.example.test')
      .send({ confirmationPassword: 'fixture' })
      .expect(201);
    expect(sensitive.verifyPassword).toHaveBeenCalledWith(7, 'fixture');
    expect(history.retry).toHaveBeenCalledWith(actor, 'delivery');
    expect(sensitive.verifyPassword.mock.invocationCallOrder[0]).toBeLessThan(
      history.retry.mock.invocationCallOrder[0],
    );
  });
});
