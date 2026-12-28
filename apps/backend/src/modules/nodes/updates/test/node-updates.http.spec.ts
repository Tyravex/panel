import { Test } from '@nestjs/testing';
import type { INestApplication, ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { NodesService } from '../../nodes.service';
import { NodeUpdatesController } from '../node-updates.controller';
import { NodeUpdatesService } from '../node-updates.service';
import { NodeUpdateInventoryController } from '../node-update-inventory.controller';
import { NodeUpdateInventoryService } from '../node-update-inventory.service';
describe('Node update HTTP authorization', () => {
  let app: INestApplication<import('node:http').Server>;
  const updates = {
    status: jest.fn().mockResolvedValue({}),
    configure: jest.fn().mockResolvedValue({}),
    plan: jest.fn().mockResolvedValue({}),
    install: jest.fn().mockResolvedValue({}),
  };
  const password = jest.fn().mockResolvedValue(undefined);
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NodeUpdatesController, NodeUpdateInventoryController],
      providers: [
        {
          provide: NodeUpdateInventoryService,
          useValue: {
            list: jest.fn().mockResolvedValue({ items: [], total: 0 }),
          },
        },
        {
          provide: NodesService,
          useValue: { findById: jest.fn().mockResolvedValue({ id: 'node' }) },
        },
        { provide: NodeUpdatesService, useValue: updates },
        {
          provide: SensitiveActionsService,
          useValue: { verifyPassword: password },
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
            permissions: (req.headers['x-permissions'] ?? '').split(','),
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  it('protects the shared inventory with node read permission and disables caching', async () => {
    await request(app.getHttpServer()).get('/node-agent-updates').expect(403);
    await request(app.getHttpServer())
      .get('/node-agent-updates')
      .set('x-permissions', 'settings:read')
      .expect(403);
    await request(app.getHttpServer())
      .get('/node-agent-updates')
      .set('x-permissions', 'node:read')
      .expect('Cache-Control', 'no-store')
      .expect(200);
  });
  it('requires node read and management access independently', async () => {
    await request(app.getHttpServer())
      .get('/nodes/node/agent-updates')
      .expect(403);
    await request(app.getHttpServer())
      .get('/nodes/node/agent-updates')
      .set('x-permissions', 'node:read')
      .expect(200);
    await request(app.getHttpServer())
      .post('/nodes/node/agent-updates/check')
      .set('x-permissions', 'node:read')
      .expect(403);
    await request(app.getHttpServer())
      .post('/nodes/node/agent-updates/check')
      .set('x-permissions', 'node:manage')
      .expect(201);
  });
  it('requires both node and system management before preview or install', async () => {
    for (const permissions of ['node:read', 'node:manage', 'system:manage']) {
      await request(app.getHttpServer())
        .post('/nodes/node/agent-updates/plan')
        .set('x-permissions', permissions)
        .expect(403);
      await request(app.getHttpServer())
        .post('/nodes/node/agent-updates/install')
        .set('x-permissions', permissions)
        .send({ token: 'token' })
        .expect(403);
    }
    expect(updates.install).not.toHaveBeenCalled();
    expect(password).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/nodes/node/agent-updates/install')
      .set('x-permissions', 'node:manage,system:manage')
      .send({ token: 'token', confirmationPassword: 'test-password' })
      .expect(201);
    expect(password).toHaveBeenCalledWith(1, 'test-password');
    expect(updates.install).toHaveBeenCalledWith('node', 'token', 1);
  });
});
