import type { Server } from 'node:http';
import type { Request as ExpressRequest } from 'express';
import {
  ExecutionContext,
  type INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import {
  ServiceDatabasesController,
  AdminDatabaseHostsController,
} from '../service-databases.controller';
import { ServiceDatabasesService } from '../service-databases.service';
import { DatabaseHostsService } from '../database-hosts.service';
import { DatabaseProvidersService } from '../providers/database-providers.service';
describe('Database HTTP scope boundaries', () => {
  let app: INestApplication;
  const tx = {
    $queryRaw: jest.fn(),
    service: { findUnique: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
  };
  const hosts = {
    ready: jest.fn(),
    requireReady: jest.fn(),
    list: jest.fn(),
    details: jest.fn(),
  };
  const provider = { for: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceDatabasesController, AdminDatabaseHostsController],
      providers: [
        ServiceDatabasesService,
        {
          provide: PrismaService,
          useValue: {
            ...tx,
            $transaction: (fn: (value: typeof tx) => unknown) => fn(tx),
          },
        },
        { provide: DatabaseHostsService, useValue: hosts },
        { provide: DatabaseProvidersService, useValue: provider },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<
            ExpressRequest & {
              user: { id: number; permissions?: string[]; roles?: string[] };
            }
          >();
          const actor = Number(req.headers['x-actor']);
          if (!actor) throw new UnauthorizedException();
          req.user = {
            id: actor,
            permissions:
              req.headers['x-admin'] === 'yes' ? ['service:manage:any'] : [],
            roles: ['Owner'],
          };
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
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ id: 'service' }]);
    tx.service.findUnique.mockResolvedValue({ userId: 1 });
    tx.serviceMember.findUnique.mockResolvedValue({
      permissions: ['service:view', 'service:databases:view'],
      user: { isActive: true },
    });
    hosts.ready.mockResolvedValue(false);
    hosts.list.mockResolvedValue({ state: 'ready', hosts: [] });
  });
  it('requires authentication and explicit global admin privileges regardless of role name', async () => {
    await request(app.getHttpServer() as Server)
      .get('/services/service/databases')
      .expect(401);
    await request(app.getHttpServer() as Server)
      .get('/admin/database-hosts')
      .set('x-actor', '2')
      .expect(403);
    await request(app.getHttpServer() as Server)
      .get('/admin/database-hosts')
      .set('x-actor', '2')
      .set('x-admin', 'yes')
      .expect(200);
  });
  it('protects edit metadata with global permissions and prevents caching it', async () => {
    hosts.details.mockResolvedValue({
      id: 'host',
      username: 'admin',
      hasPassword: true,
    });
    await request(app.getHttpServer() as Server)
      .get('/admin/database-hosts/host')
      .expect(401);
    await request(app.getHttpServer() as Server)
      .get('/admin/database-hosts/host')
      .set('x-actor', '2')
      .expect(403);
    expect(hosts.details).not.toHaveBeenCalled();
    const response = await request(app.getHttpServer() as Server)
      .get('/admin/database-hosts/host')
      .set('x-actor', '2')
      .set('x-admin', 'yes')
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(hosts.details).toHaveBeenCalledWith('host');
    expect(response.body).toEqual({
      id: 'host',
      username: 'admin',
      hasPassword: true,
    });
  });
  it('allows migration status reads but blocks member provisioning without manage', async () => {
    const response = await request(app.getHttpServer() as Server)
      .get('/services/service/databases')
      .set('x-actor', '2')
      .expect(200);
    expect((response.body as { state: string }).state).toBe(
      'migration-required',
    );
    await request(app.getHttpServer() as Server)
      .post('/services/service/databases')
      .set('x-actor', '2')
      .send({ name: 'one', hostId: 'host' })
      .expect(403);
    expect(provider.for).not.toHaveBeenCalled();
  });
  it('does not disclose passwords to database viewers or accept administrative scope from input', async () => {
    await request(app.getHttpServer() as Server)
      .post('/services/service/databases/database/users/user/credentials')
      .set('x-actor', '2')
      .expect(403);
    await request(app.getHttpServer() as Server)
      .post('/services/service/databases')
      .set('x-actor', '2')
      .send({ name: 'one', hostId: 'host', administrative: true })
      .expect(400);
  });
});
