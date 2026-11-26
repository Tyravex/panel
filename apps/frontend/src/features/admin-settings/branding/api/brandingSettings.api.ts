import type {
  PanelBranding,
  PanelBrandingAssetKind,
  UpdatePanelBranding,
} from "@shared/types";
import { api } from "@/shared/api/client";

export const brandingSettingsApi = {
  async get(signal?: AbortSignal): Promise<PanelBranding> {
    return (await api.get<PanelBranding>("/admin/branding", { signal })).data;
  },
  async upload(kind: PanelBrandingAssetKind, file: File): Promise<string> {
    return (
      await api.post<{ hash: string }>(`/admin/branding/assets/${kind}`, file, {
        headers: { "Content-Type": file.type },
      })
    ).data.hash;
  },
  async save(value: UpdatePanelBranding): Promise<PanelBranding> {
    return (await api.patch<PanelBranding>("/admin/branding", value)).data;
  },
};
