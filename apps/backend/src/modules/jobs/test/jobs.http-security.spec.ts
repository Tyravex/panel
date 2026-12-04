import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import { sign } from 'jsonwebtoken';
import request from 'supertest';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtStrategy } from '@/modules/auth/strategies/jwt.strategy';
import { JobsController } from '../jobs.controller';
import { JobsService } from '../jobs.service';

describe('Service job HTTP security and retired submissions', () => {
  let app: INestApplication<Server>;
  const previousSecret = process.env.JWT_SECRET;
  const secret = 'service-job-history-test-only';
  const userFindUnique = jest.fn();
  const sessionFindUnique = jest.fn();
  const findMany = jest.fn();
  const findFirst = jest.fn();
  const tokenFor = (permissions: string[] = []) => {
    userFindUnique.mockResolvedValue({
      id: 7,
      username: 'fixture',
      email: 'fixture@example.invalid',
      isActive: true,
      roles: [
        {
          role: {
            name: 'fixture',
            permissions: permissions.map((name) => ({ name })),
          },
        },
      ],
    });
    sessionFindUnique.mockResolvedValue({
      id: 'session',
      userId: 7,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60000),
    });
    return sign({ sub: 7, sid: 'session', tokenType: 'access' }, secret, {
      expiresIn: '1h',
    });
  };
  beforeAll(async () => {
    process.env.JWT_SECRET = secret;
    const module = await Test.createTestingModule({
      controllers: [JobsController],
      providers: [
        JobsService,
        JwtStrategy,
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique: userFindUnique },
            session: { findUnique: sessionFindUnique },
            job: { findMany, findFirst },
          },
        },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  beforeEach(() => {
    jest.resetAllMocks();
    findMany.mockResolvedValue([]);
    findFirst.mockResolvedValue(null);
  });
  it('requires a valid session for reads and retired submission endpoints', async () => {
    await request(app.getHttpServer()).get('/jobs').expect(401);
    await request(app.getHttpServer()).get('/jobs/job-1').expect(401);
    await request(app.getHttpServer())
      .post('/jobs')
      .send({ serverId: 20, type: 'START' })
      .expect(401);
    expect(findMany).not.toHaveBeenCalled();
  });
  it('uses the authenticated requester for history filters', async () => {
    const token = tokenFor();
    await request(app.getHttpServer())
      .get('/jobs?userId=999')
      .set('Authorization', 'Bearer ' + token)
      .expect(200);
    const [query] = findMany.mock.calls[0] as [
      { where: { userId: number; service: unknown }; take: number },
    ];
    expect(query.where.userId).toBe(7);
    expect(query.where.service).toBeDefined();
    expect(query.take).toBe(100);
  });
  it('rejects foreign job IDs', async () => {
    const token = tokenFor();
    await request(app.getHttpServer())
      .get('/jobs/foreign')
      .set('Authorization', 'Bearer ' + token)
      .expect(404);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'foreign', userId: 7 } }),
    );
  });
  it.each([[], ['server:manage:any'], ['service:manage:any']])(
    'never revives legacy dispatch for grants %j',
    async (...args) => {
      const permissions = args.flat();
      const token = tokenFor(permissions);
      await request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', 'Bearer ' + token)
        .send({
          serverId: 20,
          serviceId: 'service-1',
          userId: 999,
          type: 'INSTALL',
        })
        .expect(410);
      expect(findMany).not.toHaveBeenCalled();
      expect(findFirst).not.toHaveBeenCalled();
    },
  );
  it('rejects a revoked session before exposing history', async () => {
    const token = tokenFor();
    sessionFindUnique.mockResolvedValue({
      id: 'session',
      userId: 7,
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60000),
    });
    await request(app.getHttpServer())
      .get('/jobs')
      .set('Authorization', 'Bearer ' + token)
      .expect(401);
  });
});
