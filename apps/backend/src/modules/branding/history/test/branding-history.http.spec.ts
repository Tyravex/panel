import {
  ConflictException,
  Injectable,
  type INestApplication,
} from '@nestjs/common';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import cookieParser from 'cookie-parser';
import { sign } from 'jsonwebtoken';
import { ExtractJwt, Strategy } from 'passport-jwt';
import request from 'supertest';
import { DEFAULT_PANEL_BRANDING } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { BrandingService } from '../../branding.service';
import { BrandingHistoryController } from '../branding-history.controller';
import { BrandingHistoryService } from '../branding-history.service';

const secret = randomBytes(32).toString('hex');
const id = 'cm12345678901234567890123';
const time = new Date('2026-12-18T12:00:00.000Z');
@Injectable()
class HistoryFixtureStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      secretOrKey: secret,
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => {
          const token: unknown = (
            req.cookies as Record<string, unknown> | undefined
          )?.access_token;
          return typeof token === 'string' ? token : null;
        },
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
    });
  }
  validate(payload: { sub: number; permissions: string[] }) {
    return { id: payload.sub, permissions: payload.permissions };
  }
}

describe('Branding history HTTP authentication, permissions and restore origins', () => {
  const previousCors = process.env.CORS_ORIGIN;
  const origin = 'https://panel.example.test';
  const token = (permissions: string[]) =>
    sign({ sub: 7, permissions }, secret, { expiresIn: 600 });
  const admin = token(['settings:read', 'settings:manage']);
  const reader = token(['settings:read']);
  const update = jest.fn();
  const prisma = {
    panelBrandingSettings: { findUnique: jest.fn() },
    panelBrandingHistory: { findUnique: jest.fn(), findMany: jest.fn() },
  };
  let app: INestApplication<Server>;
  beforeAll(async () => {
    process.env.CORS_ORIGIN = origin;
    const module = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
      controllers: [BrandingHistoryController],
      providers: [
        HistoryFixtureStrategy,
        JwtAuthGuard,
        CookieMutationOriginGuard,
        BrandingHistoryService,
        { provide: PrismaService, useValue: prisma },
        { provide: BrandingService, useValue: { update } },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>({
      logger: false,
    });
    app.use(cookieParser());
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    const row = {
      ...DEFAULT_PANEL_BRANDING,
      id,
      actorId: 7,
      reason: 'UPDATE',
      restoredFromId: null,
      createdAt: time,
      brandingUpdatedAt: time,
    };
    prisma.panelBrandingSettings.findUnique.mockResolvedValue({
      updatedAt: time,
    });
    prisma.panelBrandingHistory.findUnique.mockResolvedValue(row);
    prisma.panelBrandingHistory.findMany.mockResolvedValue([row]);
    update.mockResolvedValue({
      ...DEFAULT_PANEL_BRANDING,
      updatedAt: time.toISOString(),
    });
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });
  const cookie = (jwt = admin) => `access_token=${jwt}`;
  const endpoint = `/admin/branding/history/${id}/restore`;
  it('rejects anonymous callers and readers cannot restore', async () => {
    await request(app.getHttpServer())
      .get('/admin/branding/history')
      .expect(401);
    await request(app.getHttpServer())
      .post(endpoint)
      .set('Origin', origin)
      .send({ expectedUpdatedAt: null })
      .expect(401);
    await request(app.getHttpServer())
      .get('/admin/branding/history')
      .set('Cookie', cookie(reader))
      .expect(200);
    await request(app.getHttpServer())
      .post(endpoint)
      .set('Cookie', cookie(reader))
      .set('Origin', origin)
      .send({ expectedUpdatedAt: null })
      .expect(403);
    expect(update).not.toHaveBeenCalled();
  });
  it('validates bounded filters over HTTP instead of passing arbitrary queries to Prisma', async () => {
    await request(app.getHttpServer())
      .get('/admin/branding/history?limit=31')
      .set('Cookie', cookie())
      .expect(400);
    await request(app.getHttpServer())
      .get('/admin/branding/history?cursor=../../other')
      .set('Cookie', cookie())
      .expect(400);
    expect(prisma.panelBrandingHistory.findMany).not.toHaveBeenCalled();
  });
  it('restores a persisted snapshot for a trusted administrator and propagates stale CAS conflicts', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .set('Cookie', cookie())
      .set('Origin', origin)
      .send({ expectedUpdatedAt: time.toISOString() })
      .expect(200);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ expectedUpdatedAt: time.toISOString() }),
      7,
      id,
    );
    update.mockRejectedValueOnce(
      new ConflictException('BRANDING_SETTINGS_CHANGED'),
    );
    const response = await request(app.getHttpServer())
      .post(endpoint)
      .set('Cookie', cookie())
      .set('Origin', origin)
      .send({ expectedUpdatedAt: null })
      .expect(409);
    expect((response.body as { message: string }).message).toBe(
      'BRANDING_SETTINGS_CHANGED',
    );
  });
  it.each(['https://customer.example.test', 'null', undefined])(
    'rejects untrusted or missing cookie Origin %p',
    async (value) => {
      const pending = request(app.getHttpServer())
        .post(endpoint)
        .set('Cookie', cookie());
      if (value) pending.set('Origin', value);
      await pending.send({ expectedUpdatedAt: null }).expect(403);
      expect(update).not.toHaveBeenCalled();
    },
  );
  it('allows a signature-verified Bearer client without cookies or Origin', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .set('Authorization', `Bearer ${admin}`)
      .send({ expectedUpdatedAt: null })
      .expect(200);
  });
  it('rejects body fields that could replace the historical snapshot', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .set('Cookie', cookie())
      .set('Origin', origin)
      .send({ expectedUpdatedAt: null, panelName: 'Injected' })
      .expect(400);
    expect(update).not.toHaveBeenCalled();
  });
});
