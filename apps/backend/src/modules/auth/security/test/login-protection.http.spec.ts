import type { Server } from 'node:http';
import {
  Controller,
  Post,
  Module,
  type NestModule,
  type MiddlewareConsumer,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import { RegistrationRateLimitStore } from '../../registration-rate-limit.store';
import { LoginProtectionMiddleware } from '../login-protection.middleware';

@Controller('auth')
class LoginTestController {
  @Post('login') login() {
    return { success: true };
  }
}
const limits = { consumeBucket: jest.fn() };
@Module({
  controllers: [LoginTestController],
  providers: [
    { provide: RegistrationRateLimitStore, useValue: limits },
    {
      provide: ConfigurationRepository,
      useValue: {
        read: () => Promise.resolve({ value: DEFAULT_CONFIGURATION.security }),
      },
    },
  ],
})
class LoginTestModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoginProtectionMiddleware).forRoutes(LoginTestController);
  }
}
describe('Login protection HTTP middleware', () => {
  let app: INestApplication<Server>;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [LoginTestModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    limits.consumeBucket.mockReset().mockResolvedValue({ allowed: true });
  });
  it('normalizes identities and combines an IP and account bucket', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ usernameOrEmail: ' TEST@example.com ' })
      .expect(201);
    expect(limits.consumeBucket).toHaveBeenNthCalledWith(
      1,
      'login-ip',
      expect.any(String),
      30,
      900,
    );
    expect(limits.consumeBucket).toHaveBeenNthCalledWith(
      2,
      'login-account',
      'test@example.com',
      10,
      900,
    );
  });
  it('returns a real 429 response and retry delay before the handler', async () => {
    limits.consumeBucket.mockResolvedValue({ allowed: false, retryAfter: 42 });
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ usernameOrEmail: 'test' })
      .expect(429);
    expect(response.headers['retry-after']).toBe('42');
    expect((response.body as { message: string }).message).toBe(
      'LOGIN_RATE_LIMITED',
    );
    expect(limits.consumeBucket).toHaveBeenCalledTimes(1);
  });
});
