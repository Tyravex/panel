import { BadRequestException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import {
  ChangePasswordController,
  PasswordChangeRateLimitGuard,
} from '../change-password.controller';
import { ChangePasswordService } from '../change-password.service';
describe('Password change HTTP security', () => {
  let app: INestApplication<import('node:http').Server>;
  let authenticated: boolean;
  const service = { change: jest.fn() };
  const store = { consume: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ChangePasswordController],
      providers: [
        PasswordChangeRateLimitGuard,
        { provide: ChangePasswordService, useValue: service },
        { provide: RegistrationRateLimitStore, useValue: store },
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
  beforeEach(() => {
    jest.resetAllMocks();
    authenticated = true;
    store.consume.mockResolvedValue({ allowed: true, retryAfter: 10 });
    service.change.mockResolvedValue({ success: true });
  });
  afterAll(() => app.close());
  it('blocks anonymous requests before rate consumption or account mutation', async () => {
    authenticated = false;
    await request(app.getHttpServer())
      .patch('/user/security/password')
      .send({})
      .expect(403);
    expect(service.change).not.toHaveBeenCalled();
    expect(store.consume).not.toHaveBeenCalled();
  });
  it('uses the JWT identity and clears authentication cookies after success', async () => {
    const body = { currentPassword: 'current', newPassword: 'test-password' };
    const response = await request(app.getHttpServer())
      .patch('/user/security/password')
      .send(body)
      .expect(200);
    expect(service.change).toHaveBeenCalledWith(42, body);
    expect(store.consume).toHaveBeenCalledWith('account-password:42');
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^access_token=;/),
        expect.stringMatching(/^refresh_token=;/),
      ]),
    );
  });
  it('does not clear authentication cookies on validation failure', async () => {
    service.change.mockRejectedValue(
      new BadRequestException('CURRENT_PASSWORD_INCORRECT'),
    );
    const response = await request(app.getHttpServer())
      .patch('/user/security/password')
      .send({})
      .expect(400);
    expect(response.headers['set-cookie']).toBeUndefined();
  });
  it('returns a retry interval and blocks excessive attempts', async () => {
    store.consume.mockResolvedValue({ allowed: false, retryAfter: 100 });
    const response = await request(app.getHttpServer())
      .patch('/user/security/password')
      .send({})
      .expect(429);
    expect(response.headers['retry-after']).toBe('100');
    expect(service.change).not.toHaveBeenCalled();
  });
});
