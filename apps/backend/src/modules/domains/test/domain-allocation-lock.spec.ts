import type { Prisma } from '@prisma/client';
import { assertDomainAllocationChange } from '../policy/domain-allocation-lock';
describe('published hostname allocation lock', () => {
  it('prevents reusing a port while managed DNS is still reserved or being removed', async () => {
    const tx = { serviceDomain: { count: jest.fn().mockResolvedValue(1) } };
    await expect(
      assertDomainAllocationChange(
        tx as unknown as Prisma.TransactionClient,
        'service',
      ),
    ).rejects.toThrow('DNS cleanup');
    expect(tx.serviceDomain.count).toHaveBeenCalledWith({
      where: {
        serviceId: 'service',
        kind: 'MANAGED',
        status: { not: 'RELEASED' },
      },
    });
  });
  it('allows an allocation change after managed DNS cleanup completes', async () => {
    const tx = { serviceDomain: { count: jest.fn().mockResolvedValue(0) } };
    await expect(
      assertDomainAllocationChange(
        tx as unknown as Prisma.TransactionClient,
        'service',
      ),
    ).resolves.toBeUndefined();
  });
});
