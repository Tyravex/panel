import { Test } from '@nestjs/testing';
import type { INestApplication, ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PanelUpdatesController } from '../panel-updates.module';
import { PanelReleasesService } from '../panel-releases.service';
import { PanelUpdateHistoryService } from '../panel-update-history.service';
describe('Panel update HTTP permissions', () => {
  let app: INestApplication<import('node:http').Server>;
  const get = jest.fn().mockResolvedValue({ checking: false });
  const list = jest.fn().mockResolvedValue([]);
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PanelUpdatesController],
      providers: [
        { provide: PanelReleasesService, useValue: { get } },
        { provide: PanelUpdateHistoryService, useValue: { list } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context
            .switchToHttp()
            .getRequest<{ headers: Record<string, string>; user?: unknown }>();
          req.user = {
            permissions: (req.headers['x-permissions'] ?? '').split(','),
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    get.mockClear();
    list.mockClear();
  });
  it('requires settings read for status and history', async () => {
    await request(app.getHttpServer()).get('/admin/panel-updates').expect(403);
    await request(app.getHttpServer())
      .get('/admin/panel-updates/history')
      .expect(403);
    expect(get).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .get('/admin/panel-updates')
      .set('x-permissions', 'settings:read')
      .expect(200);
    await request(app.getHttpServer())
      .get('/admin/panel-updates/history?page=2')
      .set('x-permissions', 'settings:read')
      .expect(200);
    expect(list).toHaveBeenCalledWith(2);
  });
  it('requires management permission for manual network checks', async () => {
    await request(app.getHttpServer())
      .post('/admin/panel-updates/check')
      .set('x-permissions', 'settings:read')
      .expect(403);
    expect(get).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/admin/panel-updates/check')
      .set('x-permissions', 'settings:manage')
      .expect(201);
    expect(get).toHaveBeenCalledWith(true);
  });
});
