import {
  ExecutionContext,
  type INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { PrismaService } from '@/prisma/prisma.service';
import { SystemTaskRepository } from '../system-task.repository';
import { SystemOperationHistoryService } from '../system-operation-history.service';
import { SystemOperationsController } from '../system-operations.controller';
import { SystemAlertsController } from '../../alerts/system-alerts.controller';
import { PanelMailController } from '../../mail/panel-mail.controller';
import { PanelMailService } from '../../mail/panel-mail.service';
import type { SystemOperationHistory } from '@shared/types';

describe('System operations HTTP access contract', () => {
  const previousCors = process.env.CORS_ORIGIN;
  let app: INestApplication<Server>;
  let actor: { id: number; username: string; permissions: string[] } | null;
  const db = {
    systemTask: { count: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const tasks = { enqueue: jest.fn() },
    sensitive = { verifyPassword: jest.fn() };
  const mailService = { readiness: jest.fn(), verifyConnection: jest.fn() };
  beforeAll(async () => {
    process.env.CORS_ORIGIN = 'https://panel.example.test';
    const module = await Test.createTestingModule({
      controllers: [
        SystemOperationsController,
        SystemAlertsController,
        PanelMailController,
      ],
      providers: [
        SystemOperationHistoryService,
        { provide: PrismaService, useValue: db },
        { provide: SystemTaskRepository, useValue: tasks },
        { provide: SensitiveActionsService, useValue: sensitive },
        { provide: PanelMailService, useValue: mailService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          if (!actor) throw new UnauthorizedException();
          context.switchToHttp().getRequest<{ user: typeof actor }>().user =
            actor;
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    actor = { id: 7, username: 'admin', permissions: ['system:read'] };
    db.systemTask.count.mockResolvedValue(0);
    db.systemTask.findMany.mockResolvedValue([]);
    db.$transaction.mockImplementation((queries: Promise<unknown>[]) =>
      Promise.all(queries),
    );
    tasks.enqueue.mockResolvedValue({ id: 'private-test', status: 'PENDING' });
    mailService.readiness.mockResolvedValue({ enabled: false, ready: false });
    mailService.verifyConnection.mockResolvedValue({ verified: true });
  });
  afterAll(async () => {
    await app.close();
    if (previousCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = previousCors;
  });
  it('requires authentication and exposes no operations with unrelated account permissions', async () => {
    actor = null;
    await request(app.getHttpServer())
      .get('/admin/system/operations')
      .expect(401);
    await request(app.getHttpServer())
      .post('/admin/system/alerts/test')
      .set('Origin', 'https://panel.example.test')
      .send({ confirmationPassword: 'fixture' })
      .expect(401);
    actor = { id: 7, username: 'admin', permissions: ['user:read'] };
    await request(app.getHttpServer())
      .get('/admin/system/operations')
      .expect(403);
    expect(db.systemTask.findMany).not.toHaveBeenCalled();
  });
  it('applies per-kind scopes with real permission guards and a no-store response', async () => {
    await request(app.getHttpServer())
      .get('/admin/system/operations?kind=MAIL_TEST')
      .expect(403);
    const response = await request(app.getHttpServer())
      .get('/admin/system/operations?page=2&status=FAILED')
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(response.body).toEqual({
      items: [],
      page: 2,
      pageSize: 25,
      total: 0,
      totalPages: 1,
      allowedKinds: ['SYSTEM_ALERT'],
    });
    expect(db.systemTask.count).toHaveBeenCalledWith({
      where: { kind: { in: ['SYSTEM_ALERT'] }, status: 'FAILED' },
    });
    actor!.permissions = ['mail:read'];
    const mail = await request(app.getHttpServer())
      .get('/admin/system/operations?kind=MAIL_TEST')
      .expect(200);
    expect((mail.body as SystemOperationHistory).allowedKinds).toEqual([
      'ACCOUNT_RECOVERY',
      'EMAIL_VERIFY',
      'MAIL_TEST',
      'NOTIFICATION_EMAIL',
    ]);
  });
  it.each([
    'page=0',
    'page=10001',
    'page=1.5',
    'page=invalid',
    'kind=PRIVATE_KIND',
    'status=RESET_DONE',
    'permissions=backup:read',
  ])('rejects invalid or injected filter %s before querying', async (query) => {
    await request(app.getHttpServer())
      .get('/admin/system/operations?' + query)
      .expect(400);
    expect(db.systemTask.count).not.toHaveBeenCalled();
  });
  it('does not allow read-only administrators to test alerts', async () => {
    await request(app.getHttpServer())
      .post('/admin/system/alerts/test')
      .set('Origin', 'https://panel.example.test')
      .send({ confirmationPassword: 'fixture' })
      .expect(403);
    expect(sensitive.verifyPassword).not.toHaveBeenCalled();
    expect(tasks.enqueue).not.toHaveBeenCalled();
  });
  it.each([
    {},
    { confirmationPassword: '' },
    { confirmationPassword: 'x'.repeat(129) },
    { confirmationPassword: 'fixture', recipientId: 99 },
    { confirmationPassword: 'fixture', allAdministrators: true },
  ])('rejects malformed tests and recipient injection: %j', async (body) => {
    actor!.permissions = ['system:manage', 'system:read'];
    await request(app.getHttpServer())
      .post('/admin/system/alerts/test')
      .set('Origin', 'https://panel.example.test')
      .send(body)
      .expect(400);
    expect(tasks.enqueue).not.toHaveBeenCalled();
  });
  it('queues a password-confirmed test bound to the authenticated actor only', async () => {
    actor!.permissions = ['system:manage', 'system:read'];
    await request(app.getHttpServer())
      .post('/admin/system/alerts/test')
      .set('Origin', 'https://panel.example.test')
      .send({ confirmationPassword: 'fixture-password' })
      .expect(201)
      .expect({ id: 'private-test', status: 'PENDING' });
    expect(sensitive.verifyPassword).toHaveBeenCalledWith(
      7,
      'fixture-password',
    );
    expect(tasks.enqueue).toHaveBeenCalledWith(
      'SYSTEM_ALERT',
      { event: 'SYSTEM_ALERT_TEST', test: true },
      {
        actor,
        dedupeKey: `system-alert-test:7:${Math.floor(Date.now() / 60000)}`,
      },
    );
  });
  it('lets a mail manager verify saved SMTP while delivery remains disabled', async () => {
    actor!.permissions = ['mail:manage'];
    await request(app.getHttpServer())
      .post('/admin/system/mail/verify-connection')
      .send({ confirmationPassword: 'fixture-password' })
      .expect(200)
      .expect({ verified: true });
    expect(sensitive.verifyPassword).toHaveBeenCalledWith(
      7,
      'fixture-password',
    );
    expect(mailService.verifyConnection).toHaveBeenCalledTimes(1);
    expect(mailService.readiness).not.toHaveBeenCalled();
    expect(tasks.enqueue).not.toHaveBeenCalled();
  });
  it('protects connection checks with authentication, manage permission and password validation', async () => {
    actor = null;
    await request(app.getHttpServer())
      .post('/admin/system/mail/verify-connection')
      .send({ confirmationPassword: 'fixture' })
      .expect(401);
    actor = { id: 7, username: 'admin', permissions: ['mail:read'] };
    await request(app.getHttpServer())
      .post('/admin/system/mail/verify-connection')
      .send({ confirmationPassword: 'fixture' })
      .expect(403);
    actor.permissions = ['mail:manage'];
    await request(app.getHttpServer())
      .post('/admin/system/mail/verify-connection')
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .post('/admin/system/mail/verify-connection')
      .send({ confirmationPassword: 'fixture', host: 'attacker.invalid' })
      .expect(400);
    expect(mailService.verifyConnection).not.toHaveBeenCalled();
    expect(sensitive.verifyPassword).not.toHaveBeenCalled();
  });
  it('does not contact SMTP when password verification is rejected or rate limited', async () => {
    actor!.permissions = ['mail:manage'];
    sensitive.verifyPassword.mockRejectedValue(
      new Error('PASSWORD_CONFIRMATION_RATE_LIMITED'),
    );
    await expect(
      app
        .get(PanelMailController)
        .verifyConnection(
          { user: { id: 7 } },
          { confirmationPassword: 'fixture' },
        ),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_RATE_LIMITED');
    expect(mailService.verifyConnection).not.toHaveBeenCalled();
  });
});
