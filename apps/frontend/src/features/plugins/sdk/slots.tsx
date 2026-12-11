import { PluginBoundary } from "./PluginBoundary";
import type { PluginManagedRole } from "@shared/types";
import { getFrontendPlugin, getFrontendPlugins } from "./registry";
import type { PluginRoleContext } from "./frontend-plugin";
export function PluginSidebarSlots(props: {
    staff: boolean;
    onNavigate?: () => void;
}) {
    return <>{getFrontendPlugins().map(({ manifest, Sidebar }) => Sidebar ? <PluginBoundary key={manifest.id}><Sidebar {...props}/></PluginBoundary> : null)}</>;
}
export function PluginServiceSlots({ slot, service }: {
    slot: "Action" | "Banner";
    service: {
        id: string;
        name: string;
        userId: number | null;
    };
}) {
    return <>{getFrontendPlugins().map(plugin => {
            const Component = plugin.service?.[slot];
            return Component ? <PluginBoundary key={plugin.manifest.id}><Component service={service}/></PluginBoundary> : null;
        })}</>;
}
export function PluginRoleBadgesSlot({ management }: {
    management: PluginManagedRole;
}) {
    const Component = getFrontendPlugin(management.pluginId)?.roles?.Badges;
    return Component ? <PluginBoundary key={management.pluginId}><Component management={management}/></PluginBoundary> : null;
}
export function PluginRoleHintSlot(props: {
    role: PluginRoleContext;
    location: "list" | "assignment";
}) {
    return <>{getFrontendPlugins().map(plugin => {
            const Component = plugin.roles?.Hint;
            return Component ? <PluginBoundary key={plugin.manifest.id}><Component {...props}/></PluginBoundary> : null;
        })}</>;
}
export function PluginPermissionGroupStatus({ id }: {
    id: string;
}) {
    const Component = getFrontendPlugins().flatMap(plugin => plugin.roles?.groups ?? []).find(group => group.id === id)?.Status;
    return Component ? <PluginBoundary key={id}><Component /></PluginBoundary> : null;
}
