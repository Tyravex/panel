import type { Server } from 'node:http';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { AppModule } from '@/app.module';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';

const databaseUrl = requireIntegrationDatabase();
describe('System settings application wiring on isolated PostgreSQL and Redis', () => {
  let app: INestApplication<Server>,
    db: PrismaService,
    userId: number,
    roleId: string;
  const name = 'system_smoke_' + randomUUID(),
    password = 'smoke-test-password-992';
  const previous = {
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = randomBytes(48).toString('hex');
    process.env.JWT_REFRESH_SECRET = randomBytes(48).toString('hex');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    await app.init();
    db = module.get(PrismaService);
    const role = await db.role.create({
      data: {
        name,
        permissions: {
          connect: [{ name: 'system:read' }, { name: 'security:read' }],
        },
      },
    });
    roleId = role.id;
    const user = await db.user.create({
      data: {
        username: name,
        email: name + '@test.invalid',
        password: await bcrypt.hash(password, 12),
        roles: { create: { roleId } },
      },
    });
    userId = user.id;
  }, 60000);
  afterAll(async () => {
    try {
      if (userId) {
        await db.authenticationChallenge.deleteMany({ where: { userId } });
        await db.adminAuditLog.deleteMany({ where: { actorId: userId } });
        await db.user.delete({ where: { id: userId } });
      }
      if (roleId) await db.role.delete({ where: { id: roleId } });
    } finally {
      try {
        await app?.close();
      } finally {
        for (const [key, value] of Object.entries(previous))
          if (value === undefined) delete process.env[key];
          else process.env[key] = value;
      }
    }
  });
  it('boots all providers, signs in, projects diagnostics and denies configuration changes without management permission', async () => {
    await request(app.getHttpServer())
      .get('/maintenance')
      .expect(200)
      .expect((response) =>
        expect(response.body).toMatchObject({ active: false, mode: 'off' }),
      );
    await request(app.getHttpServer())
      .get('/admin/system/diagnostics')
      .expect(401);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ usernameOrEmail: name, password })
      .expect(201);
    const cookies = login.headers['set-cookie'] as unknown as string[];
    expect(cookies).toHaveLength(2);
    await request(app.getHttpServer())
      .get('/admin/system/diagnostics')
      .set('Cookie', cookies)
      .expect(200)
      .expect((response) =>
        expect(response.body).toMatchObject({
          prerequisites: { loginProtectionReady: true },
          health: { database: { status: 'ok' } },
        }),
      );
    await request(app.getHttpServer())
      .get('/user/security/sessions')
      .set('Cookie', cookies)
      .expect(200)
      .expect((response) =>
        expect(response.body).toMatchObject({
          items: [expect.objectContaining({ current: true, userAgent: null })],
        }),
      );
    await request(app.getHttpServer())
      .patch('/admin/configuration/security')
      .set('Cookie', cookies)
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .get('/admin/system/backups')
      .set('Cookie', cookies)
      .expect(403);
  }, 30000);
});
