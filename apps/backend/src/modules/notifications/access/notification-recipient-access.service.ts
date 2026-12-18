import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  SYSTEM_ALERT_EVENTS,
  alertRecipientDecision,
  defaultAlertManagement,
  normalizeNotificationMetadata,
} from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
/** Re-evaluate current targets for inbox/counts/pending delivery. Role removal never replays old events. */
@Injectable()
export class NotificationRecipientAccessService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configuration?: ConfigurationRepository,
  ) {}
  async resolve(userId: number, permissions: readonly string[]) {
    const [stored, roles] = await Promise.all([
      (this.configuration ?? new ConfigurationRepository(this.prisma)).read(
        'alerts',
      ),
      this.prisma.userRole.findMany({
        where: { userId },
        select: { roleId: true },
      }),
    ]);
    const management = stored.value.management ?? defaultAlertManagement();
    const candidate = {
      id: userId,
      active: true,
      permissions: [...permissions],
      roleIds: roles.map((role) => role.roleId),
    };
    const cases: Prisma.NotificationWhereInput[] = [],
      sql: Prisma.Sql[] = [];
    for (const event of SYSTEM_ALERT_EVENTS) {
      const saved = management.rules.find((rule) => rule.event === event);
      // Disabling a producer does not revoke access to already authorized evidence.
      const rule = saved ? { ...saved, enabled: true } : undefined;
      if (
        alertRecipientDecision(
          candidate,
          event,
          stored.value.recipientPermissions ?? ['system:read'],
          management,
          rule,
        ).selected
      ) {
        cases.push({ eventKey: event });
        sql.push(Prisma.sql`n."eventKey"=${event}`);
        continue;
      }
      const steps = (rule?.escalation ?? [])
        .filter(
          (step) =>
            alertRecipientDecision(candidate, event, [], management, {
              ...rule!,
              enabled: true,
              recipientMode: 'replace',
              recipients: step.recipients,
            }).selected,
        )
        .map((step) => step.id);
      if (steps.length) {
        cases.push({
          eventKey: event,
          incident: { escalations: { some: { stepId: { in: steps } } } },
        });
        sql.push(
          Prisma.sql`(n."eventKey"=${event} AND EXISTS(SELECT 1 FROM "SystemAlertEscalation" e WHERE e."incidentId"=n."incidentId" AND e."stepId" IN (${Prisma.join(steps)})))`,
        );
      }
    }
    const unrelated: Prisma.NotificationWhereInput[] = [
      { audience: 'PERSONAL' },
      { eventKey: null },
      { eventKey: { notIn: [...SYSTEM_ALERT_EVENTS] } },
    ];
    return {
      where: {
        OR: [...unrelated, ...cases],
      } satisfies Prisma.NotificationWhereInput,
      sql: Prisma.sql`(n."audience"='PERSONAL' OR n."eventKey" IS NULL OR n."eventKey" NOT IN (${Prisma.join([...SYSTEM_ALERT_EVENTS])}) ${sql.length ? Prisma.sql`OR (${Prisma.join(sql, ' OR ')})` : Prisma.empty})`,
    };
  }
  async canRead(
    userId: number,
    record: unknown,
    permissions: readonly string[],
  ) {
    const metadata = normalizeNotificationMetadata(record);
    if (
      metadata.audience !== 'ADMIN' ||
      !SYSTEM_ALERT_EVENTS.includes(metadata.eventKey as never)
    )
      return true;
    const id = (record as { id?: unknown })?.id;
    if (!Number.isSafeInteger(id)) return false;
    const policy = await this.resolve(userId, permissions);
    return !!(await this.prisma.notification.findFirst({
      where: { id: Number(id), userId, AND: [policy.where] },
      select: { id: true },
    }));
  }
}
