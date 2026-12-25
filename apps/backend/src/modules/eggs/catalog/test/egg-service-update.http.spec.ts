import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { EggServiceUpdateController } from '../egg-service-update.controller';
import { EggServiceUpdateService } from '../egg-service-update.service';

describe('Service Egg update authorization', () => {
  let app: INestApplication<import('node:http').Server>;
  let permissions: string[];
  const apply = jest.fn().mockResolvedValue({ updated: 0, skipped: [] });
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [EggServiceUpdateController],
      providers: [{ provide: EggServiceUpdateService, useValue: { apply } }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: import('@nestjs/common').ExecutionContext) => {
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
    await app.init();
  });
  beforeEach(() => {
    permissions = [];
    apply.mockClear();
  });
  afterAll(async () => {
    await app.close();
  });
  it.each([
    { grants: [] },
    { grants: ['egg:manage'] },
    { grants: ['service:manage:any'] },
  ])('requires Egg and service management together', async ({ grants }) => {
    permissions = grants;
    await request(app.getHttpServer())
      .post('/admin/eggs/egg-1/apply-to-services')
      .expect(403);
    expect(apply).not.toHaveBeenCalled();
  });
  it('uses the authenticated actor for a permitted update', async () => {
    permissions = ['egg:manage', 'service:manage:any'];
    await request(app.getHttpServer())
      .post('/admin/eggs/egg-1/apply-to-services')
      .expect(201);
    expect(apply).toHaveBeenCalledWith(42, 'egg-1');
  });
});
