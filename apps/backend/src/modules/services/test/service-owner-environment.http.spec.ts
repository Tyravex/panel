import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceOwnerEnvironmentController } from '../configuration/service-owner-environment.controller';
import { ServiceEnvironmentService } from '../configuration/service-environment.service';

describe('Owner environment HTTP authentication', () => {
  let app: INestApplication<import('node:http').Server>;
  const environment = { ownedMetadata: jest.fn(), updateOwned: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceOwnerEnvironmentController],
      providers: [
        { provide: ServiceEnvironmentService, useValue: environment },
      ],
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
          req.user = { id: 7, roles: ['User'], permissions: [] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    environment.ownedMetadata.mockResolvedValue({
      variables: [],
      editable: true,
    });
    environment.updateOwned.mockResolvedValue({ configured: ['TOKEN'] });
  });
  it('requires authentication for reading and writing', async () => {
    await request(app.getHttpServer())
      .get('/services/service-1/environment')
      .expect(401);
    await request(app.getHttpServer())
      .patch('/services/service-1/environment')
      .send({ TOKEN: 'replacement' })
      .expect(401);
    expect(environment.updateOwned).not.toHaveBeenCalled();
  });
  it('uses owner-scoped methods for an ordinary user without admin permissions', async () => {
    await request(app.getHttpServer())
      .get('/services/service-1/environment')
      .set('x-owner', '7')
      .expect('Cache-Control', 'no-store')
      .expect(200);
    await request(app.getHttpServer())
      .patch('/services/service-1/environment')
      .set('x-owner', '7')
      .send({ TOKEN: 'replacement' })
      .expect(200);
    expect(environment.ownedMetadata).toHaveBeenCalledWith(7, 'service-1');
    expect(environment.updateOwned).toHaveBeenCalledWith(7, 'service-1', {
      TOKEN: 'replacement',
    });
  });
});
