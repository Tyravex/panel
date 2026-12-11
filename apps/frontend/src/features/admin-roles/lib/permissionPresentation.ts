import type { TFunction } from "i18next";
import { isCatalogPermission, permissionTranslationKey } from "./groupRolePermissions";
import { getFrontendPlugins } from "@/features/plugins/sdk/registry";
export function permissionGroupLabel(t: TFunction, id: string) {
    return getFrontendPlugins().flatMap(plugin => plugin.roles?.groups ?? []).find(group => group.id === id)?.label(t) ?? t(`adminRoles.permissionGroups.${id}`);
}
export function permissionPresentation(t: TFunction, name: string) {
    for (const plugin of getFrontendPlugins()) {
        const presentation = plugin.roles?.permission?.(name, t);
        if (presentation)
            return presentation;
    }
    const known = isCatalogPermission(name);
    const key = permissionTranslationKey(name);
    return {
        known,
        label: known ? t(`adminRoles.permissionLabels.${key}`) : name,
        description: known
            ? t(`adminRoles.permissionDescriptions.${key}`)
            : t("adminRoles.unknownPermissionDescription"),
    };
}
