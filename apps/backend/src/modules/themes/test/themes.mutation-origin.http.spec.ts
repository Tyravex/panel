import { Injectable, type INestApplication } from '@nestjs/common';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import type { Server } from 'node:http';
import { randomBytes } from 'node:crypto';
import cookieParser from 'cookie-parser';
import { sign } from 'jsonwebtoken';
import { ExtractJwt, Strategy } from 'passport-jwt';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { AdminThemesController, ThemesController } from '../themes.controller';
import { ThemesService } from '../themes.service';

const secret = randomBytes(32).toString('hex');
@Injectable()
class ThemeFixtureStrategy extends PassportStrategy(Strategy) {
  constructor() {
    // Verify real signatures with the production cookie-first extractor order, without connecting to a database.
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
describe('Theme mutations reject untrusted cookie request sources', () => {
  const previousCors = process.env.CORS_ORIGIN;
  const trusted = ['https://panel.example.test', 'http://localhost:5173'];
  const administrator = sign(
    { sub: 7, permissions: ['settings:read', 'settings:manage'] },
    secret,
    { expiresIn: 600 },
  );
  const reader = sign({ sub: 8, permissions: ['settings:read'] }, secret, {
    expiresIn: 600,
  });
  const service = {
    list: jest.fn(),
    save: jest.fn(),
    setDefault: jest.fn(),
    select: jest.fn(),
    available: jest.fn(),
    defaultTheme: jest.fn(),
  };
  let app: INestApplication<Server>;
  beforeAll(async () => {
    process.env.CORS_ORIGIN = trusted.join(',');
    const module = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
      controllers: [ThemesController, AdminThemesController],
      providers: [
        ThemeFixtureStrategy,
        JwtAuthGuard,
        CookieMutationOriginGuard,
        { provide: ThemesService, useValue: service },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.use(cookieParser());
    app.enableCors({ origin: trusted, credentials: true });
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    service.setDefault.mockResolvedValue({ id: 'public-theme' });
    service.defaultTheme.mockResolvedValue({ id: 'public-theme' });
    service.available.mockResolvedValue({ themes: [] });
    service.list.mockResolvedValue([]);
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });
  const cookie = (token = administrator) => `access_token=${token}`;
  it('keeps anonymous and read-only callers out even with a trusted Origin', async () => {
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Origin', trusted[0])
      .expect(401);
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Origin', trusted[0])
      .set('Cookie', cookie(reader))
      .expect(403);
    expect(service.setDefault).not.toHaveBeenCalled();
  });
  it.each(trusted)(
    'allows the exact configured frontend %s for the authenticated administrator',
    async (origin) => {
      await request(app.getHttpServer())
        .post('/admin/themes/public-theme/default')
        .set('Origin', origin)
        .set('Cookie', cookie())
        .expect(201);
      expect(service.setDefault).toHaveBeenCalledWith('public-theme', 7);
    },
  );
  it.each([
    'https://customer.example.test',
    'null',
    'https://panel.example.test.evil.test',
    'http://panel.example.test',
    'http://localhost:3000',
  ])(
    'rejects form POSTs from %s before invoking the mutation',
    async (origin) => {
      const response = await request(app.getHttpServer())
        .post('/admin/themes/public-theme/default')
        .type('form')
        .set('Origin', origin)
        .set('Cookie', cookie())
        .send({})
        .expect(403);
      expect((response.body as { message: string }).message).toBe(
        'MUTATION_ORIGIN_NOT_ALLOWED',
      );
      expect(service.setDefault).not.toHaveBeenCalled();
    },
  );
  it('rejects an Origin-less cookie without trustworthy browser metadata', async () => {
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Cookie', cookie())
      .expect(403);
    for (const site of ['same-site', 'cross-site', 'none'])
      await request(app.getHttpServer())
        .post('/admin/themes/public-theme/default')
        .set('Cookie', cookie())
        .set('Sec-Fetch-Site', site)
        .expect(403);
    expect(service.setDefault).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Cookie', cookie())
      .set('Sec-Fetch-Site', 'same-origin')
      .expect(201);
    expect(service.setDefault).toHaveBeenCalledTimes(1);
  });
  it('supports non-browser Bearer clients but a dummy Bearer header never overrides a session cookie', async () => {
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Authorization', `Bearer ${administrator}`)
      .expect(201);
    service.setDefault.mockClear();
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Cookie', cookie())
      .set('Authorization', 'Bearer dummy')
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/themes/public-theme/default')
      .set('Cookie', cookie(reader))
      .set('Authorization', `Bearer ${administrator}`)
      .set('Origin', trusted[0])
      .expect(403);
    expect(service.setDefault).not.toHaveBeenCalled();
  });
  it.each([
    ['post', '/admin/themes'],
    ['patch', '/admin/themes/private-theme'],
    ['patch', '/themes/selection'],
  ] as const)(
    'protects the %s %s mutation with the same policy',
    async (method, path) => {
      await request(app.getHttpServer())
        [method](path)
        .set('Cookie', cookie())
        .set('Origin', 'https://customer.example.test')
        .send({})
        .expect(403);
      expect(service.save).not.toHaveBeenCalled();
      expect(service.select).not.toHaveBeenCalled();
    },
  );
  it('does not restrict public and authenticated read-only endpoints', async () => {
    await request(app.getHttpServer())
      .get('/themes/default')
      .set('Origin', 'https://customer.example.test')
      .expect(200);
    await request(app.getHttpServer())
      .get('/themes/available')
      .set('Cookie', cookie(reader))
      .expect(200);
    await request(app.getHttpServer())
      .get('/admin/themes')
      .set('Cookie', cookie(reader))
      .expect(200);
  });
  it('fails closed when the trusted-origin configuration is missing or invalid', async () => {
    try {
      delete process.env.CORS_ORIGIN;
      await request(app.getHttpServer())
        .post('/admin/themes/public-theme/default')
        .set('Cookie', cookie())
        .set('Origin', trusted[0])
        .expect(403);
      process.env.CORS_ORIGIN = 'https://panel.example.test/';
      await request(app.getHttpServer())
        .post('/admin/themes/public-theme/default')
        .set('Cookie', cookie())
        .set('Origin', trusted[0])
        .expect(403);
      expect(service.setDefault).not.toHaveBeenCalled();
    } finally {
      process.env.CORS_ORIGIN = trusted.join(',');
    }
  });
});
