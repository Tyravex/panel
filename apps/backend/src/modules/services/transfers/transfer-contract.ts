import { isIP } from 'node:net';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { ServiceTransfer, Prisma } from '@prisma/client';
import type { ServicePortBinding, ServiceTransferSummary } from '@shared/types';

export const TRANSFER_MAX_BYTES = 64 * 1024 ** 3;
export const TRANSFER_CHUNK_BYTES = 4 * 1024 ** 2;
export const transferJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export function transferError(code: string): never {
  throw new ConflictException(code);
}
export function transferObject(
  value: unknown,
): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function exactTransferInput(
  value: unknown,
  keys: string[],
): asserts value is Record<string, unknown> {
  if (
    !transferObject(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new BadRequestException('TRANSFER_INVALID_REQUEST');
}
export interface TransferPlan {
  sourcePorts: ServicePortBinding[];
  targetPorts: ServicePortBinding[];
  addressId?: string;
  targetAdvertisedIp?: string;
  sourceConfigurationRevision: string | null;
  sourceSoftwareRevision: string | null;
  sourceEngine: string;
  targetEngine: string;
  architecture: string;
}
/** PostgreSQL JSONB does not preserve object key order. Port identity must be compared by values. */
export function equalTransferPorts(
  a: readonly ServicePortBinding[],
  b: readonly ServicePortBinding[],
) {
  return (
    a.length === b.length &&
    a.every((port, index) => {
      const other = b[index];
      return (
        port.name === other.name &&
        port.protocol === other.protocol &&
        port.containerPort === other.containerPort &&
        port.hostPort === other.hostPort &&
        (port.hostIp ?? '0.0.0.0') === (other.hostIp ?? '0.0.0.0')
      );
    })
  );
}
/** Runtime snapshots and future start plans must agree with the new administrative allocation. */
export function retargetTransferConfiguration(
  configuration: Record<string, unknown>,
  nodeId: string,
  ports: ServicePortBinding[],
  advertisedIp?: string,
) {
  const result = structuredClone(configuration);
  result.nodeId = nodeId;
  if (ports.length) result.network = structuredClone(ports);
  else delete result.network;
  if (
    transferObject(result.project) &&
    ports.length &&
    ['minecraft', 'minecraft-proxy', 'steam', 'native-game', 'hytale'].includes(
      String(result.project.kind),
    )
  ) {
    result.project.hostPort = ports[0].hostPort;
    if (ports[0].hostIp) result.project.hostIp = ports[0].hostIp;
    else delete result.project.hostIp;
  }
  if (
    transferObject(result.project) &&
    result.project.kind === 'native-game' &&
    result.project.recipeId === 'impostor'
  ) {
    if (!advertisedIp || isIP(advertisedIp) !== 4 || advertisedIp === '0.0.0.0')
      transferError('NETWORK_ADVERTISED_IPV4_REQUIRED');
    result.project.advertisedIp = advertisedIp;
  }
  return result;
}
export function publicTransfer(
  row: ServiceTransfer,
  name: string,
): ServiceTransferSummary {
  const plan = row.plan as unknown as TransferPlan;
  return {
    id: row.id,
    serviceId: row.serviceId,
    serviceName: name,
    sourceNodeId: row.sourceNodeId,
    targetNodeId: row.targetNodeId,
    status: row.status as ServiceTransferSummary['status'],
    phase: row.phase as ServiceTransferSummary['phase'],
    sourcePorts: plan.sourcePorts ?? [],
    targetPorts: plan.targetPorts ?? [],
    copyBackups: row.copyBackups,
    copiedBytes: Number(row.copiedBytes),
    totalBytes: row.totalBytes === null ? null : Number(row.totalBytes),
    cancelRequested: row.cancelRequested,
    cutoverAt: row.cutoverAt?.toISOString() ?? null,
    errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}
