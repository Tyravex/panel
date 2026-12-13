import type { Server } from 'node:http';
import {
  ExecutionContext,
  type INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SetupOnboardingController } from '../setup-onboarding.controller';
import { SetupOnboardingService } from '../setup-onboarding.service';
import { SetupOnboardingOwnerGuard } from '../setup-onboarding-owner.guard';

interface OwnerRequest {
  user: { id: number; roles: string[]; permissions: string[] };
}

describe('Owner onboarding HTTP access', () => {
  let app: INestApplication;
  let authenticated: boolean;
  let currentOwner: boolean;
  const db = { user: { findFirst: jest.fn() } };
  const service = {
    status: jest.fn().mockResolvedValue({ completed: false }),
    getCatalog: jest
      .fn()
      .mockResolvedValue({ plugins: [], eggs: [], errors: [] }),
    item: jest.fn(),
    preferences: jest.fn(),
    complete: jest.fn(),
  };
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SetupOnboardingController],
      providers: [
        SetupOnboardingOwnerGuard,
        { provide: PrismaService, useValue: db },
        { provide: SetupOnboardingService, useValue: service },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          if (!authenticated) throw new UnauthorizedException();
          const req = context.switchToHttp().getRequest<OwnerRequest>();
          req.user = {
            id: 7,
            roles: ['Owner'],
            permissions: ['plugin:manage', 'egg:import'],
          };
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    authenticated = true;
    currentOwner = true;
    db.user.findFirst.mockImplementation(() =>
      Promise.resolve(currentOwner ? { id: 7 } : null),
    );
    jest.clearAllMocks();
  });
  it('requires authentication before revealing onboarding state', async () => {
    authenticated = false;
    await request(app.getHttpServer() as Server)
      .get('/admin/setup/onboarding')
      .expect(401);
    expect(service.status).not.toHaveBeenCalled();
  });
  it('rechecks the current database Owner membership even when the JWT claims Owner', async () => {
    currentOwner = false;
    await request(app.getHttpServer() as Server)
      .get('/admin/setup/onboarding/catalog')
      .expect(403);
    expect(service.getCatalog).not.toHaveBeenCalled();
    expect(db.user.findFirst).toHaveBeenCalledWith({
      where: {
        id: 7,
        isActive: true,
        roles: { some: { role: { name: 'Owner' } } },
      },
      select: { id: true },
    });
  });
  it('returns protected state without caching and passes the authenticated actor to mutations', async () => {
    await request(app.getHttpServer() as Server)
      .get('/admin/setup/onboarding')
      .expect('Cache-Control', 'no-store')
      .expect(200);
    await request(app.getHttpServer() as Server)
      .post('/admin/setup/onboarding/complete')
      .send({})
      .expect(201);
    expect(service.complete).toHaveBeenCalledWith(7, {});
  });
});
