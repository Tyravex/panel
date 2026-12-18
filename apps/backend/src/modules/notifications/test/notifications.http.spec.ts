import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { sign } from 'jsonwebtoken';

import { NotificationsController } from '../notifications.controller';
import { NotificationsService } from '../notifications.service';
import { JwtStrategy } from '@/modules/auth/strategies/jwt.strategy';
import { PrismaService } from '@/prisma/prisma.service';

describe('NotificationsController HTTP security', () => {
  let app: INestApplication<Server>;

  const findUnique = jest.fn();
  const sessionFindUnique = jest.fn();
  const executeRaw = jest.fn();
  const originalJwtSecret = process.env.JWT_SECRET;

  const previousCors = process.env.CORS_ORIGIN;
  beforeAll(async () => {
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    // Use a test-only secret.
    process.env.JWT_SECRET = 'tyravex-notifications-http-test-only';

    const moduleRef = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        NotificationsService,
        JwtStrategy,
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique },
            session: { findUnique: sessionFindUnique },
            $executeRaw: executeRaw,
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication<INestApplication<Server>>();
    await app.init();
  });

  afterAll(async () => {
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
    await app?.close();

    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns 401 without JWT', async () => {
    await request(app.getHttpServer())
      .patch('/notifications/10/read')
      .expect(401);

    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('restricts the update to the authenticated user', async () => {
    findUnique.mockResolvedValue({
      id: 2,
      username: 'regular-user',
      email: 'regular@example.invalid',
      isActive: true,
      avatar: null,
      language: 'en',
      createdAt: new Date(),
      updatedAt: new Date(),
      roles: [],
    });

    // No notification matches both ID 10 and user ID 2.
    sessionFindUnique.mockResolvedValue({
      id: 'notifications-http-session',
      userId: 2,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    });
    executeRaw.mockResolvedValue(0);

    const token = sign(
      {
        sub: 2,
        email: 'regular@example.invalid',
        sid: 'notifications-http-session',
        tokenType: 'access',
      },
      process.env.JWT_SECRET!,
      { expiresIn: '1h' },
    );

    await request(app.getHttpServer())
      .patch('/notifications/10/read')
      .set('Authorization', `Bearer ${token}`)
      .expect(200, 'false');

    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(executeRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.arrayContaining([10, 2]) as unknown,
        sql: expect.stringContaining('n."userId" = ?') as unknown,
      }),
    );
  });

  it('does not expose the removed test endpoint', async () => {
    await request(app.getHttpServer()).get('/test/notify').expect(404);
  });
});
