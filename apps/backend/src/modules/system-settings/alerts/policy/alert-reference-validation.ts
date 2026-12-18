import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AlertManagementConfiguration } from '@shared/types';

/** References are stable IDs, never role names. This runs inside the existing configuration
 * transaction; deleting a role later only removes recipients, never creates a grant. */
export async function validateAlertReferences(
  tx: Prisma.TransactionClient,
  value: AlertManagementConfiguration,
) {
  const selectors = [
    value.defaultRecipients,
    ...value.groups.map((group) => group.recipients),
    ...value.rules.flatMap((rule) => [
      rule.recipients,
      rule.mandatoryRecipients,
      ...rule.escalation.map((step) => step.recipients),
    ]),
  ].filter((item) => !!item);
  const roles = [...new Set(selectors.flatMap((item) => item.roleIds))];
  const users = [
    ...new Set(
      selectors.flatMap((item) => [...item.userIds, ...item.excludedUserIds]),
    ),
  ];
  const permissions = [
    ...new Set(selectors.flatMap((item) => item.permissions)),
  ];
  const [roleRows, userRows, permissionRows] = await Promise.all([
    roles.length
      ? tx.role.findMany({ where: { id: { in: roles } }, select: { id: true } })
      : [],
    users.length
      ? tx.user.findMany({ where: { id: { in: users } }, select: { id: true } })
      : [],
    permissions.length
      ? tx.permission.findMany({
          where: { name: { in: permissions } },
          select: { name: true },
        })
      : [],
  ]);
  if (
    roleRows.length !== roles.length ||
    userRows.length !== users.length ||
    permissionRows.length !== permissions.length
  )
    throw new BadRequestException('ALERT_RECIPIENT_REFERENCE_UNAVAILABLE');
}
