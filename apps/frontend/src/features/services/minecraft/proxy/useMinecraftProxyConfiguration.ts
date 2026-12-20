import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type {
  MinecraftProxyView,
  SaveMinecraftProxyConfiguration,
} from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/app/store/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";

export function useMinecraftProxyConfiguration({
  serviceId,
  admin,
  onSaved,
}: {
  serviceId: string;
  admin: boolean;
  onSaved?: () => unknown;
}) {
  const { t } = useTranslation(),
    client = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const endpoint = `${admin ? "/admin" : ""}/services/${serviceId}/minecraft-proxy`;
  const query = useQuery({
    queryKey: ["minecraft-proxy", userId, session, serviceId, admin],
    enabled: userId !== undefined && !!serviceId,
    queryFn: async ({ signal }) =>
      (await api.get<MinecraftProxyView>(endpoint, { signal })).data,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 30000,
  });
  const [form, setForm] = useState<SaveMinecraftProxyConfiguration | null>(
      null,
    ),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [baseline, setBaseline] = useState("");
  const unsaved = useUnsavedChanges(
    !!form && !!baseline && JSON.stringify(form) !== baseline,
  );
  useEffect(() => {
    if (query.data) {
      const next: SaveMinecraftProxyConfiguration = query.data.configuration
        ? {
            expectedUpdatedAt: query.data.expectedUpdatedAt,
            version: query.data.configuration.version,
            ...(query.data.configuration.build
              ? { build: query.data.configuration.build }
              : {}),
            motd: query.data.configuration.motd,
            maxPlayers: query.data.configuration.maxPlayers,
            backends: query.data.configuration.backends,
            fallback: query.data.configuration.fallback,
          }
        : {
            expectedUpdatedAt: query.data.expectedUpdatedAt,
            version: query.data.versions[0] ?? "",
            motd: "Minecraft network",
            maxPlayers: 100,
            backends: [],
            fallback: [],
          };
      setForm(next);
      setBaseline(JSON.stringify(next));
    }
  }, [query.data]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      await api.patch(endpoint, form);
      unsaved.markSaved();
      await query.refetch();
      await client.invalidateQueries({
        queryKey: ["service-installation-readiness"],
      });
      await client.invalidateQueries({
        queryKey: ["owner-installation-readiness"],
      });
      await onSaved?.();
      setSaved(true);
    } catch (e) {
      const code = (e as { response?: { data?: { message?: unknown } } })
        .response?.data?.message;
      setError(
        typeof code === "string" && code.startsWith("PROXY_")
          ? t(`services.proxy.errors.${code}`, {
              defaultValue: t("common.error"),
            })
          : t("common.error"),
      );
    } finally {
      setSaving(false);
    }
  }
  return { query, form, setForm, saving, error, saved, save };
}
