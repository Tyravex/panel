/**
 * Backend compatibility exports for RBAC v2.
 *
 * The active permission catalog is maintained in @shared/types.
 * Retired server permissions are retained only for historical grant audits.
 */
export {
  RBAC_V2_PERMISSION_GROUPS,
  RBAC_V2_PERMISSIONS,
  isRbacV2Permission,
} from '@shared/types';

export type {
  RbacV2Permission,
  RbacV2PermissionGroup,
} from '@shared/types';

export const RBAC_V2_LEGACY_SERVER_PERMISSIONS = [
  'server:create',
  'server:manage:any',
  'server:suspend',
  'server:unsuspend',
] as const;
