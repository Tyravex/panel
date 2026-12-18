import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { NotificationCreateOptions } from '@shared/types';

/** Use the collector's lock as well as the per-recipient lock so recovery cannot race
 * a queued reminder into creating an unresolved message after the incident has closed. */
export async function guardIncidentDelivery(
  tx: Prisma.TransactionClient,
  options: NotificationCreateOptions,
  recovered: boolean,
) {
  if (!options.incidentId) return;
  const first = await tx.systemAlertIncident.findUnique({
    where: { id: options.incidentId },
    select: { sourceKey: true },
  });
  if (!first) throw new ConflictException('NOTIFICATION_INCIDENT_SUPERSEDED');
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(847221, hashtext(${first.sourceKey}))::text`;
  const current = await tx.systemAlertIncident.findUnique({
    where: { id: options.incidentId },
  });
  if (
    !current ||
    current.revision !== options.sourceRevision ||
    current.active === recovered ||
    current.event !== options.eventKey ||
    current.resourceId !== options.resourceId
  ) {
    throw new ConflictException('NOTIFICATION_INCIDENT_SUPERSEDED');
  }
}
