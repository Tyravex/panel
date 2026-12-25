import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PluginCatalogUpdateController } from '../plugin-catalog-update.controller';
import { PluginCatalogUpdateService } from '../plugin-catalog-update.service';

describe('Plugin repository update HTTP contract', () => {
  let app: INestApplication<import('node:http').Server>;
  let permissions: string[] | null;
  const updates = { check: jest.fn(), preview: jest.fn(), update: jest.fn() };
  const confirmation = {
    repositoryId: 'official',
    availableVersion: '1.1.0',
    sha256: 'a'.repeat(64),
    expectedUpdatedAt: '2026-11-21T10:00:00.000Z',
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PluginCatalogUpdateController],
      providers: [{ provide: PluginCatalogUpdateService, useValue: updates }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: import('@nestjs/common').ExecutionContext) => {
          if (!permissions) throw new UnauthorizedException();
          context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >().user = { id: 42, permissions };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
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
    jest.resetAllMocks();
    permissions = ['plugin:read', 'plugin:manage'];
    updates.check.mockResolvedValue({ updates: [], errors: [] });
    updates.preview.mockResolvedValue({ id: 'example' });
    updates.update.mockResolvedValue({ id: 'example' });
  });
  afterAll(() => app.close());
  it('requires authentication for checks and downloads', async () => {
    permissions = null;
    await request(app.getHttpServer())
      .get('/admin/plugins/updates/catalog')
      .expect(401);
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update-preview')
      .send({ repositoryId: 'official' })
      .expect(401);
    expect(updates.check).not.toHaveBeenCalled();
  });
  it('allows plugin readers to check without granting mutation', async () => {
    permissions = ['plugin:read'];
    await request(app.getHttpServer())
      .get('/admin/plugins/updates/catalog')
      .expect(200);
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update-preview')
      .send({ repositoryId: 'official' })
      .expect(403);
    expect(updates.preview).not.toHaveBeenCalled();
  });
  it('requires read and manage together to confirm', async () => {
    permissions = ['plugin:manage'];
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update')
      .send(confirmation)
      .expect(403);
  });
  it('does not accept client-supplied download URLs', async () => {
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update-preview')
      .send({
        repositoryId: 'official',
        downloadUrl: 'https://example.org/evil.zip',
      })
      .expect(400);
    expect(updates.preview).not.toHaveBeenCalled();
  });
  it('rejects missing preview binding and spoofed actors', async () => {
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update')
      .send({ repositoryId: 'official' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update')
      .send({ ...confirmation, actorId: 99 })
      .expect(400);
  });
  it('forwards only the authenticated actor and validated confirmation', async () => {
    await request(app.getHttpServer())
      .post('/admin/plugins/example/catalog-update')
      .send(confirmation)
      .expect(201);
    expect(updates.update).toHaveBeenCalledWith(
      42,
      'example',
      expect.objectContaining(confirmation),
    );
  });
});
