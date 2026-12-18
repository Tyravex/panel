import type { PrismaService } from '@/prisma/prisma.service';
import type { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import type { SystemTaskRepository } from '../../operations/system-task.repository';
import { systemOperationSummarySelect } from '../../operations/system-operation-summary';
import type { PanelMailService } from '../panel-mail.service';
import { PanelMailController } from '../panel-mail.controller';

describe('Mail readiness history output', () => {
  const prisma = { systemTask: { findMany: jest.fn() } };
  const mail = { readiness: jest.fn() };
  const controller = new PanelMailController(
    mail as unknown as PanelMailService,
    {} as SystemTaskRepository,
    {} as SensitiveActionsService,
    prisma as unknown as PrismaService,
  );
  const row = () => ({
    id: 'mail-fixture',
    kind: 'MAIL_TEST',
    status: 'SUCCEEDED',
    dedupeKey: 'mail-test:account-id',
    result: {
      delivered: true,
      providerResponse: 'smtp://user:fixture-secret@provider.invalid',
      recipient: 'private@example.invalid',
    },
    errorCode: 'SMTP failed with fixture-secret',
    createdAt: new Date('2026-12-17T10:00:00Z'),
    finishedAt: new Date('2026-12-17T10:01:00Z'),
  });
  beforeEach(() => {
    jest.resetAllMocks();
    mail.readiness.mockResolvedValue({
      enabled: false,
      credentialsReady: true,
      publicUrlReady: true,
      ready: false,
    });
    prisma.systemTask.findMany.mockResolvedValue([row()]);
  });
  it('keeps SMTP readiness flags while exposing only allowlisted task results and error codes', async () => {
    const output = await controller.readiness();
    expect(output).toEqual({
      enabled: false,
      credentialsReady: true,
      publicUrlReady: true,
      ready: false,
      items: [
        {
          id: 'mail-fixture',
          kind: 'MAIL_TEST',
          status: 'SUCCEEDED',
          result: { delivered: true },
          errorCode: 'SYSTEM_TASK_FAILED',
          createdAt: '2026-12-17T10:00:00.000Z',
          finishedAt: '2026-12-17T10:01:00.000Z',
        },
      ],
    });
    const serialized = JSON.stringify(output);
    for (const secret of [
      'fixture-secret',
      'provider.invalid',
      'private@example.invalid',
      'dedupeKey',
      'providerResponse',
      'recipient',
    ])
      expect(serialized).not.toContain(secret);
    expect(prisma.systemTask.findMany).toHaveBeenCalledWith({
      where: { kind: 'MAIL_TEST' },
      select: systemOperationSummarySelect,
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  });
  it('preserves recognized delivery errors and rejects malformed historical result fields', async () => {
    prisma.systemTask.findMany.mockResolvedValue([
      {
        ...row(),
        status: 'FAILED',
        errorCode: 'SMTP_DELIVERY_FAILED',
        result: { delivered: 'yes', bytes: 1.5, token: 'fixture-secret' },
        finishedAt: null,
      },
    ]);
    expect((await controller.readiness()).items[0]).toEqual({
      id: 'mail-fixture',
      kind: 'MAIL_TEST',
      status: 'FAILED',
      result: null,
      errorCode: 'SMTP_DELIVERY_FAILED',
      createdAt: '2026-12-17T10:00:00.000Z',
      finishedAt: null,
    });
  });
});
