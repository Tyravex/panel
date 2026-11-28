import { DomainReconcilerService } from '../domain-reconciler.service';
import type { PrismaService } from '@/prisma/prisma.service';
import type { DomainResolver } from '../dns/domain-resolver';
import type { CloudflareDnsProvider } from '../dns/cloudflare-dns.provider';
import type { DomainAccessService } from '../domain-access.service';
import type { DomainAdminService } from '../domain-admin.service';

describe('domain DNS reconciliation', () => {
  function setup(kind = 'CUSTOM') {
    const domain = {
      id: 'domain-1',
      kind,
      hostname: 'mc.example.net',
      challenge: 'proof',
      status: 'PENDING',
      zone: { enabled: true, provider: 'CLOUDFLARE' },
      service: {
        nodeId: 'node-1',
        node: { domainEndpoint: { ipv4: '1.1.1.1', ipv6: null } },
        portAllocation: { nodeId: 'node-1', hostPort: 25580 },
        minecraftConfiguration: {},
      },
    };
    const prisma = {
      serviceDomain: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(domain),
      },
    };
    Object.assign(prisma, {
      $queryRaw: jest.fn(),
      $transaction: jest.fn((run: (tx: typeof prisma) => Promise<unknown>) =>
        run(prisma),
      ),
    });
    const resolver = {
      owns: jest.fn().mockResolvedValue(false),
      matches: jest.fn().mockResolvedValue(true),
    };
    const provider = {
      apply: jest.fn().mockResolvedValue(['record-1']),
      remove: jest.fn(),
    };
    const access = { service: jest.fn() };
    const admin = {
      settings: jest.fn().mockResolvedValue({ enabled: true, cooldownDays: 7 }),
    };
    return {
      service: new DomainReconcilerService(
        prisma as unknown as PrismaService,
        resolver as unknown as DomainResolver,
        provider as unknown as CloudflareDnsProvider,
        access as unknown as DomainAccessService,
        admin as unknown as DomainAdminService,
      ),
      prisma,
      resolver,
      provider,
      access,
      domain,
    };
  }
  it('does not check routing before proving custom hostname ownership', async () => {
    const { service, prisma, resolver, provider } = setup();
    await service.check('service-1', 'domain-1', 7);
    expect(resolver.matches).not.toHaveBeenCalled();
    expect(provider.apply).not.toHaveBeenCalled();
    expect(prisma.serviceDomain.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining<unknown>({
        data: expect.objectContaining<unknown>({
          status: 'PENDING',
          errorCode: 'DOMAIN_OWNERSHIP_PENDING',
          verifiedAt: null,
        }) as unknown,
      }) as unknown,
    );
  });
  it('requires TXT and correct routing before marking a custom domain active', async () => {
    const { service, prisma, resolver } = setup();
    resolver.owns.mockResolvedValue(true);
    await service.check('service-1', 'domain-1', 7);
    expect(prisma.serviceDomain.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining<unknown>({
        where: { id: 'domain-1', leaseUntil: expect.any(Date) as unknown },
        data: expect.objectContaining<unknown>({
          status: 'ACTIVE',
          leaseUntil: null,
        }) as unknown,
      }) as unknown,
    );
  });
  it('does not mark a domain active during DNS propagation', async () => {
    const { service, prisma, resolver } = setup();
    resolver.owns.mockResolvedValue(true);
    resolver.matches.mockResolvedValue(false);
    await service.check('service-1', 'domain-1', 7);
    expect(prisma.serviceDomain.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining<unknown>({
        data: expect.objectContaining<unknown>({
          status: 'PENDING',
          errorCode: 'DOMAIN_DNS_PENDING',
        }) as unknown,
      }) as unknown,
    );
  });
  it('sanitizes provider errors without returning credentials', async () => {
    const { service, prisma, provider } = setup('MANAGED');
    provider.apply.mockRejectedValue(new Error('Authorization: secret'));
    await service.check('service-1', 'domain-1');
    expect(prisma.serviceDomain.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining<unknown>({
        data: expect.objectContaining<unknown>({
          status: 'ERROR',
          errorCode: 'DOMAIN_CHECK_FAILED',
        }) as unknown,
      }) as unknown,
    );
  });
  it('does not reach DNS for an unauthorized owner', async () => {
    const { service, resolver, provider, access } = setup();
    access.service.mockRejectedValue(new Error('not found'));
    await expect(service.check('service-1', 'domain-1', 999)).rejects.toThrow();
    expect(resolver.owns).not.toHaveBeenCalled();
    expect(provider.apply).not.toHaveBeenCalled();
  });
  it('does not remove DNS if it cannot claim the persisted lease', async () => {
    const { service, prisma, provider } = setup('MANAGED');
    prisma.serviceDomain.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.check('service-1', 'domain-1')).rejects.toThrow(
      'DOMAIN_BUSY',
    );
    expect(provider.remove).not.toHaveBeenCalled();
  });
  it('does not free a managed name before DNS cleanup succeeds', async () => {
    const { service, domain, prisma, provider } = setup('MANAGED');
    domain.status = 'REMOVING';
    provider.remove.mockRejectedValue(new Error('DOMAIN_PROVIDER_UNAVAILABLE'));
    await service.check('service-1', 'domain-1');
    expect(prisma.serviceDomain.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining<unknown>({
        data: expect.objectContaining<unknown>({
          status: 'REMOVING',
          errorCode: 'DOMAIN_PROVIDER_UNAVAILABLE',
        }) as unknown,
      }) as unknown,
    );
  });
});
