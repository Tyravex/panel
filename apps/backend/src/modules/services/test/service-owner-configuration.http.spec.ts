import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceOwnerConfigurationController } from '../configuration/service-owner-configuration.controller';
import { ServiceOwnerConfigurationService } from '../configuration/service-owner-configuration.service';

describe('Owner configuration HTTP boundaries', () => {
  let app: INestApplication<import('node:http').Server>;
  const service = { get: jest.fn(), update: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceOwnerConfigurationController],
      providers: [
        { provide: ServiceOwnerConfigurationService, useValue: service },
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
          req.user = { id: 7, permissions: [] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    service.get.mockResolvedValue({ id: 'service-1' });
    service.update.mockResolvedValue({ id: 'service-1' });
  });
  it('requires authentication and scopes ordinary user requests to the authenticated owner', async () => {
    await request(app.getHttpServer())
      .get('/services/service-1/configuration')
      .expect(401);
    await request(app.getHttpServer())
      .get('/services/service-1/configuration')
      .set('x-owner', '7')
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(service.get).toHaveBeenCalledWith(7, 'service-1');
  });
  it.each([
    { nodeId: 'other-node' },
    { userId: 99 },
    { memoryMb: 9999 },
    { dockerImage: 'unapproved' },
  ])('rejects restricted fields %j', async (extra) => {
    await request(app.getHttpServer())
      .patch('/services/service-1/configuration')
      .set('x-owner', '7')
      .send({ expectedUpdatedAt: '2026-11-15T10:00:00Z', ...extra })
      .expect(400);
    expect(service.update).not.toHaveBeenCalled();
  });
  it('requires a valid revision and accepts only editable configuration fields', async () => {
    await request(app.getHttpServer())
      .patch('/services/service-1/configuration')
      .set('x-owner', '7')
      .send({ profileId: 'casewise' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/services/service-1/configuration')
      .set('x-owner', '7')
      .send({
        expectedUpdatedAt: '2026-11-15T10:00:00Z',
        profileId: 'casewise',
      })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(
      7,
      'service-1',
      expect.objectContaining({ profileId: 'casewise' }),
    );
  });
});
