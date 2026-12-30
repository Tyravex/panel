import { advertisedImpostorAddress } from '../games/impostor-public-address';
import { Prisma, type ServiceTransfer } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import { resolveEggNetwork, type EggManifest } from '@shared/types';
import { allocatePortGroup } from '@/modules/node-network/service-port-allocator';
import { assertDeferredServiceActor } from '../access/deferred-actor.policy';
import {
  transferError,
  transferObject,
  retargetTransferConfiguration,
  equalTransferPorts,
  transferJson,
  type TransferPlan,
} from './transfer-contract';
/** The service assignment, all ports and credential revocation commit together or remain unchanged. */
export async function cutoverTransfer(
  db: PrismaService,
  row: ServiceTransfer,
  workerId: string,
) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Service" WHERE "id"=${row.serviceId} FOR UPDATE`;
    await assertDeferredServiceActor(tx, row.actorId, [
      'service:read:any',
      'service:migrate:any',
    ]);
    const current = await tx.serviceTransfer.findUniqueOrThrow({
      where: { id: row.id },
    });
    const service = await tx.service.findUniqueOrThrow({
      where: { id: row.serviceId },
      include: {
        egg: true,
        eggConfiguration: true,
        softwareConfiguration: true,
      },
    });
    const plan = current.plan as unknown as TransferPlan;
    if (
      current.status !== 'RUNNING' ||
      current.workerId !== workerId ||
      current.cancelRequested ||
      service.nodeId !== row.sourceNodeId ||
      service.updatedAt.getTime() !== row.expectedRevision.getTime() ||
      (service.eggConfiguration?.updatedAt.toISOString() ?? null) !==
        plan.sourceConfigurationRevision ||
      (service.softwareConfiguration?.updatedAt.toISOString() ?? null) !==
        plan.sourceSoftwareRevision
    )
      transferError('TRANSFER_REVISION_CHANGED');
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "Node" WHERE "id" IN (${Prisma.join([row.sourceNodeId, row.targetNodeId])}) ORDER BY "id" FOR UPDATE`,
    );
    await tx.nodePortReservation.deleteMany({
      where: {
        serviceId: row.serviceId,
        nodeId: { in: [row.sourceNodeId, row.targetNodeId] },
      },
    });
    if (plan.targetPorts.length) {
      const actual = await allocatePortGroup(
        tx,
        row.serviceId,
        row.targetNodeId,
        resolveEggNetwork(service.egg!.manifest as unknown as EggManifest),
        plan.targetPorts[0].hostPort,
        plan.addressId,
      );
      if (!equalTransferPorts(actual, plan.targetPorts))
        transferError('TRANSFER_PORTS_CHANGED');
    } else
      await tx.servicePortAllocation.deleteMany({
        where: { serviceId: row.serviceId },
      });
    if (
      service.egg?.key === 'tyravex.impostor.vanilla' &&
      (await advertisedImpostorAddress(tx, row.serviceId, row.targetNodeId)) !==
        plan.targetAdvertisedIp
    )
      transferError('TRANSFER_PORTS_CHANGED');
    await tx.service.update({
      where: { id: row.serviceId },
      data: { nodeId: row.targetNodeId },
    });
    const runtime = service.softwareConfiguration?.runtime;
    if (transferObject(runtime) && transferObject(runtime.payload))
      await tx.serviceSoftwareConfiguration.update({
        where: { serviceId: row.serviceId },
        data: {
          runtime: transferJson({
            ...runtime,
            payload: retargetTransferConfiguration(
              runtime.payload,
              row.targetNodeId,
              plan.targetPorts,
              plan.targetAdvertisedIp,
            ),
          }),
        },
      });
    // Old SFTP grants must never become credentials on a different host implicitly.
    await tx.$executeRaw`UPDATE "ServiceSftpCredential" SET "revokedAt"=CURRENT_TIMESTAMP,"leaseId"=NULL,"leaseUntil"=NULL WHERE "serviceId"=${row.serviceId} AND "revokedAt" IS NULL`;
    await tx.serviceDomain.updateMany({
      where: {
        serviceId: row.serviceId,
        status: { in: ['ACTIVE', 'ERROR'] },
      },
      data: { status: 'PENDING', checkedAt: null },
    });
    await tx.serviceTransfer.update({
      where: { id: row.id },
      data: { cutoverAt: new Date(), phase: 'ACTIVATING' },
    });
  });
}
