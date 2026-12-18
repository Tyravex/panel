import { Test } from '@nestjs/testing';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AdminThemesController, ThemesController } from '../themes.controller';
import { ThemesService } from '../themes.service';
describe('Theme HTTP authorization', () => {
  const previousCors = process.env.CORS_ORIGIN;
  let app: INestApplication<Server>;
  let actor: { id: number; permissions: string[] } | null;
  const service = {
    list: jest.fn(),
    save: jest.fn(),
    setDefault: jest.fn(),
    select: jest.fn(),
    available: jest.fn(),
    defaultTheme: jest.fn(),
  };
  beforeAll(async () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173';
    const module = await Test.createTestingModule({
      controllers: [ThemesController, AdminThemesController],
      providers: [{ provide: ThemesService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!actor) return false;
          context.switchToHttp().getRequest<{ user: typeof actor }>().user =
            actor;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    actor = { id: 42, permissions: [] };
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });
  it('denies ordinary users theme administration', async () => {
    await request(app.getHttpServer()).get('/admin/themes').expect(403);
    await request(app.getHttpServer())
      .post('/admin/themes')
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/themes/private/default')
      .expect(403);
    expect(service.save).not.toHaveBeenCalled();
  });
  it('keeps read permission separate from write permission', async () => {
    actor!.permissions = ['settings:read'];
    service.list.mockResolvedValue([]);
    await request(app.getHttpServer()).get('/admin/themes').expect(200);
    await request(app.getHttpServer())
      .patch('/admin/themes/theme')
      .send({})
      .expect(403);
  });
  it('allows an authenticated user to select only for their JWT identity', async () => {
    service.select.mockResolvedValue({});
    await request(app.getHttpServer())
      .patch('/themes/selection')
      .set('Origin', 'http://localhost:5173')
      .send({ themeId: null })
      .expect(200);
    expect(service.select).toHaveBeenCalledWith(42, { themeId: null });
  });
  it('denies anonymous selections', async () => {
    actor = null;
    await request(app.getHttpServer())
      .patch('/themes/selection')
      .send({ themeId: null })
      .expect(403);
    expect(service.select).not.toHaveBeenCalled();
  });
});
