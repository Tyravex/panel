import { api } from "@/shared/api/client";
import type { MarketplaceUpdatesResponse, PluginCatalogUpdatePreview, PluginCatalogUpdateInput, PluginUpdatePreview, PluginPresentation } from "@shared/types";

export type PluginType =
  | "LANGUAGE"
  | "THEME"
  | "INTEGRATION"
  | "BILLING"
  | "NOTIFICATION"
  | "OTHER";

export type PluginStatus =
  | "INSTALLED"
  | "DISABLED"
  | "INSTALLING"
  | "UPDATING"
  | "UNINSTALLING"
  | "FAILED";

export interface PluginRecord {
  name?: string;
  description?: string;
  presentation?: PluginPresentation;
  id: string;
  type: PluginType;
  version: string;
  status: PluginStatus;
  sourceRepository: string | null;
  installedAt: string;
  updatedAt: string;
}

export interface PluginInstallResult {
  presentation?: PluginPresentation;
  id: string;
  type: "LANGUAGE";
  version: string;
  status: "INSTALLED";
}

export interface PluginUninstallResult {
  id: string;
  removed: boolean;
  cleanupPending: boolean;
}

export const pluginsApi = {
  async catalogUpdates(
    signal?: AbortSignal,
  ): Promise<MarketplaceUpdatesResponse> {
    return (
      await api.get("/admin/plugins/updates/catalog", {
        signal,
        timeout: 60_000,
      })
    ).data;
  },
  async previewCatalogUpdate(
    id: string,
    repositoryId: string,
  ): Promise<PluginCatalogUpdatePreview> {
    return (
      await api.post(
        `/admin/plugins/${encodeURIComponent(id)}/catalog-update-preview`,
        { repositoryId },
        { timeout: 60_000 },
      )
    ).data;
  },
  async updateFromCatalog(
    id: string,
    input: PluginCatalogUpdateInput,
  ): Promise<{
    id: string;
    version: string;
    previousVersion: string;
    status: string;
  }> {
    return (
      await api.post(
        `/admin/plugins/${encodeURIComponent(id)}/catalog-update`,
        input,
        { timeout: 60_000 },
      )
    ).data;
  },
  async previewUpdate(id: string, file: File): Promise<PluginUpdatePreview> {
    return (
      await api.post(
        `/admin/plugins/${encodeURIComponent(id)}/update-preview`,
        file,
        { headers: { "Content-Type": "application/zip" } },
      )
    ).data;
  },
  async updatePackage(
    id: string,
    file: File,
    preview: PluginUpdatePreview,
  ): Promise<{
    id: string;
    version: string;
    previousVersion: string;
    status: PluginStatus;
  }> {
    return (
      await api.post(`/admin/plugins/${encodeURIComponent(id)}/update`, file, {
        headers: {
          "Content-Type": "application/zip",
          "X-Plugin-Revision": preview.expectedUpdatedAt,
          "X-Plugin-Package-SHA256": preview.sha256,
        },
      })
    ).data;
  },
  async list(signal?: AbortSignal): Promise<PluginRecord[]> {
    const response = await api.get<PluginRecord[]>("/admin/plugins", {
      signal,
    });

    return response.data;
  },

  async getById(id: string, signal?: AbortSignal): Promise<PluginRecord> {
    const response = await api.get<PluginRecord>(
      `/admin/plugins/${encodeURIComponent(id)}`,
      { signal },
    );

    return response.data;
  },

  async install(file: File): Promise<PluginInstallResult> {
    const response = await api.post<PluginInstallResult>(
      "/admin/plugins/install",
      file,
      {
        headers: {
          "Content-Type": "application/zip",
        },
      },
    );

    return response.data;
  },

  async enable(id: string): Promise<PluginRecord> {
    const response = await api.post<PluginRecord>(
      `/admin/plugins/${encodeURIComponent(id)}/enable`,
    );

    return response.data;
  },

  async disable(id: string): Promise<PluginRecord> {
    const response = await api.post<PluginRecord>(
      `/admin/plugins/${encodeURIComponent(id)}/disable`,
    );

    return response.data;
  },

  async uninstall(
    id: string,
    confirmId: string,
  ): Promise<PluginUninstallResult> {
    const response = await api.delete<PluginUninstallResult>(
      `/admin/plugins/${encodeURIComponent(id)}`,
      {
        data: {
          confirmId,
        },
      },
    );

    return response.data;
  },
};
