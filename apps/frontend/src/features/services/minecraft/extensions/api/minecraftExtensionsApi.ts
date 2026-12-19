import { api } from "@/shared/api/client";
import type {
  MinecraftExtensionCatalog,
  MinecraftExtensionKind,
  MinecraftExtensionManagerView,
  MinecraftExtensionPlan,
  MinecraftExtensionSort,
  MinecraftExtensionVersion,
} from "@shared/types";

export function minecraftExtensionsApi(id: string, admin: boolean) {
  const base = `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/minecraft-extensions`;
  return {
    view: async (signal?: AbortSignal) =>
      (
        await api.get<MinecraftExtensionManagerView>(base, {
          signal,
          timeout: 45000,
        })
      ).data,
    search: async (
      params: {
        q: string;
        kind: MinecraftExtensionKind;
        offset: number;
        sort: MinecraftExtensionSort;
      },
      signal?: AbortSignal,
    ) =>
      (
        await api.get<MinecraftExtensionCatalog>(`${base}/search`, {
          params,
          signal,
        })
      ).data,
    versions: async (projectId: string, signal?: AbortSignal) =>
      (
        await api.get<MinecraftExtensionVersion[]>(
          `${base}/projects/${encodeURIComponent(projectId)}/versions`,
          { signal },
        )
      ).data,
    prepare: async (projectId: string, versionId?: string) =>
      (
        await api.post<MinecraftExtensionPlan>(
          `${base}/plan`,
          { projectId, versionId },
          { timeout: 120000 },
        )
      ).data,
    manage: async (action: "REMOVE" | "ENABLE" | "DISABLE", target: string) =>
      (
        await api.post<MinecraftExtensionPlan>(`${base}/management-plan`, {
          action,
          target,
        })
      ).data,
    apply: async (planId: string, confirmation: string) =>
      (
        await api.post<{ backupId?: string }>(
          `${base}/apply`,
          { planId, confirmation },
          { timeout: 180000 },
        )
      ).data,
  };
}
