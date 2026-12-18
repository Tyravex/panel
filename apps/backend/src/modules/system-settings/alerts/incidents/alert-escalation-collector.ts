import { randomUUID } from 'node:crypto';
import type { AlertSettings } from '@shared/types';
import type { PrismaService } from '@/prisma/prisma.service';
const rank: Record<string, number> = { warning: 1, error: 2, critical: 3 };

/** Durable step receipts and the incident lock make escalation independent of process uptime. */
export async function collectAlertEscalations(
  prisma: PrismaService,
  config: AlertSettings,
  now = new Date(),
) {
  if (!config.enabled || !config.management) return;
  const rules = config.management.rules.filter(
    (rule) => rule.enabled && rule.escalation.length,
  );
  if (!rules.length) return;
  let cursor: string | undefined;
  for (;;) {
    const incidents = await prisma.systemAlertIncident.findMany({
      where: { active: true, event: { in: rules.map((rule) => rule.event) } },
      select: { id: true, sourceKey: true },
      orderBy: { id: 'asc' },
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const entry of incidents)
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847221, hashtext(${entry.sourceKey}))::text`;
        let incident = await tx.systemAlertIncident.findUnique({
          where: { id: entry.id },
        });
        if (!incident?.active) return;
        const rule = rules.find((item) => item.event === incident!.event);
        if (!rule) return;
        for (const step of [...rule.escalation].sort(
          (a, b) => a.afterMinutes - b.afterMinutes,
        )) {
          if (
            now.getTime() - incident.openedAt.getTime() <
              step.afterMinutes * 60000 ||
            (step.onlyUnacknowledged && incident.acknowledgedAt)
          )
            continue;
          if (
            await tx.systemAlertEscalation.findUnique({
              where: {
                incidentId_stepId: { incidentId: incident.id, stepId: step.id },
              },
            })
          )
            continue;
          await tx.systemAlertEscalation.create({
            data: { incidentId: incident.id, stepId: step.id },
          });
          const severity: string =
            (rank[incident.escalatedSeverity ?? rule.severity] ?? 0) >=
            (rank[step.severity] ?? 0)
              ? (incident.escalatedSeverity ?? rule.severity)
              : step.severity;
          incident = await tx.systemAlertIncident.update({
            where: { id: incident.id },
            data: { revision: { increment: 1 }, escalatedSeverity: severity },
          });
          await tx.systemTask.create({
            data: {
              id: randomUUID(),
              kind: 'SYSTEM_ALERT',
              dedupeKey: `system-escalation:${incident.id}:${step.id}`,
              payload: {
                event: incident.event,
                resourceId: incident.resourceId,
                resourceName: incident.resourceName,
                incidentId: incident.id,
                revision: incident.revision,
                transition: 'ESCALATED',
                escalationStepId: step.id,
                occurrenceCount: incident.occurrenceCount,
              },
            },
          });
        }
      });
    if (incidents.length < 100) break;
    cursor = incidents.at(-1)!.id;
  }
}
