import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceSchedulesController } from '../service-schedules.controller';
import { ServiceSchedulesService } from '../service-schedules.service';

describe('Schedule HTTP authentication', () => {
  let app: import('@nestjs/common').INestApplication<
    import('node:http').Server
  >;
  const schedules = { list: jest.fn(), save: jest.fn(), remove: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceSchedulesController],
      providers: [{ provide: ServiceSchedulesService, useValue: schedules }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: import('@nestjs/common').ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<
              import('express').Request & { user?: Record<string, unknown> }
            >();
          if (req.headers['x-owner'] !== '7') throw new UnauthorizedException();
          req.user = { id: 7 };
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
    schedules.list.mockResolvedValue({ schedules: [], runs: [] });
    schedules.save.mockResolvedValue({ id: 'rule-1' });
    schedules.remove.mockResolvedValue({ ok: true });
  });
  it('requires authentication for every operation', async () => {
    await request(app.getHttpServer())
      .get('/services/service-1/schedules')
      .expect(401);
    await request(app.getHttpServer())
      .post('/services/service-1/schedules')
      .send({})
      .expect(401);
    await request(app.getHttpServer())
      .patch('/services/service-1/schedules/rule-1')
      .send({})
      .expect(401);
    await request(app.getHttpServer())
      .delete('/services/service-1/schedules/rule-1?version=1')
      .expect(401);
    expect(schedules.save).not.toHaveBeenCalled();
  });
  it('passes the authenticated owner instead of trusting body identifiers', async () => {
    await request(app.getHttpServer())
      .post('/services/service-1/schedules')
      .set('x-owner', '7')
      .send({ name: 'Rule' })
      .expect(201);
    expect(schedules.save).toHaveBeenCalledWith(7, 'service-1', {
      name: 'Rule',
    });
    await request(app.getHttpServer())
      .get('/services/service-1/schedules')
      .set('x-owner', '7')
      .expect('Cache-Control', 'no-store')
      .expect(200);
  });
});
