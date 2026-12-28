import { pluginsApi } from "../../api/pluginsApi";
import { nativePluginsApi } from "../../native/nativePlugins";
import type { PluginBatchRow, PluginBatchTarget } from "../model/types";

export async function prepareBatchTarget(
  target: PluginBatchTarget,
  signal?: AbortSignal,
): Promise<PluginBatchRow> {
  if (target.runtime === "package" && target.action === "update") {
    const preview = await pluginsApi.previewCatalogUpdate(
      target.id,
      target.repositoryId!,
      signal,
    );
    if (
      preview.id !== target.id ||
      preview.availableVersion !== target.version ||
      preview.installedVersion !== target.installedVersion ||
      preview.sha256.toLowerCase() !== target.sha256 ||
      preview.repositoryId !== target.repositoryId
    )
      throw Error("PLUGIN_CATALOG_CHANGED");
    return {
      target,
      status: "pending",
      expectedUpdatedAt: preview.expectedUpdatedAt,
    };
  }
  return { target, status: "pending" };
}
export async function batchTargetState(
  target: PluginBatchTarget,
  signal?: AbortSignal,
) {
  if (target.runtime === "native") {
    const catalog = await nativePluginsApi.catalog({ signal });
    const entry = catalog.find((item) => item.manifest.id === target.id);
    if (
      !entry ||
      entry.manifest.version !== target.version ||
      entry.compatibilityStatus?.compatible === false
    )
      throw Error("PLUGIN_CATALOG_CHANGED");
    return entry.installed;
  }
  return (await pluginsApi.list(signal)).find((item) => item.id === target.id);
}
export function targetCompleted(
  target: PluginBatchTarget,
  state: Awaited<ReturnType<typeof batchTargetState>>,
) {
  return (
    state?.version === target.version &&
    ["INSTALLED", "DISABLED"].includes(state.status)
  );
}
export async function mutateBatchTarget(row: PluginBatchRow) {
  const { target } = row;
  if (target.runtime === "native") {
    return target.action === "install"
      ? nativePluginsApi.install(target.id, target.id, {
          expectedVersion: target.version,
          startDisabled: true,
        })
      : nativePluginsApi.upgrade(target.id, target.id, {
          expectedVersion: target.version,
          expectedInstalledVersion: target.installedVersion,
        });
  }
  if (target.action === "install")
    return pluginsApi.installFromCatalog(target.id, {
      version: target.version,
      sha256: target.sha256!,
      startDisabled: true,
    });
  return pluginsApi.updateFromCatalog(target.id, {
    repositoryId: target.repositoryId!,
    availableVersion: target.version,
    sha256: target.sha256!,
    expectedUpdatedAt: row.expectedUpdatedAt!,
  });
}
