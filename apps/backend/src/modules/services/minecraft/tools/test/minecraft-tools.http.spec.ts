import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import sharp from 'sharp';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { ServiceWorkspaceBroker } from '../../../workspace/service-workspace.broker';
import { MinecraftToolsService } from '../minecraft-tools.service';
import {
  MinecraftToolsController,
  AdminMinecraftToolsController,
} from '../minecraft-tools.controller';
import { validateWorkspaceRequest } from '../../../workspace/workspace-contract';
import { minecraftToolsBodyParser } from '../minecraft-tools-body-parser';

describe('Minecraft HTTP authorization and trusted bindings', () => {
  let app: INestApplication;
  const execute = jest.fn(),
    readRuntime = jest.fn(),
    getJson = jest.fn();
  let memberPermissions: string[];
  const revision = 'a'.repeat(64);
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [MinecraftToolsController, AdminMinecraftToolsController],
      providers: [
        MinecraftToolsService,
        {
          provide: PrismaService,
          useValue: {
            serviceMember: {
              findUnique: jest.fn().mockImplementation(() => ({
                permissions: memberPermissions,
                user: { isActive: true },
              })),
            },
            service: {
              findUnique: jest.fn(({ where }: { where: { id: string } }) =>
                where.id === 's1' ? { userId: 7 } : null,
              ),
              findFirst: jest.fn(
                ({ where }: { where: { id: string; userId?: number } }) =>
                  where.id === 's1' &&
                  (where.userId === undefined || where.userId === 7)
                    ? {
                        id: 's1',
                        name: 'Minecraft',
                        nodeId: 'n1',
                        installStatus: 'INSTALLED',
                        egg: {
                          manifest: {
                            catalog: { install: { mode: 'minecraft' } },
                          },
                        },
                      }
                    : null,
              ),
            },
            serviceWorkspaceOperation: { updateMany: jest.fn() },
          },
        },
        {
          provide: AgentWebSocketLifecycle,
          useValue: {
            isNodeConnected: () => true,
            getNodeCapabilities: () => ['service.minecraft.tools.v1'],
          },
        },
        { provide: ServiceWorkspaceBroker, useValue: { execute, readRuntime } },
        { provide: RemoteJsonService, useValue: { getJson } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          const r = ctx
            .switchToHttp()
            .getRequest<{ headers: Record<string, string>; user: unknown }>();
          if (r.headers['x-auth'] !== 'yes') throw new UnauthorizedException();
          r.user = {
            id: r.headers['x-actor'] === 'member' ? 8 : 7,
            roles: ['User'],
            permissions: (r.headers['x-permissions'] ?? '').split(','),
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.use(minecraftToolsBodyParser);
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    memberPermissions = ['service:view'];
    execute.mockResolvedValue({});
    readRuntime.mockResolvedValue({});
    getJson.mockResolvedValue({
      id: '0123456789abcdef0123456789abcdef',
      name: 'Tester',
    });
  });
  afterAll(async () => app?.close());
  it('requires authentication and hides foreign services', async () => {
    await request(app.getHttpServer() as Server)
      .get('/services/s1/minecraft-tools')
      .expect(401);
    await request(app.getHttpServer() as Server)
      .get('/services/foreign/minecraft-tools')
      .set('x-auth', 'yes')
      .expect(404);
    await request(app.getHttpServer() as Server)
      .get('/services/s1/minecraft-tools')
      .set('x-auth', 'yes')
      .expect(200);
  });
  it('does not expose Minecraft capabilities with basic service access only', async () => {
    await request(app.getHttpServer() as Server)
      .get('/services/s1/minecraft-tools')
      .set('x-auth', 'yes')
      .set('x-actor', 'member')
      .expect(403);
    expect(readRuntime).not.toHaveBeenCalled();
  });
  it.each([
    ['status', 'service:minecraft:players:view'],
    ['players', 'service:minecraft:players:view'],
    ['worlds', 'service:minecraft:worlds:view'],
    ['config', 'service:minecraft:configuration:view'],
    ['icon', 'service:appearance:view'],
    ['diagnostics', 'service:minecraft:diagnostics:view'],
    ['extensions', 'service:minecraft:extensions:view'],
  ])('protects the %s read with its own module grant', async (view, grant) => {
    const read = () =>
      request(app.getHttpServer() as Server)
        .get(`/services/s1/minecraft-tools/${view}`)
        .set('x-auth', 'yes')
        .set('x-actor', 'member');
    await read().expect(403);
    expect(readRuntime).not.toHaveBeenCalled();
    memberPermissions.push(grant);
    await read().expect(200);
    expect(readRuntime).toHaveBeenCalledWith(
      8,
      's1',
      `minecraft.${view}.read`,
      false,
    );
    memberPermissions = ['service:view'];
    await read().expect(403);
    expect(readRuntime).toHaveBeenCalledTimes(1);
  });
  it('does not let a module reader inspect another module or perform actions', async () => {
    memberPermissions.push('service:minecraft:players:view');
    await request(app.getHttpServer() as Server)
      .get('/services/s1/minecraft-tools/worlds')
      .set('x-auth', 'yes')
      .set('x-actor', 'member')
      .expect(403);
    await request(app.getHttpServer() as Server)
      .post('/services/s1/minecraft-tools/player.action')
      .set('x-auth', 'yes')
      .set('x-actor', 'member')
      .send({ revision, name: 'Tester', action: 'ban' })
      .expect(403);
    expect(readRuntime).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
  it('requires the read prerequisite even when the member has a mutation grant', async () => {
    memberPermissions.push('service:minecraft:moderate');
    const post = () =>
      request(app.getHttpServer() as Server)
        .post('/services/s1/minecraft-tools/player.action')
        .set('x-auth', 'yes')
        .set('x-actor', 'member')
        .send({ revision, name: 'Tester', action: 'ban' });
    await post().expect(403);
    memberPermissions.push('service:minecraft:players:view');
    await post().expect(201);
  });
  it('uses appearance grants rather than Minecraft management to update an icon', async () => {
    const post = () =>
      request(app.getHttpServer() as Server)
        .post('/services/s1/minecraft-tools/icon.save')
        .set('x-auth', 'yes')
        .set('x-actor', 'member')
        .send({ revision, contentBase64: '' });
    memberPermissions.push(
      'service:minecraft:manage',
      'service:appearance:view',
    );
    await post().expect(403);
    memberPermissions.push('service:appearance:manage');
    await post().expect(201);
  });
  it('keeps global administrator read permissions unchanged', async () => {
    await request(app.getHttpServer() as Server)
      .get('/admin/services/s1/minecraft-tools/config')
      .set('x-auth', 'yes')
      .expect(403);
    await request(app.getHttpServer() as Server)
      .get('/admin/services/s1/minecraft-tools/config')
      .set('x-auth', 'yes')
      .set('x-permissions', 'service:read:any')
      .expect(200);
  });
  it('returns diagnostics without private operation results or agent bindings', async () => {
    memberPermissions.push('service:minecraft:diagnostics:view');
    readRuntime.mockResolvedValue({
      running: false,
      world: 'world',
      lastOperation: {
        id: 'operation',
        operation: 'minecraft.config.save',
        status: 'COMPLETED',
        backupId: 'backup',
        nodeId: 'n1',
        request: { secret: 'private' },
        result: { ok: true, data: { values: { motd: 'not authorized' } } },
      },
      unrelated: { players: ['private'] },
    });
    const response = await request(app.getHttpServer() as Server)
      .get('/services/s1/minecraft-tools/diagnostics')
      .set('x-auth', 'yes')
      .set('x-actor', 'member')
      .expect(200);
    expect(response.body).toEqual({
      running: false,
      world: 'world',
      lastOperation: {
        id: 'operation',
        operation: 'minecraft.config.save',
        status: 'COMPLETED',
        backupId: 'backup',
      },
    });
  });
  it('does not expose world exports without both worlds and secret-safe file read access', async () => {
    const download = () =>
      request(app.getHttpServer() as Server)
        .get('/services/s1/minecraft-tools/exports/operation')
        .set('x-auth', 'yes')
        .set('x-actor', 'member');
    memberPermissions.push('service:files:read', 'service:files:secrets');
    await download().expect(403);
    memberPermissions = ['service:view', 'service:minecraft:worlds:view'];
    await download().expect(403);
    expect(execute).not.toHaveBeenCalled();
  });
  it('requires granular permissions and explicit OP/delete confirmation', async () => {
    const op = {
      revision,
      name: 'Tester',
      action: 'op',
      confirmation: 'Minecraft',
    };
    const post = () =>
      request(app.getHttpServer() as Server)
        .post('/admin/services/s1/minecraft-tools/player.action')
        .set('x-auth', 'yes');
    await post()
      .set('x-permissions', 'service:read:any,service:manage:any')
      .send(op)
      .expect(403);
    await post()
      .set('x-permissions', 'service:read:any,service:minecraft:moderate:any')
      .send(op)
      .expect(403);
    await post()
      .set('x-permissions', 'service:read:any,service:minecraft:op:any')
      .send({ ...op, confirmation: 'wrong' })
      .expect(409);
    await post()
      .set('x-permissions', 'service:read:any,service:minecraft:op:any')
      .send(op)
      .expect(201);
    expect(execute).toHaveBeenCalledWith(
      7,
      's1',
      'minecraft.player.action',
      {
        tool: {
          revision,
          name: 'Tester',
          action: 'op',
          uuid: '01234567-89ab-cdef-0123-456789abcdef',
        },
      },
      true,
    );
    await request(app.getHttpServer() as Server)
      .post('/admin/services/s1/minecraft-tools/world.delete')
      .set('x-auth', 'yes')
      .set('x-permissions', 'service:read:any,service:manage:any')
      .send({ revision, name: 'world', confirmation: 'Minecraft' })
      .expect(403);
  });
  it('lets owners moderate their own server but rejects injected private fields', async () => {
    await request(app.getHttpServer() as Server)
      .post('/services/s1/minecraft-tools/player.action')
      .set('x-auth', 'yes')
      .send({ revision, name: 'Tester', action: 'ban' })
      .expect(201);
    await request(app.getHttpServer() as Server)
      .post('/services/s1/minecraft-tools/recovery.acknowledge')
      .set('x-auth', 'yes')
      .send({ confirmation: 'Minecraft', requestIds: ['foreign'] })
      .expect(400);
    expect(() =>
      validateWorkspaceRequest('minecraft.config.save', {
        tool: { revision, values: { motd: 'Safe' } },
        environment: { SECRET: 'bad' },
      }),
    ).toThrow();
  });
  it.each([
    { name: '../world' },
    { source: '/imports/../../world', target: 'new' },
    { name: 'Tester\nop Admin', action: 'op' },
  ])('rejects unsafe world and player input %#', async (input) => {
    const operation =
      'source' in input
        ? 'world.import'
        : 'action' in input
          ? 'player.action'
          : 'world.delete';
    await request(app.getHttpServer() as Server)
      .post(`/services/s1/minecraft-tools/${operation}`)
      .set('x-auth', 'yes')
      .send({ revision, ...input })
      .expect(400);
    expect(execute).not.toHaveBeenCalled();
  });
  it('normalizes icons to 64×64 PNG without metadata before agent dispatch', async () => {
    const content = await sharp(randomBytes(300 * 200 * 3), {
      raw: { width: 300, height: 200, channels: 3 },
    })
      .png()
      .toBuffer();
    expect(content.length).toBeGreaterThan(100_000);
    await request(app.getHttpServer() as Server)
      .post('/services/s1/minecraft-tools/icon.save')
      .set('x-auth', 'yes')
      .send({ revision, contentBase64: content.toString('base64') })
      .expect(201);
    const call = execute.mock.calls[0] as [
      number,
      string,
      string,
      { tool: { contentBase64: string } },
    ];
    const metadata = await sharp(
      Buffer.from(call[3].tool.contentBase64, 'base64'),
    ).metadata();
    expect(metadata).toMatchObject({ width: 64, height: 64, format: 'png' });
    expect(metadata.exif).toBeUndefined();
  });
  it('rejects vector uploads and keeps unrelated JSON bodies small', async () => {
    const contentBase64 = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64"/></svg>',
    ).toString('base64');
    await request(app.getHttpServer() as Server)
      .post('/services/s1/minecraft-tools/icon.save')
      .set('x-auth', 'yes')
      .send({ revision, contentBase64 })
      .expect(409);
    await request(app.getHttpServer() as Server)
      .post('/services/s1/minecraft-tools/config.save')
      .set('x-auth', 'yes')
      .send({ revision, values: { motd: 'x'.repeat(200_000) } })
      .expect(413);
    expect(execute).not.toHaveBeenCalled();
  });
});
