import { BadRequestException } from '@nestjs/common';
import {
  SERVICE_ORGANIZATION_LIMITS,
  type ServiceOrganizationData,
} from '@shared/types';

export function normalizeOrganization(
  data: ServiceOrganizationData,
): ServiceOrganizationData {
  const groups = data.groups.map((group) => ({
    ...group,
    name: group.name.trim().normalize('NFC'),
  }));
  const ids = groups.map((group) => group.id),
    names = groups.map((group) => group.name.toLocaleLowerCase('en'));
  const assigned = groups.flatMap((group) => group.serviceIds);
  if (
    groups.some((group) => !group.name) ||
    new Set(ids).size !== ids.length ||
    new Set(names).size !== names.length ||
    new Set(assigned).size !== assigned.length ||
    assigned.length > SERVICE_ORGANIZATION_LIMITS.services
  ) {
    throw new BadRequestException('SERVICE_ORGANIZATION_INVALID');
  }
  return { groups, order: data.order, preferences: data.preferences };
}
/** Pruning is repeated on read: losing membership must immediately remove IDs from this response. */
export function visibleOrganization(
  data: ServiceOrganizationData,
  allowed: ReadonlySet<string>,
): ServiceOrganizationData {
  return {
    ...data,
    groups: data.groups.map((group) => ({
      ...group,
      serviceIds: group.serviceIds.filter((id) => allowed.has(id)),
    })),
    order: data.order.filter((id) => allowed.has(id)),
  };
}
