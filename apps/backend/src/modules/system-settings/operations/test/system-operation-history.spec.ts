import type { Prisma } from '@prisma/client';
import {
  SYSTEM_OPERATION_KINDS,
  SYSTEM_OPERATIONS_PAGE_SIZE,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { SystemOperationHistoryService } from '../system-operation-history.service';
import {
  systemOperationSummarySelect,
  toSystemOperationSummary,
} from '../system-operation-summary';

const row = {
  id: 'task',
  kind: 'PANEL_BACKUP',
  status: 'SUCCEEDED',
  result: {
    bytes: 42,
    sha256: 'a'.repeat(64),
    verified: true,
    file: '/private/archive',
    password: 'secret',
    email: 'private@example.invalid',
  },
  errorCode: null,
  createdAt: new Date('2026-01-01'),
  finishedAt: new Date('2026-01-02'),
  dedupeKey: 'panel-backup:test',
};
describe('System operation history access and projection', () => {
  const db = {
    systemTask: { count: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const history = new SystemOperationHistoryService(
    db as unknown as PrismaService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    db.systemTask.count.mockResolvedValue(61);
    db.systemTask.findMany.mockResolvedValue([row]);
    db.$transaction.mockImplementation((queries: Promise<unknown>[]) =>
      Promise.all(queries),
    );
  });
  it('refuses any read without a matching kind permission before querying', async () => {
    await expect(history.list([], {})).rejects.toMatchObject({ status: 403 });
    await expect(
      history.list(['system:read'], { kind: 'MAIL_TEST' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(db.systemTask.count).not.toHaveBeenCalled();
    expect(db.systemTask.findMany).not.toHaveBeenCalled();
  });
  it.each([
    [
      'mail:read',
      ['ACCOUNT_RECOVERY', 'EMAIL_VERIFY', 'MAIL_TEST', 'NOTIFICATION_EMAIL'],
    ],
    ['backup:read', ['PANEL_BACKUP', 'BACKUP_VERIFY']],
    ['system:read', ['SYSTEM_ALERT']],
  ])(
    'limits history and totals to the kinds readable with %s',
    async (permission, kinds) => {
      const result = await history.list([permission], {
        page: 2,
        status: 'SUCCEEDED',
      });
      const where: Prisma.SystemTaskWhereInput = {
        kind: { in: kinds },
        status: 'SUCCEEDED',
      };
      expect(db.systemTask.count).toHaveBeenCalledWith({ where });
      expect(db.systemTask.findMany).toHaveBeenCalledWith({
        where,
        select: { ...systemOperationSummarySelect, payload: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 25,
        take: 25,
      });
      expect(result).toMatchObject({
        allowedKinds: kinds,
        page: 2,
        pageSize: SYSTEM_OPERATIONS_PAGE_SIZE,
        total: 61,
        totalPages: 3,
      });
    },
  );
  it('accepts combined permissions and returns deterministic paginated metadata', async () => {
    const result = await history.list(
      ['system:read', 'mail:read', 'backup:read'],
      { kind: 'all', status: 'all' },
    );
    expect(result.allowedKinds).toEqual(SYSTEM_OPERATION_KINDS);
    expect(db.$transaction).toHaveBeenCalledWith(expect.any(Array), {
      isolationLevel: 'RepeatableRead',
    });
    expect(JSON.stringify(result)).not.toMatch(
      /private|password|dedupeKey|encryptedPayload|payload/,
    );
    expect(result.items[0].result).toEqual({
      bytes: 42,
      sha256: 'a'.repeat(64),
      verified: true,
    });
    expect(result.items[0].source).toBe('automatic');
  });
  it('recognizes legacy automatic backup sources without returning their payload', () => {
    const summary = toSystemOperationSummary({
      ...row,
      dedupeKey: null,
      payload: {
        source: 'automatic',
        path: '/private/archive',
        password: 'hidden',
      },
    });
    expect(summary.source).toBe('automatic');
    expect(JSON.stringify(summary)).not.toMatch(/payload|private|hidden/);
  });
  it('does not expose malformed result values, credentials or arbitrary provider errors', () => {
    expect(
      toSystemOperationSummary({
        ...row,
        result: { bytes: -1, sha256: '/private/key', delivered: 'secret' },
        errorCode: 'smtp://private:password@host',
      }),
    ).toMatchObject({ result: null, errorCode: 'SYSTEM_TASK_FAILED' });
    expect(
      toSystemOperationSummary({ ...row, errorCode: 'SMTP_DELIVERY_FAILED' })
        .errorCode,
    ).toBe('SMTP_DELIVERY_FAILED');
    expect(systemOperationSummarySelect).not.toHaveProperty('payload');
    expect(systemOperationSummarySelect).not.toHaveProperty('encryptedPayload');
  });
});
