import { Test } from '@nestjs/testing';
import { Injectable, type INestApplication } from '@nestjs/common';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import cookieParser from 'cookie-parser';
import { sign } from 'jsonwebtoken';
import { ExtractJwt, Strategy } from 'passport-jwt';
import request from 'supertest';
import { DEFAULT_PANEL_BRANDING } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { BrandingModule } from '../branding.module';
import { BrandingService } from '../branding.service';
import { BrandingAssetStore } from '../assets/branding-asset.store';

const secret = randomBytes(32).toString('hex');
const origin = 'https://panel.example.test';
@Injectable()
class BrandingFixtureStrategy extends PassportStrategy(Strategy) {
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
const token = (permissions: string[]) =>
  sign({ sub: 42, permissions }, secret, { expiresIn: 600 });
const administrator = token(['settings:read', 'settings:manage']);
const reader = token(['settings:read']);
const cookie = (jwt = administrator) => `access_token=${jwt}`;

describe('Panel branding HTTP permissions', () => {
  let app: INestApplication<Server>;
  const previousCors = process.env.CORS_ORIGIN;
  const service = {
    publicSettings: jest.fn(),
    adminSettings: jest.fn(),
    update: jest.fn(),
  };
  const assets = { upload: jest.fn(), image: jest.fn() };
  beforeAll(async () => {
    process.env.CORS_ORIGIN = origin + ',http://localhost:5173';
    const module = await Test.createTestingModule({
      imports: [
        BrandingModule,
        PassportModule.register({ defaultStrategy: 'jwt' }),
      ],
      providers: [BrandingFixtureStrategy],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(BrandingService)
      .useValue(service)
      .overrideProvider(BrandingAssetStore)
      .useValue(assets)
      .compile();
    app = module.createNestApplication<INestApplication<Server>>({
      logger: false,
    });
    app.use(cookieParser());
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    service.publicSettings.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    service.adminSettings.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    service.update.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    assets.upload.mockResolvedValue({ hash: 'a'.repeat(64) });
    assets.image.mockResolvedValue(Buffer.from('image'));
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });

  it('serves public branding and icons without a session', async () => {
    await request(app.getHttpServer())
      .get('/branding')
      .expect(200, DEFAULT_PANEL_BRANDING);
    const icon = await request(app.getHttpServer())
      .get(`/branding/assets/icon/${'a'.repeat(64)}?size=32`)
      .expect(200);
    expect(icon.headers['content-type']).toContain('image/png');
    expect(icon.headers['x-content-type-options']).toBe('nosniff');
    expect(assets.image).toHaveBeenCalledWith('icon', 'a'.repeat(64), 32);
    await request(app.getHttpServer()).get('/admin/branding').expect(401);
  });

  it('separates settings read permission from updates and uploads', async () => {
    await request(app.getHttpServer())
      .get('/admin/branding')
      .set('Cookie', cookie(reader))
      .expect(200);
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .set('Cookie', cookie(reader))
      .set('Origin', origin)
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
      .set('Cookie', cookie(reader))
      .set('Origin', origin)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(403);
    expect(service.update).not.toHaveBeenCalled();
    expect(assets.upload).not.toHaveBeenCalled();
  });

  it('rejects anonymous mutation requests even from the trusted frontend', async () => {
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .set('Origin', origin)
      .send({})
      .expect(401);
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
      .set('Origin', origin)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(401);
    expect(service.update).not.toHaveBeenCalled();
    expect(assets.upload).not.toHaveBeenCalled();
  });

  it('passes binary uploads and the authenticated administrator to the service', async () => {
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
      .set('Cookie', cookie())
      .set('Origin', origin)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(201);
    expect(assets.upload).toHaveBeenCalledWith('logo', Buffer.from('image'));
    const body = {
      panelName: 'Nebula',
      logoHash: null,
      iconHash: null,
      expectedUpdatedAt: null,
    };
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .set('Cookie', cookie())
      .set('Origin', origin)
      .send(body)
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(body, 42);
  });

  it('rejects oversized uploads and arbitrary icon dimensions', async () => {
    await request(app.getHttpServer())
      .post('/admin/branding/assets/icon')
      .set('Cookie', cookie())
      .set('Origin', origin)
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(5 * 1024 * 1024 + 1))
      .expect(413);
    expect(assets.upload).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .get(`/branding/assets/icon/${'a'.repeat(64)}?size=100000`)
      .expect(400);
    expect(assets.image).not.toHaveBeenCalled();
  });

  it.each(['https://customer.example.test', 'null', undefined])(
    'blocks both cookie mutations with untrusted or missing Origin %p',
    async (value) => {
      const save = request(app.getHttpServer())
        .patch('/admin/branding')
        .set('Cookie', cookie());
      const upload = request(app.getHttpServer())
        .post('/admin/branding/assets/logo')
        .set('Cookie', cookie())
        .set('Content-Type', 'image/png');
      if (value) {
        save.set('Origin', value);
        upload.set('Origin', value);
      }
      await save.send({}).expect(403);
      await upload.send(Buffer.from('image')).expect(403);
      expect(service.update).not.toHaveBeenCalled();
      expect(assets.upload).not.toHaveBeenCalled();
    },
  );

  it('accepts the configured development frontend and signature-verified Bearer clients', async () => {
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .set('Cookie', cookie())
      .set('Origin', 'http://localhost:5173')
      .send({})
      .expect(200);
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .set('Authorization', `Bearer ${administrator}`)
      .send({})
      .expect(200);
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
      .set('Authorization', `Bearer ${administrator}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(201);
    expect(service.update).toHaveBeenCalledTimes(2);
    expect(assets.upload).toHaveBeenCalledTimes(1);
  });

  it('does not let a dummy Bearer header bypass cookie Origin checks or replace a reader cookie', async () => {
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .set('Cookie', cookie())
      .set('Authorization', 'Bearer dummy')
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
      .set('Cookie', cookie(reader))
      .set('Authorization', `Bearer ${administrator}`)
      .set('Origin', origin)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(403);
    expect(service.update).not.toHaveBeenCalled();
    expect(assets.upload).not.toHaveBeenCalled();
  });
});
