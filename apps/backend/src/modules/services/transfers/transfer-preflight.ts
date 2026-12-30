import { selectAdvertisedImpostorIPv4 } from '../games/impostor-public-address';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { PrismaService } from '@/prisma/prisma.service';
import type { AgentWebSocketLifecycle } from '@/modules/nodes/transport/websocket/agent-websocket.lifecycle';
import type { TransferTransportService } from './transfer-transport.service';
import {
  resolveEggNetwork,
  SERVICE_TRANSFER_CAPABILITY,
  type EggManifest,
} from '@shared/types';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';
import { selectNodeAddress } from '@/modules/node-network/addresses/address-policy';
import { serviceNetworkSnapshot } from '@/modules/node-network/service-network-snapshot';
import { assertDeferredServiceActor } from '../access/deferred-actor.policy';
import { encryptServiceEnvironment } from '../configuration/service-environment.crypto';
import {
  exactTransferInput,
  transferError,
  transferObject,
  transferJson,
  publicTransfer,
  type TransferPlan,
} from './transfer-contract';
type TransferSource = Prisma.ServiceGetPayload<{
  include: {
    egg: true;
    eggConfiguration: true;
    softwareConfiguration: true;
    portAllocation: true;
    portReservations: true;
  };
}>;
interface TransferPreviewContext {
  db: PrismaService;
  transport: TransferTransportService;
  agent: AgentWebSocketLifecycle;
  ready(): Promise<boolean>;
  service(id: string): Promise<TransferSource>;
  idle(tx: Prisma.TransactionClient, id: string): Promise<void>;
}
/** Preflight persists only its reviewed plan and encrypted inspection; it never creates node resources. */
export async function prepareTransferPreview(
  context: TransferPreviewContext,
  actorId: number,
  id: string,
  input: unknown,
) {
  exactTransferInput(input, [
    'targetNodeId',
    'targetAddressId',
    'targetPort',
    'copyBackups',
    'expectedUpdatedAt',
  ]);
  if (
    typeof input.targetNodeId !== 'string' ||
    typeof input.copyBackups !== 'boolean' ||
    typeof input.expectedUpdatedAt !== 'string' ||
    (input.targetAddressId !== undefined &&
      typeof input.targetAddressId !== 'string') ||
    (input.targetPort !== undefined &&
      (!Number.isSafeInteger(input.targetPort) ||
        Number(input.targetPort) < 1024 ||
        Number(input.targetPort) > 65535))
  )
    transferError('TRANSFER_INVALID_REQUEST');
  await assertDeferredServiceActor(context.db, actorId, [
    'service:read:any',
    'service:migrate:any',
  ]);
  if (!(await context.ready())) transferError('TRANSFER_MIGRATION_REQUIRED');
  const source = await context.service(id),
    target = await context.db.node.findUnique({
      where: { id: input.targetNodeId },
    });
  if (
    !target ||
    target.id === source.nodeId ||
    target.status === 'MAINTENANCE' ||
    !target.manualAllocationEnabled
  )
    transferError('TRANSFER_TARGET_UNAVAILABLE');
  if (source.updatedAt.toISOString() !== input.expectedUpdatedAt)
    transferError('TRANSFER_REVISION_CHANGED');
  for (const nodeId of [source.nodeId!, target.id])
    if (
      !context.agent.isNodeConnected(nodeId) ||
      !context.agent
        .getNodeCapabilities(nodeId)
        .includes(SERVICE_TRANSFER_CAPABILITY)
    )
      transferError('TRANSFER_AGENT_UNAVAILABLE');
  const operationId = randomUUID();
  const initial: TransferPlan = {
    sourcePorts: [],
    targetPorts: [],
    sourceConfigurationRevision:
      source.eggConfiguration?.updatedAt.toISOString() ?? null,
    sourceSoftwareRevision:
      source.softwareConfiguration?.updatedAt.toISOString() ?? null,
    sourceEngine: '',
    targetEngine: '',
    architecture: '',
  };
  await context.db.serviceTransfer.create({
    data: {
      id: operationId,
      serviceId: id,
      actorId,
      sourceNodeId: source.nodeId!,
      targetNodeId: target.id,
      copyBackups: input.copyBackups,
      expectedRevision: source.updatedAt,
      plan: transferJson(initial),
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  try {
    const observed = await context.transport.execute(
      operationId,
      source.nodeId!,
      'source-inspect',
      { action: 'inspect' },
    );
    const destination = await context.transport.execute(
      operationId,
      target.id,
      'target-probe',
      { action: 'probe' },
    );
    if (
      typeof observed.engineId !== 'string' ||
      typeof destination.engineId !== 'string' ||
      observed.engineId === destination.engineId
    )
      transferError('TRANSFER_SAME_DOCKER_ENGINE');
    if (
      observed.os !== 'linux' ||
      destination.os !== 'linux' ||
      typeof observed.architecture !== 'string' ||
      observed.architecture !== destination.architecture
    )
      transferError('TRANSFER_PLATFORM_MISMATCH');
    if (
      typeof destination.memoryBytes !== 'number' ||
      typeof destination.cpuCount !== 'number' ||
      destination.memoryBytes < Number(source.memoryMb) * 1048576 ||
      destination.cpuCount * 100 < Number(source.cpuPercent)
    )
      transferError('TRANSFER_RESOURCES_UNAVAILABLE');
    if (destination.stateExists !== false)
      transferError('TRANSFER_TARGET_EXISTS');
    if (
      input.copyBackups &&
      observed.resticAvailable === true &&
      destination.resticAvailable !== true
    )
      transferError('TRANSFER_RESTIC_REQUIRED');
    if (
      !transferObject(observed.state) ||
      observed.state.serviceId !== id ||
      observed.state.nodeId !== source.nodeId
    )
      transferError('TRANSFER_STATE_INVALID');
    const row = await context.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${id} FOR UPDATE`;
      await context.idle(tx, id);
      const current = await tx.service.findUniqueOrThrow({
        where: { id },
        include: { eggConfiguration: true, softwareConfiguration: true },
      });
      if (
        current.nodeId !== source.nodeId ||
        current.updatedAt.getTime() !== source.updatedAt.getTime() ||
        (current.eggConfiguration?.updatedAt.toISOString() ?? null) !==
          initial.sourceConfigurationRevision ||
        (current.softwareConfiguration?.updatedAt.toISOString() ?? null) !==
          initial.sourceSoftwareRevision
      )
        transferError('TRANSFER_REVISION_CHANGED');
      const manifest = source.egg!.manifest as unknown as EggManifest;
      const sourcePorts = await serviceNetworkSnapshot(tx, source, manifest);
      const requirements = resolveEggNetwork(manifest);
      if (
        source.portAllocation?.nodeId === source.nodeId &&
        !sourcePorts.length
      )
        transferError('TRANSFER_ADDITIONAL_PORTS_UNSUPPORTED');
      if (
        source.portReservations
          .filter((port) => port.nodeId === source.nodeId)
          .some(
            (port) =>
              !requirements.ports
                .slice(1)
                .some((slot) => slot.name === port.label),
          )
      )
        transferError('TRANSFER_ADDITIONAL_PORTS_UNSUPPORTED');
      const address = sourcePorts.length
        ? await selectNodeAddress(
            tx,
            target.id,
            input.targetAddressId as string | undefined,
          )
        : null;
      let targetPorts: typeof sourcePorts = [];
      if (sourcePorts.length) {
        try {
          targetPorts = await allocatePortGroup(
            tx,
            id,
            target.id,
            requirements,
            (input.targetPort as number | undefined) ?? sourcePorts[0].hostPort,
            address?.id,
            true,
          );
        } catch (error) {
          if (
            input.targetPort !== undefined ||
            !(error instanceof Error) ||
            error.message !== 'NETWORK_PORT_GROUP_UNAVAILABLE'
          )
            throw error;
          targetPorts = await allocatePortGroup(
            tx,
            id,
            target.id,
            requirements,
            undefined,
            address?.id,
            true,
          );
        }
      }
      if (sourcePorts.length && !address && !target.connectionHost)
        transferError('NETWORK_ADDRESS_REQUIRED');
      const plan: TransferPlan = {
        ...initial,
        sourcePorts,
        targetPorts,
        addressId: address?.id,
        ...(source.egg?.key === 'tyravex.impostor.vanilla'
          ? {
              targetAdvertisedIp: selectAdvertisedImpostorIPv4(
                address
                  ? [address.ipv4, address.host]
                  : [
                      (
                        await tx.nodeDomainEndpoint.findUnique({
                          where: { nodeId: target.id },
                          select: { ipv4: true },
                        })
                      )?.ipv4,
                      target.connectionHost,
                    ],
              ),
            }
          : {}),
        sourceEngine: observed.engineId as string,
        targetEngine: destination.engineId as string,
        architecture: observed.architecture as string,
      };
      return tx.serviceTransfer.update({
        where: { id: operationId },
        data: {
          plan: transferJson(plan),
          stateEncrypted: encryptServiceEnvironment(`transfer:${id}`, {
            payload: JSON.stringify(observed.state),
          }),
        },
      });
    });
    return publicTransfer(row, source.name);
  } catch (error) {
    await context.db.serviceTransfer.update({
      where: { id: operationId },
      data: {
        status: 'FAILED',
        errorCode:
          error instanceof Error && /^[A-Z_0-9]+$/.test(error.message)
            ? error.message
            : 'TRANSFER_PREFLIGHT_FAILED',
        finishedAt: new Date(),
      },
    });
    throw error;
  }
}
