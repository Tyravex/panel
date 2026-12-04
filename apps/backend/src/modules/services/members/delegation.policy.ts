import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  SERVICE_PERMISSIONS,
  SERVICE_PERMISSION_DEPENDENCIES,
  type ServicePermission,
  type ServiceAccessSummary,
} from '@shared/types';
export function assertDelegatable(
  access: ServiceAccessSummary,
  permissions: readonly string[],
  previous: readonly string[] = [],
) {
  if (
    !permissions.includes('service:view') ||
    permissions.some(
      (key) => !(SERVICE_PERMISSIONS as readonly string[]).includes(key),
    ) ||
    permissions.length !== new Set(permissions).size
  )
    throw new BadRequestException('SERVICE_MEMBER_INVALID_PERMISSIONS');
  if (
    ![...permissions, ...previous].every((key) =>
      access.permissions.includes(key as never),
    )
  )
    throw new ForbiddenException('SERVICE_MEMBER_DELEGATION_DENIED');
  if (
    permissions.some((key) =>
      (SERVICE_PERMISSION_DEPENDENCIES[key as ServicePermission] ?? []).some(
        (dependency) => !permissions.includes(dependency),
      ),
    )
  )
    throw new BadRequestException('SERVICE_MEMBER_PREREQUISITE_REQUIRED');
}
