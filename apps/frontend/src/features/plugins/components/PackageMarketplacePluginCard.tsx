import {
  resolvePluginPresentation,
  type MarketplacePlugin,
} from "@shared/types";
import { Download, FileArchive, Settings2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { useMarketplaceInventory } from "../marketplace/useMarketplaceInventory";
import { marketplaceState } from "../marketplace/marketplaceState";
import { pluginCompatibility } from "../sdk/compatibility";
import { usePluginUpdated } from "../updates/usePluginUpdated";
import { PluginInstallModal } from "./PluginInstallModal";
import { CatalogPluginInstallModal } from "../marketplace/install/CatalogPluginInstallModal";
import {
  MarketplacePluginCard,
  marketplaceButton,
} from "./MarketplacePluginCard";

export function PackageMarketplacePluginCard({
  plugin,
  official,
  refreshKey = 0,
}: {
  plugin: MarketplacePlugin;
  official: boolean;
  refreshKey?: number;
}) {
  const { i18n } = useTranslation();
  const { t } = usePluginManagementTranslation();
  const client = useQueryClient();
  const inventory = useMarketplaceInventory("package", refreshKey);
  const installed = inventory.packages.data?.find(
    (entry) => entry.id === plugin.id,
  );
  const compatibility = pluginCompatibility(plugin.compatibility);
  const state = marketplaceState({
    known: inventory.canRead && inventory.packages.isSuccess,
    verificationFailed: inventory.packages.isError,
    available: true,
    compatible: compatibility.compatible,
    installed,
    version: plugin.version,
  });
  const presentation = resolvePluginPresentation(
    plugin.id,
    i18n.resolvedLanguage ?? i18n.language,
    plugin.presentation,
    plugin,
  );
  const [installOpen, setInstallOpen] = useState(false);
  const directInstall = official && ["language", "theme"].includes(plugin.type);
  const installedChanged = usePluginUpdated(() => {
    void client.invalidateQueries({ queryKey: ["installed-plugins"] });
    void client.invalidateQueries({ queryKey: ["themes"] });
  });
  return (
    <>
      <MarketplacePluginCard
        id={plugin.id}
        name={presentation.name}
        description={presentation.description}
        type={plugin.type}
        version={plugin.version}
        official={official}
        state={state}
        compatibility={{
          result: compatibility,
          declaration: plugin.compatibility,
        }}
        note={
          inventory.packages.isError
            ? t("marketplaceInventoryUnavailable")
            : undefined
        }
        details={
          <>
            <p>
              {t("publishedVersion")}: {plugin.version}
            </p>
            <p>
              {t("marketplaceInstalledVersion")}:{" "}
              {installed?.version ??
                (inventory.packages.isSuccess
                  ? t("marketplaceNotInstalled")
                  : t("versionUnknown"))}
            </p>
            <p className="break-all font-mono text-[11px]">
              SHA-256: {plugin.sha256}
            </p>
            <p>
              {t(
                directInstall ? "catalogInstallHelp" : "marketplacePackageHelp",
              )}
            </p>
          </>
        }
      >
        {inventory.packages.isError && (
          <button
            type="button"
            className={marketplaceButton}
            onClick={() => void inventory.packages.refetch()}
          >
            {t("marketplaceRetry")}
          </button>
        )}
        {installed ? (
          <Link
            className={marketplaceButton}
            to={`/admin/plugins/${encodeURIComponent(plugin.id)}`}
          >
            <Settings2 size={14} aria-hidden="true" />
            {t(state === "update" ? "marketplaceReviewUpdate" : "manage")}
          </Link>
        ) : (
          <>
            {!directInstall &&
              compatibility.compatible &&
              plugin.downloadUrl.startsWith("https://") && (
                <a
                  href={plugin.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={marketplaceButton}
                >
                  <Download size={14} aria-hidden="true" />
                  {t("marketplaceDownload")}
                </a>
              )}
            {state === "available" && inventory.canManage && (
              <button
                type="button"
                className={`${marketplaceButton} ${directInstall ? "bg-primary text-white" : ""}`}
                onClick={() => setInstallOpen(true)}
              >
                <FileArchive size={14} aria-hidden="true" />
                {t(
                  directInstall
                    ? "marketplaceInstall"
                    : "marketplaceInstallFile",
                )}
              </button>
            )}
          </>
        )}
      </MarketplacePluginCard>
      {directInstall ? (
        installOpen && (
          <CatalogPluginInstallModal
            key={`${plugin.id}:${plugin.version}:${plugin.sha256}`}
            plugin={plugin}
            onClose={() => setInstallOpen(false)}
            onInstalled={installedChanged}
          />
        )
      ) : (
        <PluginInstallModal
          open={installOpen}
          onClose={() => setInstallOpen(false)}
          onInstalled={installedChanged}
        />
      )}
    </>
  );
}
