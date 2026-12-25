import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServiceAppearanceController } from '../service-appearance.controller';
import { ServiceAppearanceService } from '../service-appearance.service';
import { PrismaService } from '@/prisma/prisma.service';
describe('Appearance account authentication', () => {
  let app: import('@nestjs/common').INestApplication<
    import('node:http').Server
  >;
  const db = { user: { findUnique: jest.fn(), update: jest.fn() } };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceAppearanceController],
      providers: [
        ServiceAppearanceService,
        { provide: PrismaService, useValue: db },
      ],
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
    db.user.findUnique.mockResolvedValue({ serviceAppearance: null });
  });
  it('requires a session and reads only the authenticated account', async () => {
    await request(app.getHttpServer())
      .get('/user/service-appearance')
      .expect(401);
    await request(app.getHttpServer())
      .get('/user/service-appearance')
      .set('x-owner', '7')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { id: 7 },
      select: { serviceAppearance: true },
    });
  });
  it('rejects injected user IDs and unsupported fields', async () => {
    await request(app.getHttpServer())
      .patch('/user/service-appearance')
      .set('x-owner', '7')
      .send({ userId: 99, navigation: 'top' })
      .expect(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
