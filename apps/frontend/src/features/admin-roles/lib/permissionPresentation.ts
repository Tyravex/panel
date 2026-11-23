import type { TFunction } from 'i18next';
import { SUPPORT_CENTER_MANIFEST } from '@shared/types';
import { isCatalogPermission, permissionTranslationKey } from './groupRolePermissions';

export function permissionGroupLabel(t: TFunction, id: string) {
  return id === 'support' ? t('title', { ns: SUPPORT_CENTER_MANIFEST.translations.namespace })
    : t(`adminRoles.permissionGroups.${id}`);
}

export function permissionPresentation(t: TFunction, name: string) {
  if (SUPPORT_CENTER_MANIFEST.permissions.includes(name)) return {
    known: true,
    label: t(`permission_${name.split(':')[1]}`, { ns: SUPPORT_CENTER_MANIFEST.translations.namespace }),
    description: t('permissionHelp', { ns: SUPPORT_CENTER_MANIFEST.translations.namespace }),
  };
  const known = isCatalogPermission(name);
  const key = permissionTranslationKey(name);
  return {
    known,
    label: known ? t(`adminRoles.permissionLabels.${key}`) : name,
    description: known ? t(`adminRoles.permissionDescriptions.${key}`) : t('adminRoles.unknownPermissionDescription'),
  };
}
