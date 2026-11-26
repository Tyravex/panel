import type { Server } from 'node:http';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { MfaService } from '@/modules/auth/security/mfa.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationController } from '../configuration.controller';
import { ConfigurationRepository } from '../configuration.repository';
import { PanelMailService } from '../../mail/panel-mail.service';

describe('Configuration HTTP authorization and confirmation', () => {
  let app: INestApplication<Server>;
  const repository = {
    read: jest.fn(),
    save: jest.fn(),
    history: jest.fn(),
    export: jest.fn(),
  };
  const sensitive = { verifyPassword: jest.fn() },
    mfa = { status: jest.fn() };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ConfigurationController],
      providers: [
        { provide: ConfigurationRepository, useValue: repository },
        { provide: PrismaService, useValue: {} },
        { provide: SensitiveActionsService, useValue: sensitive },
        { provide: MfaService, useValue: mfa },
        {
          provide: PanelMailService,
          useValue: {
            readiness: () => ({ ready: false, publicUrlReady: false }),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: {
          switchToHttp: () => {
            getRequest: () => {
              headers: Record<string, string>;
              user?: unknown;
            };
          };
        }) => {
          const req = context.switchToHttp().getRequest();
          if (!req.headers['x-permissions']) return false;
          req.user = {
            id: 7,
            username: 'operator',
            permissions: req.headers['x-permissions'].split(','),
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    repository.read.mockResolvedValue({
      section: 'security',
      value: DEFAULT_CONFIGURATION.security,
      version: 2,
    });
    repository.save.mockResolvedValue({ version: 3 });
    mfa.status.mockResolvedValue({ enabled: false, keyReady: true });
  });
  it('denies unprivileged reads and cross-section access', async () => {
    await request(app.getHttpServer())
      .get('/admin/configuration/security')
      .expect(403);
    await request(app.getHttpServer())
      .get('/admin/configuration/security')
      .set('x-permissions', 'mail:read')
      .expect(403);
    expect(repository.read).not.toHaveBeenCalled();
  });
  it('requires configured mail before enabling verification and preserves the policy until explicitly disabled', async () => {
    await request(app.getHttpServer())
      .patch('/admin/configuration/security')
      .set('x-permissions', 'security:manage')
      .send({
        value: {
          ...DEFAULT_CONFIGURATION.security,
          requireVerifiedEmailForInstall: true,
        },
        expectedVersion: 2,
        confirmationPassword: 'test',
      })
      .expect(400)
      .expect((response) =>
        expect((response.body as { message: string }).message).toBe(
          'MAIL_ENABLE_REQUIRED',
        ),
      );
    expect(repository.save).not.toHaveBeenCalled();
    repository.read.mockResolvedValue({
      section: 'security',
      value: {
        ...DEFAULT_CONFIGURATION.security,
        requireVerifiedEmailForInstall: true,
      },
      version: 2,
    });
    await request(app.getHttpServer())
      .patch('/admin/configuration/mail')
      .set('x-permissions', 'mail:manage')
      .send({
        value: DEFAULT_CONFIGURATION.mail,
        expectedVersion: 2,
        confirmationPassword: 'test',
      })
      .expect(400)
      .expect((response) =>
        expect((response.body as { message: string }).message).toBe(
          'EMAIL_POLICY_ENABLED',
        ),
      );
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('allows readers but prevents saving, exporting another section and invalid section names', async () => {
    await request(app.getHttpServer())
      .get('/admin/configuration/security')
      .set('x-permissions', 'security:read')
      .expect(200);
    await request(app.getHttpServer())
      .patch('/admin/configuration/security')
      .set('x-permissions', 'security:read')
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .post('/admin/configuration/mail/export')
      .set('x-permissions', 'security:read')
      .expect(403);
    await request(app.getHttpServer())
      .get('/admin/configuration/unknown')
      .set('x-permissions', 'security:read')
      .expect(400);
    expect(repository.save).not.toHaveBeenCalled();
    expect(sensitive.verifyPassword).not.toHaveBeenCalled();
  });
  it('rejects stale and invalid previews without applying changes', async () => {
    await request(app.getHttpServer())
      .post('/admin/configuration/security/preview')
      .set('x-permissions', 'security:manage')
      .send({ value: DEFAULT_CONFIGURATION.security, expectedVersion: 1 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/admin/configuration/security/preview')
      .set('x-permissions', 'security:manage')
      .send({
        value: { ...DEFAULT_CONFIGURATION.security, loginIpLimit: 0 },
        expectedVersion: 2,
      })
      .expect(400);
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('requires password confirmation and own MFA before enforcing administrator MFA', async () => {
    await request(app.getHttpServer())
      .patch('/admin/configuration/security')
      .set('x-permissions', 'security:manage')
      .send({
        value: {
          ...DEFAULT_CONFIGURATION.security,
          mfaEnabled: true,
          requireAdminMfa: true,
        },
        expectedVersion: 2,
        confirmationPassword: 'test-password',
      })
      .expect(400);
    expect(sensitive.verifyPassword).toHaveBeenCalledWith(7, 'test-password');
    expect(repository.save).not.toHaveBeenCalled();
    mfa.status.mockResolvedValue({ enabled: true, keyReady: true });
    await request(app.getHttpServer())
      .patch('/admin/configuration/security')
      .set('x-permissions', 'security:manage')
      .send({
        value: {
          ...DEFAULT_CONFIGURATION.security,
          mfaEnabled: true,
          requireAdminMfa: true,
        },
        expectedVersion: 2,
        confirmationPassword: 'test-password',
      })
      .expect(200);
    expect(repository.save).toHaveBeenCalledWith(
      'security',
      expect.any(Object),
      2,
      expect.objectContaining({ id: 7 }),
    );
  });
});
