import {
  ForbiddenException,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';
import { BrandingStorageController } from '../branding-storage.controller';
import { BrandingStorageService } from '../branding-storage.service';

describe('Branding storage HTTP capability and origin checks', () => {
  const previousCors = process.env.CORS_ORIGIN;
  let actor: { id: number; permissions: string[] } | null;
  let app: INestApplication<Server>;
  const storage = { overview: jest.fn(), cleanup: jest.fn() };
  beforeAll(async () => {
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    const module = await Test.createTestingModule({
      controllers: [BrandingStorageController],
      providers: [
        PermissionsGuard,
        CookieMutationOriginGuard,
        { provide: BrandingStorageService, useValue: storage },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          if (!actor) throw new ForbiddenException();
          context.switchToHttp().getRequest<{ user: typeof actor }>().user =
            actor;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>({
      logger: false,
    });
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    actor = { id: 7, permissions: ['settings:read', 'settings:manage'] };
    storage.overview.mockResolvedValue({ usedBytes: 120, assetCount: 2 });
    storage.cleanup.mockResolvedValue({ deletedBytes: 30, deletedCount: 1 });
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });
  it('requires a session/read capability for storage totals and never cleans up through GET', async () => {
    actor = null;
    await request(app.getHttpServer())
      .get('/admin/branding/storage')
      .expect(403);
    actor = { id: 8, permissions: [] };
    await request(app.getHttpServer())
      .get('/admin/branding/storage')
      .expect(403);
    actor.permissions = ['settings:read'];
    const response = await request(app.getHttpServer())
      .get('/admin/branding/storage')
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(storage.cleanup).not.toHaveBeenCalled();
  });
  it('rejects reader cleanup and cross-origin cookie mutations without calling filesystem cleanup', async () => {
    actor!.permissions = ['settings:read'];
    await request(app.getHttpServer())
      .post('/admin/branding/storage/cleanup')
      .set('Origin', 'https://panel.example.test')
      .send({})
      .expect(403);
    actor!.permissions = ['settings:manage'];
    await request(app.getHttpServer())
      .post('/admin/branding/storage/cleanup')
      .set('Origin', 'https://attacker.example.test')
      .set('Cookie', 'access_token=test')
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/branding/storage/cleanup')
      .set('Cookie', 'access_token=test')
      .set('Authorization', 'Bearer dummy')
      .send({})
      .expect(403);
    expect(storage.cleanup).not.toHaveBeenCalled();
  });
  it('requires an empty payload and sends only the authenticated actor to explicit cleanup', async () => {
    await request(app.getHttpServer())
      .post('/admin/branding/storage/cleanup')
      .set('Origin', 'https://panel.example.test')
      .send({ root: '/arbitrary/path' })
      .expect(400);
    expect(storage.cleanup).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/admin/branding/storage/cleanup')
      .set('Origin', 'https://panel.example.test')
      .send({})
      .expect(200);
    expect(storage.cleanup).toHaveBeenCalledWith(7);
  });
});
