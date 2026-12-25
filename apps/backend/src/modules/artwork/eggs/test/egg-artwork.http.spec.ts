import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { EggArtworkController } from '../egg-artwork.controller';
import { EggArtworkImportService } from '../egg-artwork-import.service';
describe('Egg artwork RBAC', () => {
  let app: INestApplication<import('node:http').Server>;
  const service = {
    summary: jest.fn().mockResolvedValue({ choices: [] }),
    import: jest.fn().mockResolvedValue({ imported: 1 }),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [EggArtworkController],
      providers: [{ provide: EggArtworkImportService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (!req.headers['x-role']) throw new UnauthorizedException();
          req.user = {
            id: 7,
            permissions:
              req.headers['x-role'] === 'admin'
                ? ['egg:read', 'egg:manage']
                : req.headers['x-role'] === 'reader'
                  ? ['egg:read']
                  : [],
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  it('denies anonymous and ordinary users, and forbids imports to readers', async () => {
    await request(app.getHttpServer())
      .get('/admin/eggs/egg/artwork')
      .expect(401);
    await request(app.getHttpServer())
      .get('/admin/eggs/egg/artwork')
      .set('x-role', 'user')
      .expect(403);
    await request(app.getHttpServer())
      .get('/admin/eggs/egg/artwork')
      .set('x-role', 'reader')
      .expect(200);
    await request(app.getHttpServer())
      .post('/admin/eggs/egg/artwork')
      .set('x-role', 'reader')
      .expect(403);
  });
  it('uses the authenticated administrator identity', async () => {
    await request(app.getHttpServer())
      .post('/admin/eggs/egg/artwork')
      .set('x-role', 'admin')
      .send({ actorId: 99 })
      .expect(201);
    expect(service.import).toHaveBeenCalledWith('egg', 7);
  });
});
