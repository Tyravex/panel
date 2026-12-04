import { ForbiddenException } from '@nestjs/common';
import type { ServicePortAllocation } from '@prisma/client';
import type { SaveMinecraftConfiguration } from '@shared/types';

/** Owners may configure software only against the existing administrative allocation. */
export function assertOwnerMinecraftNetwork(
  allocation: Pick<
    ServicePortAllocation,
    'nodeId' | 'protocol' | 'hostPort' | 'addressId'
  > | null,
  nodeId: string | null,
  input: SaveMinecraftConfiguration,
) {
  if (
    !allocation ||
    allocation.nodeId !== nodeId ||
    allocation.protocol !== 'tcp' ||
    allocation.hostPort !== input.hostPort ||
    (input.addressId !== undefined && input.addressId !== allocation.addressId)
  ) {
    throw new ForbiddenException('NETWORK_ADMIN_MANAGED');
  }
}
