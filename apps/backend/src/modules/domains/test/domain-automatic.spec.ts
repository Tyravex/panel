import { ServiceDomainsService } from '../service-domains.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { DomainAccessService } from '../domain-access.service';
import type { DomainAdminService } from '../domain-admin.service';
describe('automatic address assignment retention', () => {
  function setup(history: number) {
    const prisma = {
      domainZone: { findFirst: jest.fn().mockResolvedValue({ id: 'zone' }) },
      adminAuditLog: { count: jest.fn().mockResolvedValue(history) },
      serviceDomain: { count: jest.fn().mockResolvedValue(0) },
    };
    const access = {
      service: jest
        .fn()
        .mockResolvedValue({
          userId: 7,
          minecraftConfiguration: {},
          portAllocation: {},
          domainPolicy: null,
        }),
    };
    const admin = {
      settings: jest.fn().mockResolvedValue({ enabled: true, managedLimit: 1 }),
    };
    const service = new ServiceDomainsService(
      prisma as unknown as PrismaService,
      access as unknown as DomainAccessService,
      admin as unknown as DomainAdminService,
    );
    const add = jest.spyOn(service, 'add').mockResolvedValue({ id: 'domain' });
    return { service, add, admin };
  }
  it('does not recreate a managed address after deletion and cooldown', async () => {
    const { service, add } = setup(1);
    await service.automatic('service-1');
    expect(add).not.toHaveBeenCalled();
  });
  it('attributes automatic assignment to the system, not the owner', async () => {
    const { service, add } = setup(0);
    await service.automatic('service-1');
    expect(add).toHaveBeenCalledWith(
      null,
      'service-1',
      { kind: 'MANAGED', zoneId: 'zone', prefix: 'srv-service-1' },
      7,
    );
  });
  it('never creates an address while the module is disabled', async () => {
    const { service, add, admin } = setup(0);
    admin.settings.mockResolvedValue({ enabled: false, managedLimit: 1 });
    await service.automatic('service-1');
    expect(add).not.toHaveBeenCalled();
  });
});
