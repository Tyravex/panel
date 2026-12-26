import { useTranslation } from "react-i18next";
import type {
  MarketplacePlugin,
  MarketplaceRepository,
  NativeMarketplaceCatalog,
  PluginRecord,
} from "@shared/types";
import { useMarketplaceInventory } from "../marketplace/useMarketplaceInventory";
import { usePluginCatalogUpdates } from "../updates/catalog/usePluginCatalogUpdates";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import {
  installedPackageTargets,
  nativeBatchTargets,
  packageBatchTargets,
} from "./model/targets";

export function useMarketplaceBatchTargets(
  plugins: MarketplacePlugin[],
  catalog: NativeMarketplaceCatalog | undefined,
  repository: MarketplaceRepository,
  refreshKey: number,
) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const native = useMarketplaceInventory("native", refreshKey);
  const packages = useMarketplaceInventory("package", refreshKey);
  if (repository.status !== "ENABLED") return [];
  return [
    ...(native.native.isSuccess
      ? nativeBatchTargets(
          native.native.data ?? [],
          language,
          repository.name,
          new Set(catalog?.plugins.map((item) => item.id) ?? []),
          true,
        )
      : []),
    ...(packages.packages.isSuccess
      ? packageBatchTargets(
          plugins,
          packages.packages.data ?? [],
          language,
          repository,
        )
      : []),
  ];
}
export function useInstalledBatchTargets(plugins: PluginRecord[]) {
  const { i18n } = useTranslation();
  const { t } = usePluginManagementTranslation();
  const native = useMarketplaceInventory("native");
  const packages = usePluginCatalogUpdates();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return [
    ...(native.native.isSuccess
      ? nativeBatchTargets(
          native.native.data ?? [],
          language,
          t("batchSourceNative"),
          new Set([
            ...plugins.map((item) => item.id),
            ...(native.native.data ?? [])
              .filter((item) => !item.installed)
              .map((item) => item.manifest.id),
          ]),
          true,
        )
      : []),
    ...installedPackageTargets(
      plugins,
      packages.isSuccess ? (packages.data?.updates ?? []) : [],
      language,
    ),
  ];
}
