import { ServiceDomainsService } from '../service-domains.service';
import { DomainAccessService } from '../domain-access.service';
import {
  DomainAdminService,
  defaultDomainSettings,
} from '../domain-admin.service';
import type { PrismaService } from '@/prisma/prisma.service';

describe('service domain authorization and reservations', () => {
  function setup() {
    const tx = {
      $queryRaw: jest.fn(),
      domainSettings: { upsert: jest.fn() },
      serviceDomain: {
        count: jest
          .fn<Promise<number>, [{ where: Record<string, unknown> }]>()
          .mockResolvedValue(0),
        create: jest
          .fn<Promise<{ id: string }>, [{ data: Record<string, unknown> }]>()
          .mockResolvedValue({ id: 'domain-1' }),
        updateMany: jest
          .fn<
            Promise<{ count: number }>,
            [
              {
                where: { status: { notIn: string[] } };
                data: Record<string, unknown>;
              },
            ]
          >()
          .mockResolvedValue({ count: 1 }),
        findFirst: jest.fn().mockResolvedValue({ id: 'domain-1' }),
        update: jest.fn(),
      },
      domainZone: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'zone-1', hostname: 'games.example.com' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      nodeDomainEndpoint: { count: jest.fn().mockResolvedValue(0) },
      adminAuditLog: { create: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn(
        (callback: (transaction: typeof tx) => Promise<unknown>) =>
          callback(tx),
      ),
    };
    const access = {
      service: jest.fn().mockResolvedValue({
        id: 'service-1',
        userId: 7,
        domainPolicy: null,
        nodeId: 'node-1',
        node: { domainEndpoint: { hostname: 'node.example.com' } },
        portAllocation: { nodeId: 'node-1', hostPort: 25565 },
      }),
    };
    const admin = {
      settings: jest
        .fn()
        .mockResolvedValue({ ...defaultDomainSettings, enabled: true }),
    };
    return {
      service: new ServiceDomainsService(
        prisma as unknown as PrismaService,
        access as unknown as DomainAccessService,
        admin as unknown as DomainAdminService,
      ),
      tx,
      access,
      admin,
    };
  }
  it('rechecks ownership inside the locked transaction', async () => {
    const { service, access, tx } = setup();
    access.service.mockRejectedValue(new Error('DOMAIN_SERVICE_NOT_FOUND'));
    await expect(
      service.add(
        7,
        'foreign',
        { kind: 'CUSTOM', hostname: 'mc.example.net' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_SERVICE_NOT_FOUND');
    expect(tx.serviceDomain.create).not.toHaveBeenCalled();
    expect(access.service).toHaveBeenCalledWith(
      'foreign',
      7,
      tx,
      'service:domains:manage',
    );
  });
  it('enforces the per-service plan quota before reserving a name', async () => {
    const { service, tx } = setup();
    tx.serviceDomain.count.mockResolvedValue(2);
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'CUSTOM', hostname: 'mc.example.net' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_QUOTA_EXCEEDED');
    expect(tx.serviceDomain.create).not.toHaveBeenCalled();
  });
  it('blocks custom domains when disabled by a plan', async () => {
    const { service, tx, access } = setup();
    access.service.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      nodeId: 'node-1',
      node: { domainEndpoint: { hostname: 'node.example.com' } },
      portAllocation: { nodeId: 'node-1', hostPort: 25565 },
      domainPolicy: {
        allowCustom: false,
        managedLimit: 1,
        customLimit: 2,
        allowedZoneIds: [],
      },
    } as never);
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'CUSTOM', hostname: 'mc.example.net' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_CUSTOM_DISABLED');
    expect(tx.serviceDomain.create).not.toHaveBeenCalled();
  });
  it('rejects hostnames inside a managed namespace for custom registration', async () => {
    const { service, tx } = setup();
    tx.domainZone.findMany.mockResolvedValue([
      { hostname: 'games.example.com' },
    ] as never);
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'CUSTOM', hostname: 'mc.games.example.com' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_USE_MANAGED_ZONE');
  });
  it('rejects technical node hostname collisions', async () => {
    const { service, tx } = setup();
    tx.nodeDomainEndpoint.count.mockResolvedValue(1);
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'MANAGED', prefix: 'node', zoneId: 'zone-1' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_HOSTNAME_TAKEN');
  });
  it('reserves a normalized custom hostname and an unpredictable TXT challenge', async () => {
    const { service, tx } = setup();
    await service.add(
      7,
      'service-1',
      { kind: 'CUSTOM', hostname: 'MC.Example.NET', alias: 'Survival' },
      7,
    );
    const data = tx.serviceDomain.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      hostname: 'mc.example.net',
      alias: 'Survival',
      kind: 'CUSTOM',
      isPrimary: true,
    });
    expect(data.challenge).toMatch(/^[a-f0-9]{48}$/);
    expect(tx.adminAuditLog.create).toHaveBeenCalled();
  });
  it('does not release a domain held by a DNS worker', async () => {
    const { service, tx } = setup();
    tx.serviceDomain.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.remove(7, 'service-1', 'domain-1', 7)).rejects.toThrow(
      'DOMAIN_BUSY',
    );
    expect(
      tx.serviceDomain.updateMany.mock.calls[0][0].where.status.notIn,
    ).toContain('VERIFYING');
  });
  it('replaces an address within the same quota and schedules old DNS cleanup', async () => {
    const { service, tx } = setup();
    await service.add(
      7,
      'service-1',
      { kind: 'CUSTOM', hostname: 'new.example.net' },
      7,
      'domain-1',
    );
    expect(tx.serviceDomain.count.mock.calls[0][0].where).toMatchObject({
      id: { not: 'domain-1' },
      kind: 'CUSTOM',
    });
    expect(tx.serviceDomain.updateMany).toHaveBeenCalledWith(
      expect.objectContaining<unknown>({
        data: expect.objectContaining<unknown>({
          status: 'REMOVING',
        }) as unknown,
      }) as unknown,
    );
    expect(tx.serviceDomain.create).toHaveBeenCalledWith(
      expect.objectContaining<unknown>({
        data: expect.objectContaining<unknown>({
          hostname: 'new.example.net',
        }) as unknown,
      }) as unknown,
    );
  });
  it('does not replace an address claimed by a DNS worker', async () => {
    const { service, tx } = setup();
    tx.serviceDomain.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'CUSTOM', hostname: 'new.example.net' },
        7,
        'domain-1',
      ),
    ).rejects.toThrow('DOMAIN_BUSY');
    expect(tx.serviceDomain.create).not.toHaveBeenCalled();
  });
  it('requests cleanup instead of immediately freeing the name', async () => {
    const { service, tx } = setup();
    await service.remove(7, 'service-1', 'domain-1', 7);
    expect(tx.serviceDomain.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'REMOVING',
      isPrimary: false,
    });
  });

  it('rejects an Egg excluded from a hosting zone even through a direct API call', async () => {
    const { service, tx } = setup();
    tx.domainZone.findFirst.mockResolvedValue({
      id: 'zone-1',
      hostname: 'games.example.com',
      allowedEggKeys: ['minecraft'],
    });
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'MANAGED', zoneId: 'zone-1', prefix: 'bot' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_ZONE_UNAVAILABLE');
    expect(tx.serviceDomain.create).not.toHaveBeenCalled();
  });
  it('does not reserve unusable domains without a public endpoint and allocated service port', async () => {
    const { service, access, tx } = setup();
    access.service.mockResolvedValue({
      id: 'service-1',
      userId: 7,
      nodeId: 'node-1',
      node: null,
      portAllocation: null,
    });
    await expect(
      service.add(
        7,
        'service-1',
        { kind: 'CUSTOM', hostname: 'bot.example.net' },
        7,
      ),
    ).rejects.toThrow('DOMAIN_ENDPOINT_REQUIRED');
    expect(tx.serviceDomain.create).not.toHaveBeenCalled();
  });
});
