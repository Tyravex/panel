import { installationEmailMissing } from '../installation-email-policy';
import type { Prisma } from '@prisma/client';

describe('First installation email policy', () => {
  const service = { id: 'service', userId: 42, installStatus: 'DRAFT' };
  it('checks the service owner rather than the requesting administrator', async () => {
    const db = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ emailVerifiedAt: null }),
      },
      job: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    expect(
      await installationEmailMissing(
        db as unknown as Prisma.TransactionClient,
        service,
      ),
    ).toBe(true);
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { id: 42 },
      select: { emailVerifiedAt: true },
    });
    db.user.findUnique.mockResolvedValue({
      emailVerifiedAt: new Date(),
    } as never);
    expect(
      await installationEmailMissing(
        db as unknown as Prisma.TransactionClient,
        service,
      ),
    ).toBe(false);
  });
  it('does not block services with a previous successful installation', async () => {
    const db = {
      user: { findUnique: jest.fn() },
      job: { findFirst: jest.fn().mockResolvedValue({ id: 'prior-install' }) },
    };
    expect(
      await installationEmailMissing(
        db as unknown as Prisma.TransactionClient,
        { ...service, installStatus: 'FAILED' },
      ),
    ).toBe(false);
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });
});
