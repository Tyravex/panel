import type { Prisma } from '@prisma/client';
import type { ServiceSummary } from '@shared/types';
import { serviceConnectionAddress } from './service-connection-address';

export const serviceSummarySelect = {
  id: true,
  name: true,
  description: true,
  nodeId: true,
  node: {
    select: {
      connectionHost: true,
      domainEndpoint: { select: { hostname: true } },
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

export function toServiceSummary(row: SelectedService): ServiceSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    connectionAddress: serviceConnectionAddress(row),
    userId: row.userId,
    categoryId: row.categoryId,
    installStatus: row.installStatus,
    memoryMb: row.memoryMb,
    cpuPercent: row.cpuPercent,
    diskMb: row.diskMb,
    category: { key: row.category.key, name: row.category.name },
    egg: row.egg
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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
