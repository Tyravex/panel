import type { NativeMarketplacePlugin } from "@shared/types";
import { resolvePluginPresentation } from "@shared/types";
import { Download, ExternalLink, Eye, Settings2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Modal } from "@/shared/ui/dialog/Modal";
import { pluginCompatibility } from "../sdk/compatibility";
import { getBundledFrontendPlugin } from "../sdk/registry";
import { PluginBoundary } from "../sdk/PluginBoundary";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { useMarketplaceInventory } from "../marketplace/useMarketplaceInventory";
import {
  marketplaceState,
  publicationState,
} from "../marketplace/marketplaceState";
import { newerNativeVersion } from "../native/nativePluginVersions";
import { NativePluginLifecycleModal } from "../native/NativePluginLifecycleModal";
import {
  MarketplacePluginCard,
  marketplaceButton,
  marketplacePrimaryButton,
} from "./MarketplacePluginCard";

export function NativeMarketplacePluginCard({
  plugin,
  publicationVerified = true,
  refreshKey = 0,
}: {
  plugin: NativeMarketplacePlugin;
  publicationVerified?: boolean;
  refreshKey?: number;
}) {
  const { t } = usePluginManagementTranslation();
  const { t: translate, i18n } = useTranslation();
  const inventory = useMarketplaceInventory("native", refreshKey);
  const definition = getBundledFrontendPlugin(plugin.id);
  const host = inventory.native.data?.find(
    (entry) => entry.manifest.id === plugin.id,
  );
  const installed = host?.installed;
  const availableVersion =
    host?.manifest.version ?? plugin.compiledVersion ?? null;
  const frontendCompatibility = pluginCompatibility(
    host?.manifest.compatibility ??
      definition?.manifest.compatibility ??
      plugin.compatibility,
  );
  const compatibility =
    host?.compatibilityStatus?.compatible === false
      ? host.compatibilityStatus
      : frontendCompatibility;
  const presentation = resolvePluginPresentation(
    plugin.id,
    i18n.resolvedLanguage ?? i18n.language,
    host?.manifest.presentation ??
      definition?.manifest.presentation ??
      plugin.presentation,
    plugin,
  );
  const publication = publicationState(
    plugin.publishedVersion,
    publicationVerified,
  );
  // Both applications must expose the same compiled native version before offering a lifecycle action.
  const available =
    !!host &&
    !!definition &&
    host.manifest.version === definition.manifest.version;
  const state = marketplaceState({
    known: inventory.canRead && inventory.native.isSuccess,
    available,
    compatible: compatibility.compatible,
    version: availableVersion,
    installed,
  });
  const [dialog, setDialog] = useState<
    "install" | "upgrade" | "preview" | null
  >(null);
  const newBuild = newerNativeVersion(
    plugin.publishedVersion,
    availableVersion ?? "",
  );
  const source = plugin.repositoryUrl.startsWith("https://")
    ? plugin.repositoryUrl + "/tree/main/" + plugin.path
    : null;
  const preview = compatibility.compatible && inventory.canRead && definition;
  return (
    <>
      <MarketplacePluginCard
        id={plugin.id}
        name={presentation.name}
        description={presentation.description}
        type={plugin.type}
        version={availableVersion ?? plugin.publishedVersion}
        official
        state={state}
        compatibility={{
          compatible: compatibility.compatible,
          legacy: compatibility.code === "LEGACY",
          description: t(
            compatibility.code === "LEGACY"
              ? "compatibilityLegacy"
              : compatibility.compatible
                ? "compatibilitySupported"
                : "compatibilityUnsupported",
          ),
        }}
        note={
          inventory.native.isError
            ? t("marketplaceInventoryUnavailable")
            : state === "unavailable"
              ? t("nativeBuildRequired")
              : newBuild
                ? t("marketplaceNewBuild")
                : undefined
        }
        details={
          <>
            <p>
              {t("marketplacePublication")}:{" "}
              {t(`marketplacePublication_${publication}`)}
            </p>
            <p>
              {t("publishedVersion")}:{" "}
              {plugin.publishedVersion ?? t("versionUnknown")}
            </p>
            <p>
              {t("marketplaceCompiledVersion")}:{" "}
              {availableVersion ?? t("versionUnknown")}
            </p>
            <p>
              {t("marketplaceInstalledVersion")}:{" "}
              {installed?.version ??
                (inventory.native.isSuccess
                  ? t("marketplaceNotInstalled")
                  : t("versionUnknown"))}
            </p>
            <p>{t("nativeHelp")}</p>
            {source && (
              <a
                className="inline-flex items-center gap-1 text-primary"
                href={source}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("sourceRepository")}
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </>
        }
      >
        {state === "available" && inventory.canManage && (
          <button
            className={marketplacePrimaryButton}
            type="button"
            onClick={() => setDialog("install")}
          >
            <Download size={14} aria-hidden="true" />
            {t("marketplaceInstall")}
          </button>
        )}
        {state === "update" && inventory.canManage && (
          <button
            className={marketplacePrimaryButton}
            type="button"
            onClick={() => setDialog("upgrade")}
          >
            <Download size={14} aria-hidden="true" />
            {t("upgrade")}
          </button>
        )}
        {installed && (
          <Link
            className={marketplaceButton}
            to={"/admin/plugins/" + encodeURIComponent(plugin.id)}
          >
            <Settings2 size={14} aria-hidden="true" />
            {t("manage")}
          </Link>
        )}
        {preview &&
          (definition.previewLink ? (
            <Link
              className={marketplaceButton}
              to={definition.previewLink.href}
            >
              <Eye size={14} aria-hidden="true" />
              {t("preview")}
            </Link>
          ) : definition.Preview ? (
            <button
              className={marketplaceButton}
              type="button"
              onClick={() => setDialog("preview")}
            >
              <Eye size={14} aria-hidden="true" />
              {t("preview")}
            </button>
          ) : null)}
        {!installed && state !== "available" && state !== "update" && (
          <span className="text-[11px] text-text-secondary">
            {t(
              state === "unknown"
                ? "marketplaceInventoryPending"
                : "marketplaceInstallationUnavailable",
            )}
          </span>
        )}
      </MarketplacePluginCard>
      {(dialog === "install" || dialog === "upgrade") && available && (
        <NativePluginLifecycleModal
          plugin={{
            id: plugin.id,
            version: availableVersion!,
            status: installed?.status,
            name: presentation.name,
            description: presentation.description,
            presentation: host?.manifest.presentation ?? plugin.presentation,
          }}
          action={dialog}
          onClose={() => setDialog(null)}
          onChanged={() => {
            void inventory.native.refetch();
          }}
        />
      )}
      {dialog === "preview" && preview && definition.Preview && (
        <Modal
          open
          onClose={() => setDialog(null)}
          title={definition.previewTitle?.(translate) ?? presentation.name}
        >
          <PluginBoundary>
            <definition.Preview />
          </PluginBoundary>
        </Modal>
      )}
    </>
  );
}
