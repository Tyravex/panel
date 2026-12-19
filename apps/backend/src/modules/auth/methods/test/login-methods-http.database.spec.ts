import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PassportModule } from '@nestjs/passport';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { sign } from 'jsonwebtoken';
import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { JwtStrategy } from '../../strategies/jwt.strategy';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { SensitiveActionsService } from '../../security/sensitive-actions.service';
import { MfaService } from '../../security/mfa.service';
import { RegistrationRateLimitStore } from '../../registration-rate-limit.store';
import { AdminMethodsController } from '../admin-methods.controller';
import { AccountMethodsController } from '../account-methods.controller';
import { AccountMethodsService } from '../account-methods.service';
import { MethodSettingsService } from '../method-settings.service';
import { PasskeysService } from '../passkeys.service';
import { OAuthLoginService } from '../oauth-login.service';

const databaseUrl = requireIntegrationDatabase();
describe('login method HTTP boundaries with real JWT and PostgreSQL', () => {
  let app: INestApplication,
    db: PrismaService,
    actor: number,
    sid: string,
    roleId: string;
  const original = {
    database: process.env.DATABASE_URL,
    jwt: process.env.JWT_SECRET,
    url: process.env.PANEL_PUBLIC_URL,
  };
  const base = '/admin/authentication-methods';
  const token = () =>
    sign({ sub: actor, sid, tokenType: 'access' }, process.env.JWT_SECRET!, {
      expiresIn: '5m',
    });
  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    process.env.PANEL_PUBLIC_URL = 'https://panel.example.test';
    db = new PrismaService();
    await db.$connect();
    if (await db.authenticationMethodSettings.count())
      throw Error('REFUSE_EXISTING_SETTINGS');
    actor = (
      await db.user.create({
        data: {
          username: `http_${randomUUID().slice(0, 8)}`,
          email: `${randomUUID()}@methods.invalid`,
          password: await bcrypt.hash('fixture-password', 4),
        },
      })
    ).id;
    sid = (
      await db.session.create({
        data: { userId: actor, expiresAt: new Date(Date.now() + 3600000) },
      })
    ).id;
    const runtime = new PluginRuntimeService(db),
      settings = new MethodSettingsService(db);
    const limits = {
      consumeBucket: jest.fn().mockResolvedValue({ allowed: true }),
    };
    const sensitive = new SensitiveActionsService(db, limits as never);
    const mfa = new MfaService(db, {} as never, sensitive, limits as never);
    const module = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [AdminMethodsController, AccountMethodsController],
      providers: [
        JwtAuthGuard,
        { provide: JwtStrategy, useValue: new JwtStrategy(db) },
        { provide: MethodSettingsService, useValue: settings },
        { provide: PluginRuntimeService, useValue: runtime },
        {
          provide: AccountMethodsService,
          useValue: new AccountMethodsService(db, settings, runtime),
        },
        { provide: SensitiveActionsService, useValue: sensitive },
        { provide: MfaService, useValue: mfa },
        { provide: RegistrationRateLimitStore, useValue: limits },
        { provide: PasskeysService, useValue: {} },
        { provide: OAuthLoginService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    if (actor) {
      await db.adminAuditLog.deleteMany({ where: { actorId: actor } });
      await db.user.delete({ where: { id: actor } });
    }
    if (roleId) await db.role.delete({ where: { id: roleId } });
    await db.authenticationMethodSettings.deleteMany();
    await db.$disconnect();
    for (const [key, value] of Object.entries({
      DATABASE_URL: original.database,
      JWT_SECRET: original.jwt,
      PANEL_PUBLIC_URL: original.url,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  it('requires a valid access token for account and administrative endpoints', async () => {
    for (const path of [base, '/user/security/login-methods'])
      await request(app.getHttpServer() as Server)
        .get(path)
        .expect(401);
    await request(app.getHttpServer() as Server)
      .get(base)
      .set('Authorization', 'Bearer invalid')
      .expect(401);
  });
  it('exposes only the authenticated account and denies global settings to a regular user', async () => {
    const response = await request(app.getHttpServer() as Server)
      .get('/user/security/login-methods')
      .set('Authorization', `Bearer ${token()}`)
      .expect(200);
    expect(response.body).toMatchObject({ passkeys: [], identities: [] });
    expect(response.headers['cache-control']).toBe('no-store');
    await request(app.getHttpServer() as Server)
      .get(base)
      .set('Authorization', `Bearer ${token()}`)
      .expect(403);
  });
  it('separates security:read from security:manage using stored role permissions', async () => {
    roleId = (
      await db.role.create({
        data: {
          name: `auth_http_${randomUUID()}`,
          permissions: { connect: { name: 'security:read' } },
          users: { create: { userId: actor } },
        },
      })
    ).id;
    await request(app.getHttpServer() as Server)
      .get(base)
      .set('Authorization', `Bearer ${token()}`)
      .expect(200);
    await request(app.getHttpServer() as Server)
      .patch(base)
      .set('Authorization', `Bearer ${token()}`)
      .set('Origin', process.env.PANEL_PUBLIC_URL!)
      .send({
        enabled: true,
        version: 0,
        confirmationPassword: 'fixture-password',
      })
      .expect(403);
    expect(await db.authenticationMethodSettings.count()).toBe(0);
  });
  it('requires trusted Origin, exact fields and password before a policy change', async () => {
    await db.role.update({
      where: { id: roleId },
      data: { permissions: { connect: { name: 'security:manage' } } },
    });
    const body = {
      enabled: true,
      version: 0,
      confirmationPassword: 'fixture-password',
    };
    for (const origin of ['', 'https://untrusted.invalid'])
      await request(app.getHttpServer() as Server)
        .patch(base)
        .set('Authorization', `Bearer ${token()}`)
        .set('Origin', origin)
        .send(body)
        .expect(403);
    await request(app.getHttpServer() as Server)
      .patch(base)
      .set('Authorization', `Bearer ${token()}`)
      .set('Origin', process.env.PANEL_PUBLIC_URL!)
      .send({ ...body, userId: actor })
      .expect(400);
    await request(app.getHttpServer() as Server)
      .patch(base)
      .set('Authorization', `Bearer ${token()}`)
      .set('Origin', process.env.PANEL_PUBLIC_URL!)
      .send({ ...body, confirmationPassword: 'wrong' })
      .expect(400);
    expect(await db.authenticationMethodSettings.count()).toBe(0);
    await request(app.getHttpServer() as Server)
      .patch(base)
      .set('Authorization', `Bearer ${token()}`)
      .set('Origin', process.env.PANEL_PUBLIC_URL!)
      .send(body)
      .expect(200);
    expect(
      (
        await db.authenticationMethodSettings.findUniqueOrThrow({
          where: { id: 1 },
        })
      ).passkeysEnabled,
    ).toBe(true);
  });
  it('rejects a revoked session even when the JWT signature and expiry are valid', async () => {
    await db.session.update({
      where: { id: sid },
      data: { revokedAt: new Date() },
    });
    await request(app.getHttpServer() as Server)
      .get(base)
      .set('Authorization', `Bearer ${token()}`)
      .expect(401);
  });
});
