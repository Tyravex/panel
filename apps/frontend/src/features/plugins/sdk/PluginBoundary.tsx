import { Component, Suspense, type ReactNode } from "react";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
class ExtensionBoundary extends Component<{
    children: ReactNode;
    fallback: ReactNode;
}, {
    failed: boolean;
}> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
export function PluginBoundary({ children }: {
    children: ReactNode;
}) {
    const { t } = usePluginManagementTranslation();
    return <ExtensionBoundary fallback={<p role="alert" className="p-3 text-sm text-text-secondary">{t("extensionUnavailable")}</p>}><Suspense fallback={null}>{children}</Suspense></ExtensionBoundary>;
}
