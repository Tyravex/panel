import type { Request as ExpressRequest } from 'express';
import {
  ExecutionContext,
  type INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceInvitationsController } from '../service-invitations.controller';
import { ServiceMembersService } from '../service-members.service';
describe('Service invitation HTTP boundaries', () => {
  let app: INestApplication<import('node:http').Server>;
  const tx = {
    $queryRaw: jest.fn<
      Promise<unknown>,
      [TemplateStringsArray, ...unknown[]]
    >(),
    service: { findUnique: jest.fn() },
    serviceMember: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    $executeRaw: jest.fn<
      Promise<unknown>,
      [TemplateStringsArray, ...unknown[]]
    >(),
    adminAuditLog: { create: jest.fn() },
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ServiceInvitationsController],
      providers: [
        ServiceMembersService,
        {
          provide: PrismaService,
          useValue: {
            ...tx,
            $transaction: (fn: (value: typeof tx) => unknown) => fn(tx),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<
            ExpressRequest & {
              user: { id: number; permissions?: string[]; roles?: string[] };
            }
          >();
          if (req.headers['x-actor'] !== '2') throw new UnauthorizedException();
          req.user = { id: 2 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    tx.$queryRaw.mockResolvedValue([{ ready: true, id: 'service' }]);
    tx.service.findUnique.mockResolvedValue({ userId: 1 });
    tx.serviceMember.findUnique.mockResolvedValue({
      permissions: [
        'service:view',
        'service:members:manage',
        'service:console:view',
      ],
      user: { isActive: true },
    });
  });
  it('rejects unauthenticated invitations and unsupported grants', async () => {
    await request(app.getHttpServer())
      .post('/services/service/invitations')
      .send({ username: 'target', permissions: ['service:view'] })
      .expect(401);
    await request(app.getHttpServer())
      .post('/services/service/invitations')
      .set('x-actor', '2')
      .send({ username: 'target', permissions: ['service:view', 'root:all'] })
      .expect(400);
  });
  it('rejects escalation before looking up another account', async () => {
    await request(app.getHttpServer())
      .post('/services/service/invitations')
      .set('x-actor', '2')
      .send({
        username: 'target',
        permissions: ['service:view', 'service:files:secrets'],
      })
      .expect(403);
    expect(tx.user.findFirst).not.toHaveBeenCalled();
  });
  it('requires authentication to decline an invitation', async () => {
    await request(app.getHttpServer())
      .post('/services/invitations/invite/decline')
      .expect(401);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
  it('does not disclose or delete another recipient invitation', async () => {
    tx.$queryRaw
      .mockResolvedValueOnce([{ ready: true }])
      .mockResolvedValueOnce([]);
    await request(app.getHttpServer())
      .post('/services/invitations/other/decline')
      .set('x-actor', '2')
      .expect(404);
    expect(tx.$queryRaw.mock.calls[1].slice(1)).toEqual(['other', 2]);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
  it('declines only an unaccepted invitation and records the recipient decision', async () => {
    const invite = {
      id: 'invite',
      serviceId: 'service',
      userId: 2,
      acceptedAt: null,
      expiresAt: new Date(Date.now() + 60000),
    };
    tx.$queryRaw
      .mockResolvedValueOnce([{ ready: true }])
      .mockResolvedValueOnce([invite])
      .mockResolvedValueOnce([{ id: 'service' }])
      .mockResolvedValueOnce([invite]);
    await request(app.getHttpServer())
      .post('/services/invitations/invite/decline')
      .set('x-actor', '2')
      .expect(201, { declined: true });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual(['invite', 2]);
    expect(tx.adminAuditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: 2,
        action: 'SERVICE_INVITATION_DECLINED',
        targetType: 'SERVICE',
        targetId: 'service',
        metadata: { userId: 2 },
      },
    });
    expect(tx.serviceMember.findUnique).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    'does not delete an accepted or expired invitation (accepted: %s)',
    async (accepted) => {
      const invite = {
        id: 'invite',
        serviceId: 'service',
        userId: 2,
        acceptedAt: accepted ? new Date() : null,
        expiresAt: new Date(Date.now() + (accepted ? 60000 : -60000)),
      };
      tx.$queryRaw
        .mockResolvedValueOnce([{ ready: true }])
        .mockResolvedValueOnce([invite])
        .mockResolvedValueOnce([{ id: 'service' }])
        .mockResolvedValueOnce([invite]);
      await request(app.getHttpServer())
        .post('/services/invitations/invite/decline')
        .set('x-actor', '2')
        .expect(409);
      expect(tx.$executeRaw).not.toHaveBeenCalled();
      expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
    },
  );
});
