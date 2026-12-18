import { randomUUID } from 'node:crypto';
import type { AlertSettings } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';

export type InfrastructureAlertEvent =
  'nodeOffline' | 'diskLow' | 'certificateExpiring' | 'backupStorageLow';
export interface SystemAlertObservation {
  event: InfrastructureAlertEvent;
  resourceId: string;
  resourceName: string;
  unhealthy: boolean;
}

/** A failed/disabled collector must skip this function instead of reporting a healthy observation. */
export async function recordAlertObservation(
  prisma: PrismaService,
  observation: SystemAlertObservation,
  config: AlertSettings,
  observedAt = new Date(),
) {
  if (!config.enabled) return;
  const { event, resourceId, unhealthy } = observation;
  const rule = config.management?.rules.find((item) => item.event === event);
  const repeatMinutes = rule
    ? rule.repeatMinutes
    : (config.repeatIntervalMinutes ?? 60);
  if (!/^[A-Za-z0-9._:-]{1,100}$/.test(resourceId))
    throw new Error('INVALID_ALERT_RESOURCE');
  const resourceName = observation.resourceName
    .replace(/\p{Cc}/gu, ' ')
    .slice(0, 200);
  const sourceKey = `${event}:${resourceId}`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(847221, hashtext(${sourceKey}))::text`;
    let previous = await tx.systemAlertIncident.findUnique({
      where: { sourceKey },
    });
    if (!unhealthy && !previous?.active) return;
    // Keep resolved episodes immutable. Reusing an ID would merge a genuinely new
    // outage with acknowledged/read messages belonging to the previous incident.
    if (unhealthy && previous && !previous.active) {
      await tx.systemAlertIncident.update({
        where: { id: previous.id },
        data: { sourceKey: `history:${previous.id}` },
      });
      previous = null;
    }
    const now = new Date(
      Math.max(observedAt.getTime(), previous?.lastObservedAt.getTime() ?? 0),
    );
    const opening = unhealthy && !previous?.active;
    const recovery = !unhealthy && !!previous?.active;
    const repeating =
      unhealthy &&
      repeatMinutes !== null &&
      !!previous?.active &&
      now.getTime() - (previous.lastNotifiedAt?.getTime() ?? 0) >=
        (repeatMinutes ?? 60) * 60_000;
    const notify =
      (!rule || rule.enabled) &&
      (opening ||
        repeating ||
        (recovery &&
          (config.notifyRecovery ?? true) &&
          (!rule || rule.notifyRecovery)));
    const occurrenceCount = opening
      ? 1
      : unhealthy
        ? previous!.occurrenceCount + 1
        : previous!.occurrenceCount;
    const revision = (previous?.revision ?? 0) + (notify || recovery ? 1 : 0);
    const data = {
      event,
      resourceId,
      resourceName,
      active: unhealthy,
      occurrenceCount,
      revision,
      openedAt: opening ? now : previous!.openedAt,
      lastObservedAt: now,
      lastNotifiedAt: notify ? now : previous?.lastNotifiedAt,
      recoveredAt: recovery ? now : null,
    };
    const incident = previous
      ? await tx.systemAlertIncident.update({
          where: { id: previous.id },
          data,
        })
      : await tx.systemAlertIncident.create({ data: { sourceKey, ...data } });
    if (recovery)
      await tx.notification.updateMany({
        where: {
          audience: 'ADMIN',
          dedupeKey: { startsWith: `system:${incident.id}:` },
          resolvedAt: null,
        },
        data: { resolvedAt: now },
      });
    if (!notify) return;
    const transition = recovery ? 'RECOVERED' : opening ? 'OPEN' : 'REPEAT';
    await tx.systemTask.create({
      data: {
        id: randomUUID(),
        kind: 'SYSTEM_ALERT',
        dedupeKey: `system-incident:${incident.id}:${revision}`,
        payload: {
          event,
          resourceId,
          resourceName,
          sourceKey,
          incidentId: incident.id,
          revision,
          transition,
          occurrenceCount,
          severity: recovery
            ? 'success'
            : event === 'nodeOffline'
              ? 'error'
              : 'warning',
        },
      },
    });
  });
}

export async function collectNodeAlerts(
  prisma: PrismaService,
  config: AlertSettings,
) {
  if (!config.enabled) return;
  const active = await prisma.systemAlertIncident.findMany({
    where: { event: 'nodeOffline', active: true },
    select: { resourceId: true },
  });
  let cursor: string | undefined;
  for (;;) {
    const nodes = await prisma.node.findMany({
      where: {
        OR: [
          {
            status: 'OFFLINE',
            updatedAt: {
              lte: new Date(Date.now() - config.offlineMinutes * 60_000),
            },
          },
          {
            status: 'ONLINE',
            id: { in: active.map((incident) => incident.resourceId) },
          },
        ],
      },
      select: { id: true, name: true, status: true, updatedAt: true },
      take: 100,
      orderBy: { id: 'asc' },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const node of nodes) {
      if (node.status === 'MAINTENANCE') continue;
      // An OFFLINE node inside its grace period is unknown, not a confirmed recovery.
      if (
        node.status !== 'ONLINE' &&
        node.updatedAt.getTime() > Date.now() - config.offlineMinutes * 60_000
      )
        continue;
      await recordAlertObservation(
        prisma,
        {
          event: 'nodeOffline',
          resourceId: node.id,
          resourceName: node.name,
          unhealthy: node.status !== 'ONLINE',
        },
        config,
      );
    }
    if (nodes.length < 100) break;
    cursor = nodes.at(-1)!.id;
  }
}
