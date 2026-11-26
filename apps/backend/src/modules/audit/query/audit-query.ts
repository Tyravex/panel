import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  AUDIT_MODULE_TARGETS,
  AUDIT_PAGE_SIZES,
  auditActionVariants,
  type AuditFilters,
  type AuditModule,
} from '@shared/types';

export function parseAuditQuery(input: AuditFilters) {
  const allowed = [
    'page',
    'limit',
    'action',
    'actorId',
    'actorQuery',
    'module',
    'targetType',
    'targetId',
    'from',
    'to',
  ];
  if (
    !input ||
    Object.entries(input).some(
      ([key, value]) => !allowed.includes(key) || typeof value !== 'string',
    )
  )
    throw new BadRequestException('INVALID_AUDIT_FILTER');
  const page = Number(input.page ?? 1);
  const limit = Number(input.limit ?? 20);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    !AUDIT_PAGE_SIZES.includes(limit as 20)
  )
    throw new BadRequestException('INVALID_AUDIT_PAGE');
  const action = input.action?.trim();
  if (
    action &&
    (action.length > 64 ||
      !/^(?:[A-Z][A-Z0-9_]{2,63}|[a-z][a-z0-9]*(?:\.[a-z][a-z0-9_]*)+)$/.test(
        action,
      ))
  )
    throw new BadRequestException('INVALID_AUDIT_ACTION');
  const actorId =
    input.actorId === undefined ? undefined : Number(input.actorId);
  if (actorId !== undefined && (!Number.isSafeInteger(actorId) || actorId <= 0))
    throw new BadRequestException('INVALID_AUDIT_ACTOR');
  if (
    input.module &&
    !Object.prototype.hasOwnProperty.call(AUDIT_MODULE_TARGETS, input.module)
  )
    throw new BadRequestException('INVALID_AUDIT_MODULE');
  if (input.targetType && !/^[A-Za-z_]{2,64}$/.test(input.targetType))
    throw new BadRequestException('INVALID_AUDIT_TARGET');
  if (
    (input.targetId?.length ?? 0) > 128 ||
    (input.actorQuery?.length ?? 0) > 100
  )
    throw new BadRequestException('INVALID_AUDIT_SEARCH');
  const date = (value?: string) => {
    if (value === undefined) return undefined;
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
        value,
      ) ||
      Number.isNaN(Date.parse(value))
    )
      throw new BadRequestException('INVALID_AUDIT_DATE');
    const [year, month, day, hour, minute, second] = value
      .slice(0, 19)
      .split(/[-T:]/)
      .map(Number);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (
      year < 1 ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > days[month - 1] ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    )
      throw new BadRequestException('INVALID_AUDIT_DATE');
    return new Date(value);
  };
  const from = date(input.from),
    to = date(input.to);
  if (from && to && from >= to)
    throw new BadRequestException('INVALID_AUDIT_DATE_RANGE');
  const conditions: Prisma.AdminAuditLogWhereInput[] = [];
  if (action) conditions.push({ action: { in: auditActionVariants(action) } });
  if (actorId !== undefined) conditions.push({ actorId });
  const actorQuery = input.actorQuery?.trim();
  if (actorQuery) {
    const numeric =
      /^[1-9]\d*$/.test(actorQuery) && Number.isSafeInteger(Number(actorQuery));
    conditions.push({
      OR: numeric
        ? [
            { actorId: Number(actorQuery) },
            { actorSnapshot: { path: ['id'], equals: Number(actorQuery) } },
          ]
        : [
            {
              actor: {
                username: { contains: actorQuery, mode: 'insensitive' },
              },
            },
            {
              actorSnapshot: {
                path: ['usernameSearch'],
                string_contains: actorQuery.toLowerCase(),
              },
            },
          ],
    });
  }
  if (input.module)
    conditions.push({
      targetType: {
        in: [...AUDIT_MODULE_TARGETS[input.module as AuditModule]],
      },
    });
  if (input.targetType)
    conditions.push({
      targetType: {
        in:
          input.targetType.toUpperCase() === 'PLUGIN'
            ? ['PLUGIN', 'Plugin']
            : [input.targetType],
      },
    });
  if (input.targetId?.trim())
    conditions.push({
      OR: [
        { targetId: { contains: input.targetId.trim() } },
        {
          targetSnapshot: {
            path: ['nameSearch'],
            string_contains: input.targetId.trim().toLowerCase(),
          },
        },
      ],
    });
  if (from || to)
    conditions.push({
      createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) },
    });
  return {
    page,
    limit,
    where: (conditions.length
      ? { AND: conditions }
      : {}) as Prisma.AdminAuditLogWhereInput,
  };
}
