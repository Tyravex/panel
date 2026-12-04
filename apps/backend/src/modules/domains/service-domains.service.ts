import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { AddServiceDomain, ServiceDomainsView } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { DomainAccessService } from './domain-access.service';
import { DomainAdminService } from './domain-admin.service';
import { resolveServiceAccess } from '../services/access/service-access.service';
import {
  alias,
  bool,
  hostname,
  object,
  prefix,
} from './policy/domain-validation';
import { desiredRecords } from './dns/domain-records';
import { domainNetwork, zoneAllowsEgg } from './policy/domain-network';
import {
  serviceDnsEndpoint,
  serviceAddressHost,
} from '@/modules/node-network/addresses/service-address';

@Injectable()
export class ServiceDomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: DomainAccessService,
    private readonly admin: DomainAdminService,
  ) {}
  async list(id: string, ownerId?: number): Promise<ServiceDomainsView> {
    const service = await this.access.service(id, ownerId);
    const settings = await this.admin.settings();
    const policy = service.domainPolicy ?? settings;
    const zones = await this.prisma.domainZone.findMany({
      where: {
        enabled: true,
        userSelectable: true,
        OR: [
          { allowedEggKeys: { isEmpty: true } },
          { allowedEggKeys: { has: service.egg?.key ?? '' } },
        ],
        ...(service.domainPolicy?.allowedZoneIds.length
          ? { id: { in: service.domainPolicy.allowedZoneIds } }
          : {}),
      },
      select: { id: true, hostname: true },
    });
    const domains = await this.prisma.serviceDomain.findMany({
      where: { serviceId: id },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    });
    const allocation =
      service.portAllocation?.nodeId === service.nodeId
        ? service.portAllocation
        : null;
    const port = allocation?.hostPort ?? null;
    const endpoint = serviceDnsEndpoint(service);
    const permissions =
      ownerId === undefined
        ? null
        : await resolveServiceAccess(
            this.prisma,
            ownerId,
            id,
            'service:domains:view',
          );
    const network =
      !permissions || permissions.permissions.includes('service:network:view');
    return {
      serviceId: id,
      serviceName: service.name,
      enabled: settings.enabled,
      allowCustom: settings.allowCustom && policy.allowCustom,
      limits: { managed: policy.managedLimit, custom: policy.customLimit },
      zones,
      endpoint:
        network && endpoint && port
          ? { hostname: serviceAddressHost(service) ?? '', port }
          : null,
      domains: domains.map((domain) => ({
        id: domain.id,
        hostname: domain.hostname,
        alias: domain.alias,
        kind: domain.kind as 'MANAGED' | 'CUSTOM',
        status:
          domain.status as ServiceDomainsView['domains'][number]['status'],
        isPrimary: domain.isPrimary,
        errorCode: domain.errorCode,
        verifiedAt: domain.verifiedAt?.toISOString() ?? null,
        checkedAt: domain.checkedAt?.toISOString() ?? null,
        connection:
          network && port && domainNetwork(service).dns.mode !== 'srv'
            ? `${domain.hostname}:${port}`
            : domain.hostname,
        records: [
          ...(domain.kind === 'CUSTOM'
            ? [
                {
                  type: 'TXT' as const,
                  name: `_tyravex.${domain.hostname}`,
                  content: `tyravex-verification=${domain.challenge}`,
                },
              ]
            : []),
          ...(network
            ? desiredRecords(
                domain.hostname,
                endpoint,
                port,
                domainNetwork(service),
              )
            : []),
        ],
      })),
    };
  }
  async add(
    actorId: number | null,
    serviceId: string,
    input: unknown,
    ownerId?: number,
    replacingId?: string,
  ) {
    const value = object(input, [
      'kind',
      'hostname',
      'zoneId',
      'prefix',
      'alias',
    ]);
    if (
      !['MANAGED', 'CUSTOM'].includes(value.kind as string) ||
      (value.kind === 'MANAGED' &&
        ('hostname' in value || typeof value.zoneId !== 'string')) ||
      (value.kind === 'CUSTOM' && ('zoneId' in value || 'prefix' in value))
    )
      throw new BadRequestException('DOMAIN_INVALID_INPUT');
    const display = alias(value.alias);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.domainSettings.upsert({
          where: { id: 1 },
          create: { id: 1 },
          update: {},
        });
        await tx.$queryRaw`SELECT "id" FROM "DomainSettings" WHERE "id" = 1 FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
        const service = await this.access.service(
          serviceId,
          ownerId,
          tx,
          'service:domains:manage',
        );
        const settings = await this.admin.settings(tx);
        const policy = service.domainPolicy ?? settings;
        const replacing = replacingId
          ? await tx.serviceDomain.findFirst({
              where: {
                id: replacingId,
                serviceId,
                kind: value.kind as string,
                status: { notIn: ['VERIFYING', 'REMOVING', 'RELEASED'] },
              },
            })
          : null;
        if (replacingId && !replacing)
          throw new ConflictException('DOMAIN_BUSY');
        if (!settings.enabled) throw new ForbiddenException('DOMAIN_DISABLED');
        if (
          domainNetwork(service).dns.mode === 'none' ||
          !serviceDnsEndpoint(service) ||
          service.portAllocation?.nodeId !== service.nodeId ||
          !service.portAllocation?.hostPort
        )
          throw new ConflictException('DOMAIN_ENDPOINT_REQUIRED');
        const count = await tx.serviceDomain.count({
          where: {
            serviceId,
            kind: value.kind as string,
            status: { not: 'RELEASED' },
            ...(replacingId ? { id: { not: replacingId } } : {}),
          },
        });
        if (
          count >=
          (value.kind === 'MANAGED' ? policy.managedLimit : policy.customLimit)
        )
          throw new ConflictException('DOMAIN_QUOTA_EXCEEDED');
        let name: string;
        let zoneId: string | null = null;
        if (value.kind === 'MANAGED') {
          const zone = await tx.domainZone.findFirst({
            where: {
              id: value.zoneId as string,
              enabled: true,
              userSelectable: true,
            },
          });
          if (
            !zone ||
            !zoneAllowsEgg(zone, service.egg?.key) ||
            (service.domainPolicy?.allowedZoneIds.length &&
              !service.domainPolicy.allowedZoneIds.includes(zone.id))
          )
            throw new ForbiddenException('DOMAIN_ZONE_UNAVAILABLE');
          name = hostname(
            `${prefix(value.prefix, settings.reservedPrefixes)}.${zone.hostname}`,
          );
          zoneId = zone.id;
        } else {
          if (!settings.allowCustom || !policy.allowCustom)
            throw new ForbiddenException('DOMAIN_CUSTOM_DISABLED');
          name = hostname(value.hostname);
          const zones = await tx.domainZone.findMany({
            select: { hostname: true },
          });
          if (
            zones.some(
              (zone) =>
                name === zone.hostname || name.endsWith(`.${zone.hostname}`),
            )
          )
            throw new BadRequestException('DOMAIN_USE_MANAGED_ZONE');
        }
        if (await tx.nodeDomainEndpoint.count({ where: { hostname: name } }))
          throw new ConflictException('DOMAIN_HOSTNAME_TAKEN');
        if (replacing) {
          const changed = await tx.serviceDomain.updateMany({
            where: {
              id: replacing.id,
              serviceId,
              status: { notIn: ['VERIFYING', 'REMOVING', 'RELEASED'] },
              OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
            },
            data: {
              status: 'REMOVING',
              isPrimary: false,
              checkedAt: null,
              leaseUntil: null,
            },
          });
          if (!changed.count) throw new ConflictException('DOMAIN_BUSY');
          await tx.adminAuditLog.create({
            data: {
              actorId,
              action: 'SERVICE_DOMAIN_REMOVAL_REQUESTED',
              targetType: 'SERVICE',
              targetId: serviceId,
              metadata: { domainId: replacing.id },
            },
          });
        }
        const isPrimary = !(await tx.serviceDomain.count({
          where: {
            serviceId,
            isPrimary: true,
            status: { notIn: ['RELEASED', 'REMOVING'] },
          },
        }));
        const domain = await tx.serviceDomain.create({
          data: {
            serviceId,
            zoneId,
            hostname: name,
            alias: display,
            kind: value.kind as string,
            challenge: randomBytes(24).toString('hex'),
            isPrimary,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'SERVICE_DOMAIN_ADDED',
            targetType: 'SERVICE',
            targetId: serviceId,
            metadata: { hostname: name, kind: domain.kind },
          },
        });
        return { id: domain.id };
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
  async edit(
    actorId: number,
    serviceId: string,
    domainId: string,
    input: unknown,
    ownerId?: number,
  ) {
    const value = object(input, ['alias', 'isPrimary']);
    if (!Object.keys(value).length)
      throw new BadRequestException('DOMAIN_INVALID_INPUT');
    const display = 'alias' in value ? alias(value.alias) : undefined;
    if ('isPrimary' in value && bool(value.isPrimary) !== true)
      throw new BadRequestException('DOMAIN_INVALID_INPUT');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      await this.access.service(
        serviceId,
        ownerId,
        tx,
        'service:domains:manage',
      );
      const domain = await tx.serviceDomain.findFirst({
        where: {
          id: domainId,
          serviceId,
          status: { notIn: ['REMOVING', 'RELEASED'] },
        },
      });
      if (!domain) throw new NotFoundException('DOMAIN_NOT_FOUND');
      if (value.isPrimary)
        await tx.serviceDomain.updateMany({
          where: { serviceId, isPrimary: true },
          data: { isPrimary: false },
        });
      await tx.serviceDomain.update({
        where: { id: domainId },
        data: {
          alias: display,
          ...(value.isPrimary ? { isPrimary: true } : {}),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_DOMAIN_UPDATED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { domainId },
        },
      });
      return { updated: true };
    });
  }
  async remove(
    actorId: number,
    serviceId: string,
    domainId: string,
    ownerId?: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id" = ${serviceId} FOR UPDATE`;
      await this.access.service(
        serviceId,
        ownerId,
        tx,
        'service:domains:manage',
      );
      const result = await tx.serviceDomain.updateMany({
        where: {
          id: domainId,
          serviceId,
          status: { notIn: ['VERIFYING', 'REMOVING', 'RELEASED'] },
          OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
        },
        data: {
          status: 'REMOVING',
          isPrimary: false,
          checkedAt: null,
          leaseUntil: null,
        },
      });
      if (!result.count) throw new ConflictException('DOMAIN_BUSY');
      await tx.adminAuditLog.create({
        data: {
          actorId,
          action: 'SERVICE_DOMAIN_REMOVAL_REQUESTED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { domainId },
        },
      });
      return { removing: true };
    });
  }
  async automatic(serviceId: string) {
    const settings = await this.admin.settings();
    if (!settings.enabled) return;
    const zone = await this.prisma.domainZone.findFirst({
      where: {
        automatic: true,
        enabled: true,
        userSelectable: true,
        provider: 'CLOUDFLARE',
      },
    });
    const service = await this.access.service(serviceId);
    if (
      !zone ||
      !service.userId ||
      !zoneAllowsEgg(zone, service.egg?.key) ||
      !service.portAllocation ||
      !(service.domainPolicy?.managedLimit ?? settings.managedLimit) ||
      (await this.prisma.adminAuditLog.count({
        where: {
          action: 'SERVICE_DOMAIN_ADDED',
          targetType: 'SERVICE',
          targetId: serviceId,
          metadata: { path: ['kind'], equals: 'MANAGED' },
        },
      })) ||
      (await this.prisma.serviceDomain.count({
        where: { serviceId, kind: 'MANAGED' },
      }))
    )
      return;
    const input: AddServiceDomain = {
      kind: 'MANAGED',
      zoneId: zone.id,
      prefix: `srv-${serviceId.slice(-12).toLowerCase()}`,
    };
    await this.add(null, serviceId, input, service.userId);
  }
}
