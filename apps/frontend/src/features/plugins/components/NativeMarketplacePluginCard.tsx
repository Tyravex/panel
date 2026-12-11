import type { NativeMarketplacePlugin } from "@shared/types";
import { ExternalLink, Package } from "lucide-react";
import { pluginCompatibility } from "../sdk/compatibility";
import { getFrontendPlugin } from "../sdk/registry";
import { PluginBoundary } from "../sdk/PluginBoundary";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { useTranslation } from "react-i18next";
import { resolvePluginPresentation } from "@shared/types";

export function NativeMarketplacePluginCard({
  plugin,
}: {
  plugin: NativeMarketplacePlugin;
}) {
  const { t } = usePluginManagementTranslation();
  const { i18n } = useTranslation();
  const presentation = resolvePluginPresentation(
    plugin.id,
    i18n.resolvedLanguage ?? i18n.language,
    plugin.presentation,
    plugin,
  );
  const compatibility = pluginCompatibility(plugin.compatibility);
  const compatibilityText = compatibility.code === "LEGACY" ? t("compatibilityLegacy") : compatibility.compatible ? t("compatibilitySupported") : t("compatibilityUnsupported");
  const Card = getFrontendPlugin(plugin.id)?.MarketplaceCard;
  if (Card && compatibility.compatible) return <div className="space-y-2"><p role="status" className="text-xs text-text-secondary">{compatibilityText}</p><PluginBoundary key={plugin.id}><Card plugin={plugin}/></PluginBoundary></div>;
  return (
    <article className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
      <p role="status" className="text-xs text-text-secondary">{compatibilityText}</p>
      <h4 className="flex items-center gap-2 font-semibold">
        <Package size={18} aria-hidden="true" />
        {presentation.name}
      </h4>
      {presentation.description && (
        <p className="text-sm text-text-secondary">
          {presentation.description}
        </p>
      )}
      <p className="break-all font-mono text-xs text-text-secondary">
        {plugin.id}
      </p>
      <p className="text-sm text-text-secondary">
        {`${t("publishedVersion")}: ${plugin.publishedVersion ?? t("versionUnknown")}`}
      </p>
      <p className="text-sm text-amber-400">{t("nativeBuildRequired")}</p>
      <a
        href={`${plugin.repositoryUrl}/tree/main/${plugin.path}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-sm text-primary"
      >
        {t("sourceRepository")}
        <ExternalLink size={14} aria-hidden="true" />
      </a>
    </article>
  );
}
