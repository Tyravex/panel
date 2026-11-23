import { ExecutionContext, INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { NotificationPreferencesController } from '../notification-preferences.controller';
import { NotificationPreferencesService } from '../notification-preferences.service';
describe('notification preferences HTTP', () => {
  let app: INestApplication;
  const service = { get: jest.fn().mockResolvedValue({ showSuccess: true }), save: jest.fn().mockResolvedValue({ showSuccess: false }) };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [NotificationPreferencesController], providers: [{ provide: NotificationPreferencesService, useValue: service }] }).overrideGuard(JwtAuthGuard).useValue({ canActivate(context: ExecutionContext) { const req = context.switchToHttp().getRequest(); if (req.headers['x-user'] !== '7') throw new UnauthorizedException(); req.user = { id: 7 }; return true; } }).compile();
    app = module.createNestApplication(); app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })); await app.init();
  });
  afterAll(() => app.close());
  it('requires authentication and uses the validated owner, never a supplied account ID', async () => {
    await request(app.getHttpServer()).get('/notifications/preferences').expect(401);
    await request(app.getHttpServer()).patch('/notifications/preferences').set('x-user', '7').send({ showSuccess: false }).expect(200);
    expect(service.save).toHaveBeenCalledWith(7, false);
  });
  it.each([{ showSuccess: 'false' }, { showSuccess: false, userId: 8 }, { showSuccess: false, key: 'registration.enabled' }])('rejects invalid or forged fields %j', async body => {
    await request(app.getHttpServer()).patch('/notifications/preferences').set('x-user', '7').send(body).expect(400);
  });
});
