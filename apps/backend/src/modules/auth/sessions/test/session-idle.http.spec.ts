import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { JwtAuthGuard } from '../../guards/jwt-auth.guard';
import { SessionIdleController } from '../session-idle.controller';
import { SessionIdleService } from '../session-idle.service';
describe('Session timeout HTTP identity', () => {
  let app: INestApplication<import('node:http').Server>;
  let authenticated = true;
  const service = { read: jest.fn(), save: jest.fn(), activity: jest.fn() };
  const jwt = { verify: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SessionIdleController],
      providers: [
        { provide: SessionIdleService, useValue: service },
        { provide: JwtService, useValue: jwt },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: import('@nestjs/common').ExecutionContext) {
          if (!authenticated) return false;
          context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >().user = { id: 42 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    authenticated = true;
    jwt.verify.mockReturnValue({
      sub: 42,
      sid: 'own-session',
      tokenType: 'access',
    });
  });
  it('rejects anonymous access', async () => {
    authenticated = false;
    await request(app.getHttpServer()).get('/user/session-timeout').expect(403);
    expect(service.read).not.toHaveBeenCalled();
  });
  it('saves only for the authenticated account and verified session', async () => {
    service.save.mockResolvedValue({ minutes: 15 });
    await request(app.getHttpServer())
      .patch('/user/session-timeout')
      .set('Authorization', 'Bearer token')
      .send({ minutes: 15 })
      .expect(200);
    expect(service.save).toHaveBeenCalledWith(42, 'own-session', {
      minutes: 15,
    });
  });
  it('does not accept a token belonging to a different account', async () => {
    jwt.verify.mockReturnValue({
      sub: 7,
      sid: 'other-session',
      tokenType: 'access',
    });
    await request(app.getHttpServer())
      .post('/auth/activity')
      .set('Authorization', 'Bearer token')
      .expect(401);
    expect(service.activity).not.toHaveBeenCalled();
  });
});
