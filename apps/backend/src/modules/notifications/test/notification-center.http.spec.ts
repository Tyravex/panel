import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import { sign } from 'jsonwebtoken';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import type { NotificationSummary } from '@shared/types';
import { JwtStrategy } from '@/modules/auth/strategies/jwt.strategy';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationSummaryService } from '../summary/notification-summary.service';
import { NotificationsController } from '../notifications.controller';
import { NotificationsService } from '../notifications.service';
import {
  NotificationPreferencesController,
  ServiceNotificationPreferencesController,
} from '../notification-preferences.controller';
import { NotificationPreferencesService } from '../notification-preferences.service';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';

describe('Notification center real JWT boundaries', () => {
  const secret = 'isolated-notification-center-http-fixture';
  const oldSecret = process.env.JWT_SECRET,
    oldCors = process.env.CORS_ORIGIN;
  let app: INestApplication<Server>;
  let grants: string[] = [],
    ownerId = 7,
    memberPermissions: string[] | null = null;
  const tx = {
    notificationPreference: { findUnique: jest.fn(), upsert: jest.fn() },
    panelSetting: { upsert: jest.fn() },
    notification: { updateManyAndReturn: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const db = {
    user: { findUnique: jest.fn() },
    session: { findUnique: jest.fn() },
    service: { findUnique: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    notificationPreference: { findUnique: jest.fn(), findMany: jest.fn() },
    panelSetting: { findUnique: jest.fn() },
    notification: { findMany: jest.fn(), updateMany: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn((callback: (client: typeof tx) => Promise<unknown>) =>
      callback(tx),
    ),
  };
  const jwt = () =>
    sign({ sub: 7, sid: 'session-7', tokenType: 'access' }, secret, {
      expiresIn: 600,
    });
  beforeAll(async () => {
    process.env.JWT_SECRET = secret;
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    const module = await Test.createTestingModule({
      controllers: [
        NotificationsController,
        NotificationPreferencesController,
        ServiceNotificationPreferencesController,
      ],
      providers: [
        JwtStrategy,
        NotificationsService,
        NotificationSummaryService,
        NotificationPreferencesService,
        CookieMutationOriginGuard,
        { provide: PrismaService, useValue: db },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>({
      logger: false,
    });
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    grants = [];
    ownerId = 7;
    memberPermissions = null;
    db.user.findUnique.mockImplementation(() =>
      Promise.resolve({
        id: 7,
        isActive: true,
        username: 'reader',
        roles: [
          {
            role: {
              name: 'Reader',
              permissions: grants.map((name) => ({ name })),
            },
          },
        ],
      }),
    );
    db.session.findUnique.mockResolvedValue({
      id: 'session-7',
      userId: 7,
      expiresAt: new Date(Date.now() + 60000),
      revokedAt: null,
    });
    db.service.findUnique.mockImplementation(() =>
      Promise.resolve({ userId: ownerId }),
    );
    db.serviceMember.findUnique.mockImplementation(() =>
      Promise.resolve(
        memberPermissions
          ? { permissions: memberPermissions, user: { isActive: true } }
          : null,
      ),
    );
    db.notificationPreference.findUnique.mockResolvedValue(null);
    db.notificationPreference.findMany.mockResolvedValue([]);
    db.panelSetting.findUnique.mockResolvedValue(null);
    tx.notificationPreference.findUnique.mockResolvedValue(null);
    tx.notificationPreference.upsert.mockResolvedValue({});
    db.notification.findMany.mockResolvedValue([]);
    tx.notification.updateManyAndReturn.mockResolvedValue([{ id: 1 }]);
  });
  afterAll(async () => {
    await app.close();
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
    if (oldCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = oldCors;
  });
  it('does not infer administrative audience from the recipient role', async () => {
    grants = ['system:read', 'node:read'];
    db.notification.findMany.mockResolvedValue([
      {
        id: 1,
        userId: 7,
        content: 'Private account notice',
        audience: 'PERSONAL',
        category: 'ACCOUNT',
        severity: 'info',
      },
    ]);
    const response = await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(200);
    expect((response.body as { audience: string }[])[0].audience).toBe(
      'PERSONAL',
    );
  });
  it('requires event-specific current permissions even when an administrative role remains', async () => {
    grants = ['system:read', 'node:read'];
    db.notification.findMany.mockResolvedValue([
      {
        id: 2,
        userId: 7,
        content:
          'tyravex:system:v1:' +
          JSON.stringify({
            event: 'nodeOffline',
            resourceId: 'node-1',
            resourceName: 'Node',
          }),
        audience: 'ADMIN',
        category: 'INFRASTRUCTURE',
        eventKey: 'nodeOffline',
        severity: 'error',
      },
    ]);
    const before = await request(app.getHttpServer())
      .get('/notifications/history?audience=admin')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(200);
    expect((before.body as { items: unknown[] }).items).toHaveLength(1);
    grants = ['system:read'];
    const after = await request(app.getHttpServer())
      .get('/notifications/history?audience=admin')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(200);
    expect((after.body as { items: unknown[] }).items).toHaveLength(0);
    grants = [];
    await request(app.getHttpServer())
      .get('/notifications/history?audience=admin')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(403);
  });
  it('allows personal service preferences to owners and view-only members, never unrelated accounts', async () => {
    await request(app.getHttpServer())
      .get('/services/service-1/notification-preferences')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(200);
    ownerId = 9;
    memberPermissions = ['service:view'];
    await request(app.getHttpServer())
      .get('/services/service-1/notification-preferences')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(200);
    memberPermissions = null;
    await request(app.getHttpServer())
      .get('/services/service-1/notification-preferences')
      .set('Authorization', `Bearer ${jwt()}`)
      .expect(404);
  });
  it('validates nested delivery choices and cannot write another account or enable an unknown channel', async () => {
    for (const input of [
      { userId: 9, channels: { panel: false } },
      { channels: { webhook: true } },
      { categories: { UNKNOWN: true } },
      { channels: { sound: 'true' } },
    ])
      await request(app.getHttpServer())
        .patch('/notifications/preferences')
        .set('Authorization', `Bearer ${jwt()}`)
        .send(input)
        .expect(400);
    expect(tx.notificationPreference.upsert).not.toHaveBeenCalled();
  });
  it('applies date/resource/category filters only after validating their bounded contracts', async () => {
    for (const query of [
      'from=not-a-date',
      'resourceType=SECRET',
      'category=OTHER',
      'limit=999',
      'from=2026-12-19&to=2026-12-18',
    ])
      await request(app.getHttpServer())
        .get('/notifications/history?' + query)
        .set('Authorization', `Bearer ${jwt()}`)
        .expect(400);
    expect(db.notification.findMany).not.toHaveBeenCalled();
  });
  it('marks only matching occurrence revisions in one bounded batch', async () => {
    db.notification.findMany.mockResolvedValue([
      {
        id: 1,
        userId: 7,
        content: 'Personal',
        audience: 'PERSONAL',
        occurrences: 2,
      },
    ]);
    const response = await request(app.getHttpServer())
      .patch('/notifications/read-batch')
      .set('Authorization', `Bearer ${jwt()}`)
      .send({ items: [{ id: 1, occurrences: 2 }] })
      .expect(200);
    expect(response.body).toEqual({ count: 1, ids: [1] });
    expect(tx.notification.updateManyAndReturn).toHaveBeenCalledWith({
      where: {
        AND: [
          { userId: 7 },
          { audience: 'PERSONAL' },
          { OR: [{ id: 1, occurrences: 2 }] },
        ],
      },
      data: { read: true },
      select: { id: true },
    });
    await request(app.getHttpServer())
      .patch('/notifications/read-batch')
      .set('Authorization', `Bearer ${jwt()}`)
      .send({
        items: Array.from({ length: 201 }, () => ({ id: 1, occurrences: 2 })),
      })
      .expect(400);
  });
  it('authenticates summary requests and never exposes administrative counts to a personal-only account', async () => {
    await request(app.getHttpServer())
      .get('/notifications/summary')
      .expect(401);
    expect(db.$queryRaw).not.toHaveBeenCalled();
    const personal = await request(app.getHttpServer())
      .get('/notifications/summary')
      .set('Authorization', 'Bearer ' + jwt())
      .expect(200);
    expect(personal.body).toEqual({
      personal: { unread: 0 },
      administrative: null,
    });
    grants = ['node:read'];
    const admin = await request(app.getHttpServer())
      .get('/notifications/summary')
      .set('Authorization', 'Bearer ' + jwt())
      .expect(200);
    expect((admin.body as NotificationSummary).administrative).toEqual({
      unread: 0,
      errorUnread: 0,
      criticalUnread: 0,
      importantUnread: 0,
    });
    for (const audience of ['PERSONAL', 'other', 'admin&userId=9'])
      await request(app.getHttpServer())
        .get('/notifications?audience=' + audience)
        .set('Authorization', 'Bearer ' + jwt())
        .expect(400);
  });
  it('rejects cross-origin read and unread mutations with cookie authentication', async () => {
    for (const action of ['read-batch', 'unread-batch'])
      await request(app.getHttpServer())
        .patch('/notifications/' + action)
        .set('Cookie', 'access_token=' + jwt())
        .set('Origin', 'https://untrusted.example')
        .send({ items: [{ id: 1, occurrences: 1 }] })
        .expect(403);
    expect(tx.notification.updateManyAndReturn).not.toHaveBeenCalled();
  });
});
