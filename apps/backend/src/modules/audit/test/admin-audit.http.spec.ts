import { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import { sign } from 'jsonwebtoken';
import request from 'supertest';

import { JwtStrategy } from '../../auth/strategies/jwt.strategy';
import { PermissionsGuard } from '../../../rbac/guards/permissions.guard';
import { PrismaService } from '../../../prisma/prisma.service';
import { AdminAuditController } from '../admin-audit.controller';
import { AdminAuditService } from '../admin-audit.service';
import { AuditRetentionService } from '../retention/audit-retention.service';
import { AuditRetentionController } from '../retention/audit-retention.controller';

describe('AdminAuditController HTTP permissions', () => {
  let app: INestApplication<Server>;
  const originalSecret = process.env.JWT_SECRET;
  const list = jest.fn();
  const findUnique = jest.fn();
  const sessionFindUnique = jest.fn();
  const exportCsv = jest.fn();
  const readRetention = jest.fn();
  const saveRetention = jest.fn();

  const tokenFor = (permissions: string[], isActive = true) => {
    findUnique.mockResolvedValue({
      id: 7,
      username: 'staff-user',
      email: 'staff@example.invalid',
      avatar: null,
      language: 'en',
      isActive,
      createdAt: new Date(),
      updatedAt: new Date(),
      roles: [
        {
          role: {
            name: 'Staff',
            permissions: permissions.map((name) => ({ name })),
          },
        },
      ],
    });
    sessionFindUnique.mockResolvedValue({
      id: 'audit-test-session',
      userId: 7,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    return sign(
      {
        sub: 7,
        email: 'staff@example.invalid',
        sid: 'audit-test-session',
        tokenType: 'access',
      },
      process.env.JWT_SECRET!,
      { expiresIn: '1h' },
    );
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'tyravex-admin-audit-http-test-secret';
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminAuditController, AuditRetentionController],
      providers: [
        { provide: AdminAuditService, useValue: { list, export: exportCsv } },
        {
          provide: AuditRetentionService,
          useValue: { read: readRetention, save: saveRetention },
        },
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique },
            session: { findUnique: sessionFindUnique },
          },
        },
        JwtStrategy,
        PermissionsGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  beforeEach(() => {
    jest.resetAllMocks();
    list.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      pages: 0,
    });
  });

  it('returns 401 without a JWT', async () => {
    await request(app.getHttpServer()).get('/admin/audit').expect(401);
    expect(list).not.toHaveBeenCalled();
  });

  it('returns 403 without audit:read', async () => {
    const token = tokenFor(['user:read']);
    await request(app.getHttpServer())
      .get('/admin/audit')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(list).not.toHaveBeenCalled();
  });

  it('returns 200 for audit:read and forwards query filters', async () => {
    const token = tokenFor(['audit:read']);
    const response = await request(app.getHttpServer())
      .get('/admin/audit?page=2&action=ROLE_UPDATED&actorId=7')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(response.body).toEqual({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      pages: 0,
    });
    expect(list).toHaveBeenCalledWith({
      page: '2',
      action: 'ROLE_UPDATED',
      actorId: '7',
    });
  });

  it('returns 401 for a disabled account', async () => {
    const token = tokenFor(['audit:read'], false);
    await request(app.getHttpServer())
      .get('/admin/audit')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(list).not.toHaveBeenCalled();
  });

  it('returns 401 for a revoked session', async () => {
    const token = tokenFor(['role:manage']);
    sessionFindUnique.mockResolvedValue({
      id: 'audit-test-session',
      userId: 7,
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await request(app.getHttpServer())
      .get('/admin/audit')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(list).not.toHaveBeenCalled();
  });

  it('protects export with audit:read and returns a CSV attachment', async () => {
    await request(app.getHttpServer()).get('/admin/audit/export').expect(401);
    const denied = tokenFor(['settings:manage']);
    await request(app.getHttpServer())
      .get('/admin/audit/export')
      .set('Authorization', `Bearer ${denied}`)
      .expect(403);
    expect(exportCsv).not.toHaveBeenCalled();
    exportCsv.mockResolvedValue('id,action\r\n1,USER_UPDATED');
    const allowed = tokenFor(['audit:read']);
    const response = await request(app.getHttpServer())
      .get('/admin/audit/export?action=USER_UPDATED')
      .set('Authorization', `Bearer ${allowed}`)
      .expect(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain('attachment');
    expect(exportCsv).toHaveBeenCalledWith({ action: 'USER_UPDATED' });
  });

  it('requires audit and settings permissions for retention and identifies the real actor', async () => {
    const reader = tokenFor(['audit:read']);
    await request(app.getHttpServer())
      .get('/admin/audit/retention')
      .set('Authorization', `Bearer ${reader}`)
      .expect(403);
    await request(app.getHttpServer())
      .patch('/admin/audit/retention')
      .set('Authorization', `Bearer ${reader}`)
      .send({ retentionDays: 30, expectedUpdatedAt: null })
      .expect(403);
    expect(saveRetention).not.toHaveBeenCalled();
    readRetention.mockResolvedValue({ retentionDays: null, updatedAt: null });
    const allowedReader = tokenFor(['audit:read', 'settings:read']);
    await request(app.getHttpServer())
      .get('/admin/audit/retention')
      .set('Authorization', `Bearer ${allowedReader}`)
      .expect(200);
    saveRetention.mockResolvedValue({
      retentionDays: 90,
      updatedAt: '2026-11-26T12:00:00.000Z',
    });
    const manager = tokenFor(['audit:read', 'settings:manage']);
    await request(app.getHttpServer())
      .patch('/admin/audit/retention')
      .set('Authorization', `Bearer ${manager}`)
      .send({ retentionDays: 90, expectedUpdatedAt: null })
      .expect(200);
    expect(saveRetention).toHaveBeenCalledWith(
      { retentionDays: 90, expectedUpdatedAt: null },
      7,
    );
  });
});
