import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { NotificationPreferencesController } from '../notification-preferences.controller';
import { NotificationPreferencesService } from '../notification-preferences.service';
describe('notification preferences HTTP', () => {
  let app: INestApplication<Server>;
  const previousCors = process.env.CORS_ORIGIN;
  const service = {
    get: jest.fn().mockResolvedValue({ showSuccess: true }),
    save: jest.fn().mockResolvedValue({ showSuccess: false }),
  };
  beforeAll(async () => {
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    const module = await Test.createTestingModule({
      controllers: [NotificationPreferencesController],
      providers: [
        { provide: NotificationPreferencesService, useValue: service },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<{
            headers: Record<string, string>;
            user: { id: number };
          }>();
          if (req.headers['x-user'] !== '7') throw new UnauthorizedException();
          req.user = { id: 7 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });
  it('requires authentication and uses the validated owner, never a supplied account ID', async () => {
    await request(app.getHttpServer())
      .get('/notifications/preferences')
      .expect(401);
    await request(app.getHttpServer())
      .patch('/notifications/preferences')
      .set('x-user', '7')
      .set('Origin', 'https://panel.example.test')
      .send({ showSuccess: false })
      .expect(200);
    expect(service.save).toHaveBeenCalledWith(7, false);
  });
  it.each([
    { showSuccess: 'false' },
    { showSuccess: false, userId: 8 },
    { showSuccess: false, key: 'registration.enabled' },
  ])('rejects invalid or forged fields %j', async (body) => {
    await request(app.getHttpServer())
      .patch('/notifications/preferences')
      .set('x-user', '7')
      .set('Origin', 'https://panel.example.test')
      .send(body)
      .expect(400);
  });
});
