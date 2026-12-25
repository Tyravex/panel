import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { raw } from 'express';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PluginUpdaterController } from '../plugin-updater.controller';
import { PluginUpdaterService } from '../plugin-updater.service';

describe('Plugin update HTTP authorization and input', () => {
  let app: INestApplication<import('node:http').Server>;
  let permissions: string[] | null;
  const service = { preview: jest.fn(), update: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PluginUpdaterController],
      providers: [{ provide: PluginUpdaterService, useValue: service }],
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
    app.use(
      '/admin/plugins',
      raw({ type: 'application/zip', limit: 20 * 1024 * 1024, inflate: false }),
    );
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    permissions = ['plugin:read', 'plugin:manage'];
    service.preview.mockResolvedValue({
      id: 'example',
      availableVersion: '1.1.0',
    });
    service.update.mockResolvedValue({ id: 'example', version: '1.1.0' });
  });
  afterAll(async () => {
    await app.close();
  });
  it('rejects anonymous updates', async () => {
    permissions = null;
    await request(app.getHttpServer())
      .post('/admin/plugins/example/update')
      .type('application/zip')
      .send(Buffer.from('zip'))
      .expect(401);
    expect(service.update).not.toHaveBeenCalled();
  });
  it.each([{ grants: ['plugin:read'] }, { grants: ['plugin:manage'] }])(
    'requires read and management together',
    async ({ grants }) => {
      permissions = grants;
      await request(app.getHttpServer())
        .post('/admin/plugins/example/update-preview')
        .type('application/zip')
        .send(Buffer.from('zip'))
        .expect(403);
      expect(service.preview).not.toHaveBeenCalled();
    },
  );
  it('rejects JSON sent to the ZIP endpoint', async () => {
    await request(app.getHttpServer())
      .post('/admin/plugins/example/update-preview')
      .send({ file: 'fake' })
      .expect(415);
    expect(service.preview).not.toHaveBeenCalled();
  });
  it('forwards only the authenticated actor, raw ZIP and preview headers', async () => {
    await request(app.getHttpServer())
      .post('/admin/plugins/example/update')
      .type('application/zip')
      .set('X-Plugin-Revision', 'revision')
      .set('X-Plugin-Package-SHA256', 'checksum')
      .send(Buffer.from('zip'))
      .expect(201);
    expect(service.update).toHaveBeenCalledWith(
      42,
      'example',
      Buffer.from('zip'),
      'revision',
      'checksum',
    );
  });
});
