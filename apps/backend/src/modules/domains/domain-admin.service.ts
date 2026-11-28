import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { lockAddressDomains } from '@/modules/node-network/addresses/address-domain-lock';
import type {
  DomainAdministrationView,
  DomainSettingsInput,
  ServiceDomainEntitlements,
} from '@shared/types';
import {
  bool,
  hostname,
  integer,
  object,
  prefix,
  publicIp,
} from './policy/domain-validation';
import { CloudflareDnsProvider } from './dns/cloudflare-dns.provider';

export const defaultDomainSettings: DomainSettingsInput = {
  enabled: false,
  allowCustom: true,
  managedLimit: 1,
  customLimit: 2,
  cooldownDays: 7,
  reservedPrefixes: ['www', 'mail', 'admin', 'api', 'panel', 'ns1', 'ns2'],
};
const endpointSelect = { hostname: true, ipv4: true, ipv6: true } as const;

@Injectable()
export class DomainAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudflare: CloudflareDnsProvider,
  ) {}
  async settings(tx: Prisma.TransactionClient = this.prisma) {
    return (
      (await tx.domainSettings.findUnique({
        where: { id: 1 },
        select: {
          enabled: true,
          allowCustom: true,
          managedLimit: true,
          customLimit: true,
          cooldownDays: true,
          reservedPrefixes: true,
        },
      })) ?? defaultDomainSettings
    );
  }
  async checkZone(id: string) {
    const zone = await this.prisma.domainZone.findUniqueOrThrow({
      where: { id },
    });
    if (zone.provider !== 'CLOUDFLARE')
      throw new BadRequestException('DOMAIN_INVALID_PROVIDER');
    try {
      return await this.cloudflare.checkZone(zone);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error && /^DOMAIN_[A-Z_]+$/.test(error.message)
          ? error.message
          : 'DOMAIN_PROVIDER_UNAVAILABLE',
      );
    }
  }
  async get(includeNodes = true): Promise<DomainAdministrationView> {
    const [settings, zones, nodes, eggs] = await Promise.all([
      this.settings(),
      this.prisma.domainZone.findMany({ orderBy: { hostname: 'asc' } }),
      includeNodes
        ? this.prisma.node.findMany({
            select: {
              id: true,
              name: true,
              domainEndpoint: { select: endpointSelect },
            },
            orderBy: { name: 'asc' },
          })
        : [],
      this.prisma.egg.findMany({
        distinct: ['key'],
        select: { key: true, name: true, manifest: true },
        orderBy: { key: 'asc' },
      }),
    ]);
    return {
      settings,
      zones: zones as DomainAdministrationView['zones'],
      providerConfigured: this.cloudflare.configured(),
      eggs: eggs.map((egg) => ({
        key: egg.key,
        name: egg.name,
        category:
          egg.manifest &&
          typeof egg.manifest === 'object' &&
          !Array.isArray(egg.manifest) &&
          typeof egg.manifest.category === 'string'
            ? egg.manifest.category
            : 'other',
      })),
      nodes: nodes.map((node) => ({
        id: node.id,
        name: node.name,
        endpoint: node.domainEndpoint,
      })),
    };
  }
  async saveSettings(actorId: number, input: unknown) {
    const value = object(input, [
      'enabled',
      'allowCustom',
      'managedLimit',
      'customLimit',
      'cooldownDays',
      'reservedPrefixes',
    ]);
    if (
      !Array.isArray(value.reservedPrefixes) ||
      value.reservedPrefixes.length > 100
    )
      throw new BadRequestException('DOMAIN_INVALID_PREFIX');
    const data = {
      enabled: bool(value.enabled),
      allowCustom: bool(value.allowCustom),
      managedLimit: integer(value.managedLimit, 20),
      customLimit: integer(value.customLimit, 20),
      cooldownDays: integer(value.cooldownDays, 365),
      reservedPrefixes: [
        ...new Set(value.reservedPrefixes.map((item) => prefix(item))),
      ],
    };
    if (!data.cooldownDays)
      throw new BadRequestException('DOMAIN_INVALID_LIMIT');
    return this.prisma.$transaction(async (tx) => {
      await tx.domainSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...data },
        update: data,
      });
      await this.audit(tx, actorId, 'DOMAIN_SETTINGS_UPDATED', '1');
      return data;
    });
  }
  async saveZone(actorId: number, input: unknown, id?: string) {
    const value = object(input, [
      'hostname',
      'provider',
      'providerZoneId',
      'enabled',
      'userSelectable',
      'automatic',
      'allowedEggKeys',
    ]);
    const name = hostname(value.hostname);
    if (
      value.allowedEggKeys !== undefined &&
      (!Array.isArray(value.allowedEggKeys) ||
        value.allowedEggKeys.length > 200 ||
        value.allowedEggKeys.some(
          (key: unknown) =>
            typeof key !== 'string' ||
            !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(key) ||
            key.length > 100,
        ))
    )
      throw new BadRequestException('DOMAIN_INVALID_EGG_RULE');
    if (
      !['MANUAL', 'CLOUDFLARE'].includes(value.provider as string) ||
      !(
        value.providerZoneId === null ||
        (typeof value.providerZoneId === 'string' &&
          /^[a-f0-9]{32}$/i.test(value.providerZoneId))
      )
    )
      throw new BadRequestException('DOMAIN_INVALID_PROVIDER');
    const data = {
      hostname: name,
      provider: value.provider as string,
      providerZoneId: value.providerZoneId,
      enabled: bool(value.enabled),
      userSelectable: bool(value.userSelectable),
      automatic: bool(value.automatic),
      ...(value.allowedEggKeys === undefined
        ? {}
        : { allowedEggKeys: [...new Set(value.allowedEggKeys as string[])] }),
    };
    if (
      (data.provider === 'CLOUDFLARE' && !data.providerZoneId) ||
      (data.automatic &&
        (!data.enabled ||
          !data.userSelectable ||
          data.provider !== 'CLOUDFLARE'))
    )
      throw new BadRequestException('DOMAIN_INVALID_PROVIDER');
    try {
      return await this.prisma.$transaction(async (tx) => {
        // The singleton serializes zone creation and protects namespace overlap checks.
        await tx.domainSettings.upsert({
          where: { id: 1 },
          create: { id: 1 },
          update: {},
        });
        await tx.$queryRaw`SELECT "id" FROM "DomainSettings" WHERE "id" = 1 FOR UPDATE`;
        if (id && (await tx.serviceDomain.count({ where: { zoneId: id } }))) {
          const old = await tx.domainZone.findUniqueOrThrow({ where: { id } });
          if (
            old.hostname !== name ||
            old.provider !== data.provider ||
            old.providerZoneId !== data.providerZoneId
          )
            throw new ConflictException('DOMAIN_ZONE_IN_USE');
        }
        const others = await tx.domainZone.findMany({
          where: id ? { id: { not: id } } : {},
        });
        if (
          others.some(
            (zone) =>
              zone.hostname === name ||
              zone.hostname.endsWith(`.${name}`) ||
              name.endsWith(`.${zone.hostname}`),
          )
        )
          throw new ConflictException('DOMAIN_ZONE_OVERLAP');
        if (
          await tx.serviceDomain.count({
            where: {
              kind: 'CUSTOM',
              OR: [{ hostname: name }, { hostname: { endsWith: `.${name}` } }],
            },
          })
        )
          throw new ConflictException('DOMAIN_ZONE_IN_USE');
        if (data.automatic)
          await tx.domainZone.updateMany({
            where: { automatic: true },
            data: { automatic: false },
          });
        const zone = id
          ? await tx.domainZone.update({ where: { id }, data })
          : await tx.domainZone.create({ data });
        await this.audit(tx, actorId, 'DOMAIN_ZONE_UPDATED', zone.id);
        return zone;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('DOMAIN_HOSTNAME_TAKEN');
      throw error;
    }
  }
  async saveEndpoint(actorId: number, nodeId: string, input: unknown) {
    const value = object(input, ['hostname', 'ipv4', 'ipv6']);
    const data = {
      hostname: hostname(value.hostname),
      ipv4: publicIp(value.ipv4, 4),
      ipv6: publicIp(value.ipv6, 6),
    };
    if (!data.ipv4 && !data.ipv6)
      throw new BadRequestException('DOMAIN_PUBLIC_IP_REQUIRED');
    return this.prisma.$transaction(async (tx) => {
      await tx.domainSettings.upsert({
        where: { id: 1 },
        create: { id: 1 },
        update: {},
      });
      await tx.$queryRaw`SELECT "id" FROM "DomainSettings" WHERE "id" = 1 FOR UPDATE`;
      await tx.node.findUniqueOrThrow({ where: { id: nodeId } });
      await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id" = ${nodeId} FOR UPDATE`;
      const targets = await tx.servicePortAllocation.findMany({
        where: {
          nodeId,
          OR: [{ addressId: null }, { address: { isDefault: true } }],
        },
        select: { serviceId: true },
      });
      await lockAddressDomains(
        tx,
        targets.map((row) => row.serviceId),
      );
      if (await tx.serviceDomain.count({ where: { hostname: data.hostname } }))
        throw new ConflictException('DOMAIN_HOSTNAME_TAKEN');
      const result = await tx.nodeDomainEndpoint.upsert({
        where: { nodeId },
        create: { nodeId, ...data },
        update: data,
      });
      await tx.nodeAddress.updateMany({
        where: { nodeId, isDefault: true },
        data: { ipv4: data.ipv4, ipv6: data.ipv6 },
      });
      await tx.serviceDomain.updateMany({
        where: {
          serviceId: { in: targets.map((row) => row.serviceId) },
          status: { in: ['ACTIVE', 'ERROR'] },
        },
        data: { status: 'PENDING', checkedAt: null },
      });
      await this.audit(tx, actorId, 'DOMAIN_NODE_ENDPOINT_UPDATED', nodeId);
      return result;
    });
  }
  async nodeEndpoint(nodeId: string) {
    const node = await this.prisma.node.findUniqueOrThrow({
      where: { id: nodeId },
      select: {
        id: true,
        name: true,
        domainEndpoint: { select: endpointSelect },
      },
    });
    return { id: node.id, name: node.name, endpoint: node.domainEndpoint };
  }
  async entitlements(
    actorId: number,
    serviceId: string,
    input: unknown,
  ): Promise<ServiceDomainEntitlements> {
    const value = object(input, [
      'managedLimit',
      'customLimit',
      'allowCustom',
      'allowedZoneIds',
    ]);
    if (
      !Array.isArray(value.allowedZoneIds) ||
      value.allowedZoneIds.length > 100 ||
      value.allowedZoneIds.some(
        (item) => typeof item !== 'string' || item.length > 100,
      )
    )
      throw new BadRequestException('DOMAIN_INVALID_INPUT');
    const data = {
      managedLimit: integer(value.managedLimit, 20),
      customLimit: integer(value.customLimit, 20),
      allowCustom: bool(value.allowCustom),
      allowedZoneIds: [...new Set(value.allowedZoneIds as string[])],
    };
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      if (
        data.allowedZoneIds.length !==
        (await tx.domainZone.count({
          where: { id: { in: data.allowedZoneIds } },
        }))
      )
        throw new BadRequestException('DOMAIN_ZONE_UNAVAILABLE');
      await tx.serviceDomainPolicy.upsert({
        where: { serviceId },
        create: { serviceId, ...data },
        update: data,
      });
      await this.audit(tx, actorId, 'DOMAIN_ENTITLEMENTS_UPDATED', serviceId);
      return data;
    });
  }
  async getEntitlements(serviceId: string) {
    const service = await this.prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
      select: { domainPolicy: true },
    });
    const settings = await this.settings();
    return {
      inherited: !service.domainPolicy,
      policy: service.domainPolicy ?? {
        managedLimit: settings.managedLimit,
        customLimit: settings.customLimit,
        allowCustom: settings.allowCustom,
        allowedZoneIds: [],
      },
      zones: await this.prisma.domainZone.findMany({
        select: { id: true, hostname: true },
        orderBy: { hostname: 'asc' },
      }),
    };
  }
  async resetEntitlements(actorId: number, serviceId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.service.findUniqueOrThrow({
        where: { id: serviceId },
        select: { id: true },
      });
      await tx.serviceDomainPolicy.deleteMany({ where: { serviceId } });
      await this.audit(tx, actorId, 'DOMAIN_ENTITLEMENTS_RESET', serviceId);
      return { inherited: true };
    });
  }
  private audit(
    tx: Prisma.TransactionClient,
    actorId: number,
    action: string,
    targetId: string,
  ) {
    return tx.adminAuditLog.create({
      data: { actorId, action, targetType: 'DOMAIN', targetId },
    });
  }
}
