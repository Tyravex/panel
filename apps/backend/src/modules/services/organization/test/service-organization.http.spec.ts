import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { defaultServiceOrganization } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceOrganizationController } from '../service-organization.controller';
import { ServiceOrganizationService } from '../service-organization.service';
describe('Service organization HTTP contract', () => {
  let app: INestApplication<Server>;
  let actor: number | null;
  const service = { get: jest.fn(), save: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceOrganizationController],
      providers: [{ provide: ServiceOrganizationService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (actor === null) throw new UnauthorizedException();
          context.switchToHttp().getRequest<{ user: { id: number } }>().user = {
            id: actor,
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    actor = 7;
    service.get.mockResolvedValue(defaultServiceOrganization());
    service.save.mockResolvedValue(defaultServiceOrganization());
  });
  afterAll(() => app.close());
  it('rejects unauthenticated reads and writes', async () => {
    actor = null;
    await request(app.getHttpServer())
      .get('/user/service-organization')
      .expect(401);
    await request(app.getHttpServer())
      .put('/user/service-organization')
      .send(defaultServiceOrganization())
      .expect(401);
    expect(service.save).not.toHaveBeenCalled();
  });
  it('always takes account identity from the authenticated session', async () => {
    await request(app.getHttpServer())
      .get('/user/service-organization')
      .expect(200);
    await request(app.getHttpServer())
      .put('/user/service-organization')
      .send(defaultServiceOrganization())
      .expect(200);
    expect(service.get).toHaveBeenCalledWith(7);
    expect(service.save).toHaveBeenCalledWith(7, defaultServiceOrganization());
  });
  it.each([
    { userId: 99 },
    { permissions: ['service:power:start'] },
    { scope: 'admin' },
  ])('rejects identity and permission injection: %j', async (extra) => {
    await request(app.getHttpServer())
      .put('/user/service-organization')
      .send({ ...defaultServiceOrganization(), ...extra })
      .expect(400);
    expect(service.save).not.toHaveBeenCalled();
  });
  it.each([undefined, null, [], {}, { groups: [], order: [] }])(
    'rejects missing or malformed data: %j',
    async (data) => {
      await request(app.getHttpServer())
        .put('/user/service-organization')
        .send({ revision: 0, data })
        .expect(400);
      expect(service.save).not.toHaveBeenCalled();
    },
  );
  it('validates nested groups and preferences rather than storing arbitrary JSON', async () => {
    const input = defaultServiceOrganization();
    input.data.groups.push({
      id: 'not-a-uuid',
      name: 'x',
      color: 'violet',
      collapsed: false,
      serviceIds: [],
    });
    await request(app.getHttpServer())
      .put('/user/service-organization')
      .send(input)
      .expect(400);
    const invalid = {
      ...defaultServiceOrganization(),
      data: {
        ...defaultServiceOrganization().data,
        preferences: {
          sort: 'sql',
          status: 'all',
          ownership: 'all',
          favoritesOnly: false,
        },
      },
    };
    await request(app.getHttpServer())
      .put('/user/service-organization')
      .send(invalid)
      .expect(400);
    expect(service.save).not.toHaveBeenCalled();
  });
});
