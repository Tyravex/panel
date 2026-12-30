import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EggNetwork, ServicePortBinding } from '@shared/types';
import { networkBindings } from './service-network.policy';
import {
  bindsConflict,
  selectNodeAddress,
  WILDCARD_BIND,
} from './addresses/address-policy';

/** Caller holds the service lock. All competing writers acquire the node lock next. */
export async function allocatePortGroup(
  tx: Prisma.TransactionClient,
  serviceId: string,
  nodeId: string,
  requirements: EggNetwork,
  requestedPort?: number,
  addressId?: string,
  preview = false,
): Promise<ServicePortBinding[]> {
  if (!requirements.ports.length || requirements.mode === 'none')
    throw new ConflictException('NETWORK_REQUIREMENTS_MISSING');
  await tx.$queryRaw`SELECT "id" FROM "Node" WHERE "id" = ${nodeId} FOR UPDATE`;
  const [primary, owned, pools, primaryTaken, reservedTaken] =
    await Promise.all([
      tx.servicePortAllocation.findUnique({ where: { serviceId } }),
      tx.nodePortReservation.findMany({ where: { serviceId } }),
      tx.nodePortPool.findMany({
        where: { nodeId },
        include: { exclusions: { select: { hostPort: true } } },
        orderBy: { startPort: 'asc' },
      }),
      tx.servicePortAllocation.findMany({
        where: { nodeId, serviceId: { not: serviceId } },
      }),
      tx.nodePortReservation.findMany({
        where: { nodeId, serviceId: { not: serviceId } },
      }),
    ]);
  const address = await selectNodeAddress(
    tx,
    nodeId,
    addressId,
    primary?.nodeId === nodeId ? primary.addressId : undefined,
  );
  const bindIp = address?.bindIp ?? WILDCARD_BIND;
  const occupied = new Set(
    [
      ...primaryTaken,
      ...reservedTaken,
      ...owned.filter(
        (row) => !requirements.ports.some((slot) => slot.name === row.label),
      ),
    ]
      .filter((row) => bindsConflict(bindIp, row.bindIp))
      .map((row) => `${row.protocol}:${row.hostPort}`),
  );
  const retained = networkBindings(requirements, primary, owned, nodeId);
  if (
    retained.length === requirements.ports.length &&
    (primary?.addressId ?? null) === (address?.id ?? null) &&
    (primary?.bindIp ?? WILDCARD_BIND) === bindIp &&
    retained.every(
      (binding) => !occupied.has(`${binding.protocol}:${binding.hostPort}`),
    ) &&
    (requestedPort === undefined || requestedPort === primary?.hostPort)
  )
    return retained;
  if (address && !address.isEnabled)
    throw new ConflictException('NETWORK_ADDRESS_UNAVAILABLE');
  const usablePools = pools.filter(
    (pool) =>
      pool.isEnabled &&
      (pool.bindIp ?? WILDCARD_BIND) === bindIp &&
      (!pool.addressId || pool.addressId === address?.id),
  );
  const excludedPorts = new Map(
    usablePools.map((pool) => [
      pool.id,
      new Set(pool.exclusions?.map((row) => row.hostPort)),
    ]),
  );
  const available = (base: number) =>
    (!requirements.primaryPortRange ||
      (base >= requirements.primaryPortRange.minimum &&
        base <= requirements.primaryPortRange.maximum)) &&
    requirements.ports.every((slot) => {
      const port = base + slot.hostOffset;
      return (
        port >= 1024 &&
        port <= 65535 &&
        !occupied.has(`${slot.protocol}:${port}`) &&
        usablePools.some(
          (pool) =>
            pool.isEnabled &&
            pool.protocol === slot.protocol &&
            port >= pool.startPort &&
            port <= pool.endPort &&
            !excludedPorts.get(pool.id)?.has(port),
        )
      );
    });
  if (
    !requirements.ports.every((slot) =>
      usablePools.some((pool) => pool.protocol === slot.protocol),
    )
  )
    throw new ConflictException('NETWORK_POOL_REQUIRED');
  let selected = requestedPort;
  if (
    selected !== undefined &&
    (!Number.isSafeInteger(selected) || !available(selected))
  )
    throw new ConflictException('NETWORK_PORT_GROUP_UNAVAILABLE');
  if (selected === undefined) {
    for (const pool of usablePools.filter(
      (pool) =>
        pool.isEnabled && pool.protocol === requirements.ports[0].protocol,
    )) {
      for (
        let port = Math.max(
          1024,
          pool.startPort,
          requirements.primaryPortRange?.minimum ?? 1024,
        );
        port <=
        Math.min(pool.endPort, requirements.primaryPortRange?.maximum ?? 65535);
        port++
      )
        if (available(port)) {
          selected = port;
          break;
        }
      if (selected !== undefined) break;
    }
  }
  if (selected === undefined)
    throw new ConflictException('NETWORK_PORT_GROUP_UNAVAILABLE');
  const bindings = requirements.ports.map((slot) => ({
    ...(bindIp !== WILDCARD_BIND ? { hostIp: bindIp } : {}),
    name: slot.name,
    protocol: slot.protocol,
    containerPort:
      requirements.portMapping === 'identity'
        ? selected + slot.hostOffset
        : slot.containerPort,
    hostPort: selected + slot.hostOffset,
  }));
  // The surrounding transaction rolls the entire group back on any conflict.
  if (preview) return bindings;
  await tx.nodePortReservation.deleteMany({
    where: {
      serviceId,
      label: { in: requirements.ports.slice(1).map((slot) => slot.name) },
    },
  });
  await tx.servicePortAllocation.upsert({
    where: { serviceId },
    create: {
      serviceId,
      nodeId,
      hostPort: selected,
      protocol: requirements.ports[0].protocol,
      addressId: address?.id ?? null,
      bindIp,
    },
    update: {
      nodeId,
      hostPort: selected,
      protocol: requirements.ports[0].protocol,
      addressId: address?.id ?? null,
      bindIp,
    },
  });
  for (const binding of bindings.slice(1))
    await tx.nodePortReservation.create({
      data: {
        serviceId,
        nodeId,
        hostPort: binding.hostPort,
        protocol: binding.protocol,
        label: binding.name,
        addressId: address?.id ?? null,
        bindIp,
      },
    });
  return bindings;
}
