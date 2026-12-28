import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ResourcePreset } from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";

export function ServiceResourcePresetPicker({
  onApply,
  disabled,
}: {
  onApply: (preset: ResourcePreset) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const canRead = useAuthStore((state) =>
    state.user?.permissions?.includes("service:read:any"),
  );
  const [presets, setPresets] = useState<ResourcePreset[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    void api
      .get<ResourcePreset[]>("/admin/service-resource-presets", {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setPresets(data);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [canRead, userId]);
  if (!canRead) return null;
  if (error)
    return (
      <p className="text-sm text-status-warning md:col-span-2">
        {t("adminSettings.resourcePresets.loadError")}
      </p>
    );
  if (!presets.length) return null;
  return (
    <label className="space-y-2 md:col-span-2">
      <span>{t("adminSettings.resourcePresets.choose")}</span>
      <select
        disabled={disabled}
        value=""
        className="w-full rounded-xl border border-border-subtle bg-surface px-4 py-3"
        onChange={(event) => {
          const preset = presets.find(
            (entry) => entry.id === event.target.value,
          );
          if (preset) onApply(preset);
        }}
      >
        <option value="">
          {t("adminSettings.resourcePresets.chooseHelp")}
        </option>
        {presets.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.name} · RAM {preset.memoryMb} MiB · CPU {preset.cpuPercent}%
            · {preset.diskMb} MiB
          </option>
        ))}
      </select>
    </label>
  );
}
