import type { ResourcePreset } from "@shared/types";
import { useTranslation } from "react-i18next";

export function ResourcePresetsEditor({
  value,
  disabled,
  onChange,
}: {
  value: ResourcePreset[];
  disabled: boolean;
  onChange: (value: ResourcePreset[]) => void;
}) {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<ResourcePreset>) =>
    onChange(
      value.map((preset, at) =>
        at === index ? { ...preset, ...patch } : preset,
      ),
    );
  return (
    <fieldset disabled={disabled} className="space-y-4">
      <p className="text-sm text-text-secondary">
        {t("adminSettings.resourcePresets.help")}
      </p>
      {value.map((preset, index) => (
        <section
          key={preset.id}
          className="grid gap-4 rounded-xl border border-border-subtle p-4 sm:grid-cols-2"
        >
          <label className="space-y-2 text-sm">
            <span>{t("adminSettings.resourcePresets.name")}</span>
            <input
              required
              maxLength={80}
              className="w-full rounded-lg border border-border-subtle bg-background p-3"
              value={preset.name}
              onChange={(event) => update(index, { name: event.target.value })}
            />
          </label>
          {(["memoryMb", "cpuPercent", "diskMb"] as const).map((field) => (
            <label key={field} className="space-y-2 text-sm">
              <span>{t(`adminServices.resources.${field}`)}</span>
              <input
                type="number"
                required
                min={1}
                max={
                  field === "cpuPercent"
                    ? 100
                    : field === "memoryMb"
                      ? 1048576
                      : 10485760
                }
                step={1}
                className="w-full rounded-lg border border-border-subtle bg-background p-3"
                value={preset[field]}
                onChange={(event) =>
                  update(index, { [field]: Number(event.target.value) })
                }
              />
            </label>
          ))}
          <button
            type="button"
            className="justify-self-start rounded-lg border border-status-danger/30 px-4 py-2 text-sm text-status-danger"
            onClick={() => onChange(value.filter((_, at) => at !== index))}
          >
            {t("adminSettings.resourcePresets.remove", { name: preset.name })}
          </button>
        </section>
      ))}
      <button
        type="button"
        disabled={value.length >= 50}
        className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm text-primary disabled:opacity-40"
        onClick={() =>
          onChange([
            ...value,
            {
              id: crypto.randomUUID(),
              name: "",
              memoryMb: 512,
              cpuPercent: 10,
              diskMb: 1024,
            },
          ])
        }
      >
        {t("adminSettings.resourcePresets.add")}
      </button>
    </fieldset>
  );
}
