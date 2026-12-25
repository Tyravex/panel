import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ApplicationCatalogController } from '../catalog/application-catalog.controller';
import { ApplicationCatalogService } from '../catalog/application-catalog.service';

describe('Application catalog HTTP access', () => {
  let app: INestApplication<import('node:http').Server>;
  const catalog = {
    get: jest.fn().mockResolvedValue({ commit: null, applications: [] }),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ApplicationCatalogController],
      providers: [{ provide: ApplicationCatalogService, useValue: catalog }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (req.headers['x-owner'] !== '7') throw new UnauthorizedException();
          req.user = { id: 7, permissions: [] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  it('requires authentication but allows ordinary users to discover public applications', async () => {
    await request(app.getHttpServer()).get('/eggs/applications').expect(401);
    await request(app.getHttpServer())
      .get('/eggs/applications')
      .set('x-owner', '7')
      .expect(200, { commit: null, applications: [] });
  });
});
