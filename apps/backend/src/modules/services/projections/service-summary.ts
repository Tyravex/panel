import type { Prisma } from '@prisma/client';
import {
  serviceWebLinks,
  type ServiceAccessSummary,
  type ServiceSummary,
} from '@shared/types';
import { serviceConnectionAddress } from './service-connection-address';

export const serviceSummarySelect = {
  presentation: { select: { links: true } },
  id: true,
  name: true,
  description: true,
  nodeId: true,
  node: {
    select: {
      connectionHost: true,
      domainEndpoint: { select: { hostname: true } },
      location: { select: { country: true } },
    },
  },
  portAllocation: {
    select: {
      nodeId: true,
      hostPort: true,
      addressId: true,
      address: { select: { host: true, alias: true, ipv4: true, ipv6: true } },
    },
  },
  minecraftConfiguration: { select: { serviceId: true } },
  domains: {
    where: { isPrimary: true, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
    take: 1,
    select: { hostname: true },
  },
  userId: true,
  categoryId: true,
  installStatus: true,
  memoryMb: true,
  cpuPercent: true,
  diskMb: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { key: true, name: true } },
  egg: {
    select: {
      id: true,
      key: true,
      name: true,
      version: true,
      isEnabled: true,
      repository: { select: { id: true, name: true, status: true } },
    },
  },
} satisfies Prisma.ServiceSelect;

type SelectedService = Prisma.ServiceGetPayload<{
  select: typeof serviceSummarySelect;
}>;

export function toServiceSummary(
  row: SelectedService,
  access?: ServiceAccessSummary,
): ServiceSummary {
  // Administrative projections omit access; user projections always supply it.
  const can = (permission: string) =>
    !access || access.permissions.includes(permission as never);
  const settings = can('service:settings:view');
  const resources = can('service:resources:view');
  const network = can('service:network:view');
  return {
    webLinks:
      settings && network
        ? (serviceWebLinks(row.presentation?.links ?? []) ?? [])
        : [],
    id: row.id,
    name: row.name,
    description: settings ? (row.description ?? null) : null,
    connectionAddress: network ? serviceConnectionAddress(row) : null,
    nodeCountry: network ? (row.node?.location?.country ?? null) : null,
    userId: settings ? row.userId : null,
    categoryId: row.categoryId,
    installStatus: row.installStatus,
    isMinecraft:
      !!row.minecraftConfiguration ||
      /(?:^|[.:_-])minecraft(?:[.:_-]|$)/i.test(row.egg?.key ?? ''),
    memoryMb: resources ? row.memoryMb : null,
    cpuPercent: resources ? row.cpuPercent : null,
    diskMb: resources ? row.diskMb : null,
    category: { key: row.category.key, name: row.category.name },
    egg:
      can('service:software:view') && row.egg
        ? {
            id: row.egg.id,
            key: row.egg.key,
            name: row.egg.name,
            version: row.egg.version,
            isEnabled: row.egg.isEnabled,
            repository: {
              id: row.egg.repository.id,
              name: row.egg.repository.name,
              status: row.egg.repository.status,
            },
          }
        : null,
    createdAt: settings ? row.createdAt.toISOString() : null,
    updatedAt: settings ? row.updatedAt.toISOString() : null,
  };
}
