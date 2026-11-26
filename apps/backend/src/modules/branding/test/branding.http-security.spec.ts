import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DEFAULT_PANEL_BRANDING } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { BrandingModule } from '../branding.module';
import { BrandingService } from '../branding.service';
import { BrandingAssetStore } from '../assets/branding-asset.store';

describe('Panel branding HTTP permissions', () => {
  let app: INestApplication;
  let actor: { id: number; permissions: string[] } | null;
  const service = {
    publicSettings: jest.fn(),
    adminSettings: jest.fn(),
    update: jest.fn(),
  };
  const assets = { upload: jest.fn(), image: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [BrandingModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(BrandingService)
      .useValue(service)
      .overrideProvider(BrandingAssetStore)
      .useValue(assets)
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: any) {
          if (!actor) return false;
          context.switchToHttp().getRequest().user = actor;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    actor = { id: 42, permissions: [] };
    service.publicSettings.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    service.adminSettings.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    service.update.mockResolvedValue(DEFAULT_PANEL_BRANDING);
    assets.upload.mockResolvedValue({ hash: 'a'.repeat(64) });
    assets.image.mockResolvedValue(Buffer.from('image'));
  });
  afterAll(() => app.close());

  it('serves public branding and icons without a session', async () => {
    actor = null;
    await request(app.getHttpServer())
      .get('/branding')
      .expect(200, DEFAULT_PANEL_BRANDING);
    const icon = await request(app.getHttpServer())
      .get(`/branding/assets/icon/${'a'.repeat(64)}?size=32`)
      .expect(200);
    expect(icon.headers['content-type']).toContain('image/png');
    expect(icon.headers['x-content-type-options']).toBe('nosniff');
    expect(assets.image).toHaveBeenCalledWith('icon', 'a'.repeat(64), 32);
    await request(app.getHttpServer()).get('/admin/branding').expect(403);
  });

  it('separates settings read permission from updates and uploads', async () => {
    actor!.permissions = ['settings:read'];
    await request(app.getHttpServer()).get('/admin/branding').expect(200);
    await request(app.getHttpServer())
      .patch('/admin/branding')
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
      .set('Content-Type', 'image/png')
      .send(Buffer.from('image'))
      .expect(403);
    expect(service.update).not.toHaveBeenCalled();
    expect(assets.upload).not.toHaveBeenCalled();
  });

  it('passes binary uploads and the authenticated administrator to the service', async () => {
    actor!.permissions = ['settings:manage'];
    await request(app.getHttpServer())
      .post('/admin/branding/assets/logo')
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
      .send(body)
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(body, 42);
  });

  it('rejects oversized uploads and arbitrary icon dimensions', async () => {
    actor!.permissions = ['settings:manage'];
    await request(app.getHttpServer())
      .post('/admin/branding/assets/icon')
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(5 * 1024 * 1024 + 1))
      .expect(413);
    expect(assets.upload).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .get(`/branding/assets/icon/${'a'.repeat(64)}?size=100000`)
      .expect(400);
    expect(assets.image).not.toHaveBeenCalled();
  });
});
