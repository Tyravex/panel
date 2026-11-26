import * as bcrypt from 'bcryptjs';
import type { PrismaService } from '@/prisma/prisma.service';
import { ChangePasswordService } from '../change-password.service';
import { validatePasswordChange } from '../change-password.input';

describe('Account password changes', () => {
  const currentPassword = 'Current-Test-Password';
  const newPassword = 'New-Test-Password-2026';
  let oldHash: string;
  const tx = {
    user: {
      updateMany: jest.fn<
        Promise<{ count: number }>,
        [
          {
            where: { id: number; isActive: boolean; password: string };
            data: { password: string };
          },
        ]
      >(),
    },
    session: { updateMany: jest.fn() },
    authenticationChallenge: { updateMany: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const prisma = {
    user: { findUnique: jest.fn() },
    $transaction: jest.fn<
      Promise<void>,
      [(transaction: typeof tx) => Promise<void>]
    >(),
  };
  let service: ChangePasswordService;
  beforeAll(async () => {
    oldHash = await bcrypt.hash(currentPassword, 4);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.user.findUnique.mockResolvedValue({
      id: 42,
      isActive: true,
      password: oldHash,
    });
    tx.user.updateMany.mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation((callback) => callback(tx));
    service = new ChangePasswordService(prisma as unknown as PrismaService);
  });
  it('hashes the new password and atomically revokes all account sessions without audit secrets', async () => {
    await expect(
      service.change(42, { currentPassword, newPassword }),
    ).resolves.toEqual({ success: true });
    const update = tx.user.updateMany.mock.calls[0][0];
    expect(update.where).toEqual({ id: 42, isActive: true, password: oldHash });
    expect(await bcrypt.compare(newPassword, update.data.password)).toBe(true);
    expect(update.data.password).not.toBe(newPassword);
    expect(tx.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 42, revokedAt: null },
      data: { revokedAt: expect.any(Date) as Date },
    });
    const audit = JSON.stringify(tx.adminAuditLog.create.mock.calls);
    expect(tx.authenticationChallenge.updateMany).toHaveBeenCalledWith({
      where: { userId: 42, consumedAt: null },
      data: { consumedAt: expect.any(Date) as Date },
    });
    expect(audit).not.toContain(currentPassword);
    expect(audit).not.toContain(newPassword);
    expect(audit).not.toContain(oldHash);
    expect(audit).not.toContain(update.data.password);
  });
  it('rejects an incorrect current password without changing data', async () => {
    await expect(
      service.change(42, { currentPassword: 'incorrect', newPassword }),
    ).rejects.toThrow('CURRENT_PASSWORD_INCORRECT');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('rejects reuse of the existing password', async () => {
    await expect(
      service.change(42, { currentPassword, newPassword: currentPassword }),
    ).rejects.toThrow('PASSWORD_UNCHANGED');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('does not revoke sessions if a concurrent password change won', async () => {
    tx.user.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.change(42, { currentPassword, newPassword }),
    ).rejects.toThrow('PASSWORD_CHANGED_CONCURRENTLY');
    expect(tx.session.updateMany).not.toHaveBeenCalled();
    expect(tx.adminAuditLog.create).not.toHaveBeenCalled();
  });
  it.each([
    { currentPassword, newPassword: 'short' },
    { currentPassword, newPassword: 'a'.repeat(73) },
    { currentPassword, newPassword: 'ą'.repeat(37) },
    { currentPassword, newPassword, userId: 7 },
    { currentPassword: [], newPassword },
  ])(
    'rejects invalid fields and bcrypt truncation before reading an account',
    (input) => {
      expect(() => validatePasswordChange(input)).toThrow(
        'INVALID_PASSWORD_INPUT',
      );
    },
  );
  it('accepts a Unicode password inside the UTF-8 limit without trimming', () =>
    expect(
      validatePasswordChange({
        currentPassword,
        newPassword: '  Hasło-Testowe-2026  ',
      }).newPassword,
    ).toBe('  Hasło-Testowe-2026  '));
});
