import type { ComponentType } from "react";
import type { RouteObject } from "react-router-dom";
import type { TFunction } from "i18next";
import type { AdminUser, FunctionalPluginManifest, NativeMarketplacePlugin, PluginManagedRole } from "@shared/types";
import type { User } from "@/entities/User";
import type { PluginRecord } from "../api/pluginsApi";
export type PluginQueryState = Readonly<Record<string, string | undefined>>;
export type PluginQueryParams = Readonly<Record<string, string | number | boolean | undefined>>;
export interface PluginUserListExtension {
    id: string;
    canUse: (actor: User | null) => boolean;
    available: (response: unknown) => boolean;
    params: (state: PluginQueryState) => PluginQueryParams;
    unavailable: (error: unknown) => boolean;
    Filters: ComponentType<{
        state: PluginQueryState;
        onChange: (value: PluginQueryState) => void;
        disabled: boolean;
    }>;
    Heading: ComponentType<{
        state: PluginQueryState;
    }>;
    Cell: ComponentType<{
        user: AdminUser;
    }>;
    Details?: ComponentType<{
        user: AdminUser;
    }>;
}
export interface ActivePluginUserListExtension {
    definition: PluginUserListExtension;
    state: PluginQueryState;
    enabled: boolean;
    onChange: (state: PluginQueryState) => void;
}
export interface PluginRoleContext {
    id: string;
    name: string;
    permissions: readonly {
        name: string;
    }[];
    management?: PluginManagedRole | null;
}
export interface PluginNotificationPresentation {
    reference?: string;
    namespace?: string;
    kind: "info" | "installation" | "invitation";
    titleKey: string;
    descriptionKey: string | null;
    href: string | null;
    severity: "success" | "warning" | "error" | "info";
    serviceId?: string;
    serviceName?: string;
}
export interface FrontendPluginDefinition {
    manifest: FunctionalPluginManifest;
    translations: Readonly<Record<string, Readonly<Record<string, string>>>>;
    routes?: () => readonly RouteObject[];
    adminAccessPermissions?: readonly string[];
    Sidebar?: ComponentType<{
        staff: boolean;
        onNavigate?: () => void;
    }>;
    service?: {
        Action?: ComponentType<{
            service: {
                id: string;
                name: string;
                userId: number | null;
            };
        }>;
        Banner?: ComponentType<{
            service: {
                id: string;
                userId: number | null;
            };
        }>;
    };
    userList?: PluginUserListExtension;
    roles?: {
        groups?: readonly {
            id: string;
            permissions: readonly string[];
            label: (t: TFunction) => string;
            Status?: ComponentType;
        }[];
        permission?: (name: string, t: TFunction) => {
            known: boolean;
            label: string;
            description: string;
        } | undefined;
        Badges?: ComponentType<{
            management: PluginManagedRole;
        }>;
        Hint?: ComponentType<{
            role: PluginRoleContext;
            location: "list" | "assignment";
        }>;
        protectionHelp?: (t: TFunction) => string;
    };
    notification?: (content: string) => PluginNotificationPresentation | undefined;
    error?: (code: string, t: TFunction) => string | undefined;
    MarketplaceCard?: ComponentType<{
        plugin: NativeMarketplacePlugin;
    }>;
    Details?: ComponentType<{
        plugin: PluginRecord;
        onChanged: () => void;
    }>;
    Preview?: ComponentType;
    previewTitle?: (t: TFunction) => string;
    previewLink?: {
        href: string;
        label: (t: TFunction) => string;
    };
    extraActions?: ComponentType<{
        plugin: PluginRecord;
    }>;
}
