import type {
  PanelBranding,
  PanelBrandingAssetKind,
  UpdatePanelBranding,
  PanelBrandingHistoryPage,
  PanelBrandingStorageOverview,
  PanelBrandingCleanupResult,
} from "@shared/types";
import { api } from "@/shared/api/client";

export const brandingSettingsApi = {
  async history(
    cursor?: string,
    signal?: AbortSignal,
  ): Promise<PanelBrandingHistoryPage> {
    return (
      await api.get<PanelBrandingHistoryPage>("/admin/branding/history", {
        params: { cursor, limit: 30 },
        signal,
      })
    ).data;
  },
  async restore(
    id: string,
    expectedUpdatedAt: string | null,
    signal?: AbortSignal,
  ): Promise<PanelBranding> {
    return (
      await api.post<PanelBranding>(
        `/admin/branding/history/${encodeURIComponent(id)}/restore`,
        { expectedUpdatedAt },
        { signal },
      )
    ).data;
  },
  async storage(signal?: AbortSignal): Promise<PanelBrandingStorageOverview> {
    return (
      await api.get<PanelBrandingStorageOverview>("/admin/branding/storage", {
        signal,
      })
    ).data;
  },
  async cleanup(signal?: AbortSignal): Promise<PanelBrandingCleanupResult> {
    return (
      await api.post<PanelBrandingCleanupResult>(
        "/admin/branding/storage/cleanup",
        {},
        { signal },
      )
    ).data;
  },
  async get(signal?: AbortSignal): Promise<PanelBranding> {
    return (await api.get<PanelBranding>("/admin/branding", { signal })).data;
  },
  async upload(
    kind: PanelBrandingAssetKind,
    file: File,
    signal?: AbortSignal,
  ): Promise<string> {
    return (
      await api.post<{ hash: string }>(`/admin/branding/assets/${kind}`, file, {
        headers: { "Content-Type": file.type },
        signal,
      })
    ).data.hash;
  },
  async save(
    value: UpdatePanelBranding,
    signal?: AbortSignal,
  ): Promise<PanelBranding> {
    return (
      await api.patch<PanelBranding>("/admin/branding", value, { signal })
    ).data;
  },
};
