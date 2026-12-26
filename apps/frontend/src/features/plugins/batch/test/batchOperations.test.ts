import { beforeEach, describe, expect, it, vi } from "vitest";
import { pluginsApi } from "../../api/pluginsApi";
import { nativePluginsApi } from "../../native/nativePlugins";
import { mutateBatchTarget, prepareBatchTarget } from "../api/batchOperations";
import type { PluginBatchTarget } from "../model/types";

vi.mock("../../api/pluginsApi", () => ({
  pluginsApi: {
    previewCatalogUpdate: vi.fn(),
    installFromCatalog: vi.fn(),
    updateFromCatalog: vi.fn(),
  },
}));
vi.mock("../../native/nativePlugins", () => ({
  nativePluginsApi: { install: vi.fn(), upgrade: vi.fn() },
}));
const target: PluginBatchTarget = {
  id: "example.language",
  name: "Language",
  runtime: "package",
  action: "update",
  installedVersion: "1.0.0",
  version: "2.0.0",
  sha256: "a".repeat(64),
  repositoryId: "official",
  source: "Official",
};
const preview = {
  id: target.id,
  installedVersion: "1.0.0",
  availableVersion: "2.0.0",
  sha256: target.sha256!,
  repositoryId: "official",
  expectedUpdatedAt: "2026-12-26T10:00:00.000Z",
};
describe("batch installation API contracts", () => {
  beforeEach(() => vi.resetAllMocks());
  it("pins the preview revision and sends the exact confirmed package", async () => {
    vi.mocked(pluginsApi.previewCatalogUpdate).mockResolvedValue(
      preview as Awaited<ReturnType<typeof pluginsApi.previewCatalogUpdate>>,
    );
    const row = await prepareBatchTarget(target);
    await mutateBatchTarget(row);
    expect(pluginsApi.updateFromCatalog).toHaveBeenCalledWith(target.id, {
      repositoryId: "official",
      availableVersion: "2.0.0",
      sha256: target.sha256,
      expectedUpdatedAt: preview.expectedUpdatedAt,
    });
  });
  it.each([
    { id: "other" },
    { availableVersion: "3.0.0" },
    { installedVersion: "0.9.0" },
    { sha256: "b".repeat(64) },
    { repositoryId: "community" },
  ])("rejects a changed preview before mutation: %j", async (changed) => {
    vi.mocked(pluginsApi.previewCatalogUpdate).mockResolvedValue({
      ...preview,
      ...changed,
    } as Awaited<ReturnType<typeof pluginsApi.previewCatalogUpdate>>);
    await expect(prepareBatchTarget(target)).rejects.toThrow(
      "PLUGIN_CATALOG_CHANGED",
    );
    expect(pluginsApi.updateFromCatalog).not.toHaveBeenCalled();
  });
  it("does not activate new package installations", async () => {
    await mutateBatchTarget({
      target: { ...target, action: "install", installedVersion: undefined },
      status: "pending",
    });
    expect(pluginsApi.installFromCatalog).toHaveBeenCalledWith(target.id, {
      version: "2.0.0",
      sha256: target.sha256,
      startDisabled: true,
    });
  });
  it("pins native code on install and both versions on upgrade without changing activation", async () => {
    await mutateBatchTarget({
      target: { ...target, runtime: "native", action: "install" },
      status: "pending",
    });
    expect(nativePluginsApi.install).toHaveBeenCalledWith(
      target.id,
      target.id,
      { expectedVersion: "2.0.0", startDisabled: true },
    );
    await mutateBatchTarget({
      target: { ...target, runtime: "native" },
      status: "pending",
    });
    expect(nativePluginsApi.upgrade).toHaveBeenCalledWith(
      target.id,
      target.id,
      {
        expectedVersion: "2.0.0",
        expectedInstalledVersion: "1.0.0",
      },
    );
  });
});
