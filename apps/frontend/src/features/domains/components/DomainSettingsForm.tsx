import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { DomainSettingsInput } from "@shared/types";

export function DomainSettingsForm({
  settings,
  busy,
  canEdit,
  onSave,
}: {
  settings: DomainSettingsInput;
  busy: boolean;
  canEdit: boolean;
  onSave: (value: DomainSettingsInput) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(settings);
  const [reserved, setReserved] = useState(
    settings.reservedPrefixes.join(", "),
  );
  return (
    <form
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          enabled: value.enabled,
          allowCustom: value.allowCustom,
          managedLimit: value.managedLimit,
          customLimit: value.customLimit,
          cooldownDays: value.cooldownDays,
          reservedPrefixes: reserved
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t("domains.settings")}</h2>
      <fieldset disabled={busy || !canEdit} className="space-y-4">
        {(["enabled", "allowCustom"] as const).map((key) => (
          <label className="flex items-center gap-3 text-sm" key={key}>
            <input
              type="checkbox"
              checked={value[key]}
              onChange={(event) =>
                setValue({ ...value, [key]: event.target.checked })
              }
            />
            {t(`domains.${key}`)}
          </label>
        ))}
        <div className="grid gap-4 md:grid-cols-3">
          {(["managedLimit", "customLimit", "cooldownDays"] as const).map(
            (key) => (
              <label className="block text-sm" key={key}>
                {t(`domains.${key}`)}
                <input
                  type="number"
                  min={key === "cooldownDays" ? 1 : 0}
                  max={key === "cooldownDays" ? 365 : 20}
                  required
                  className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
                  value={value[key]}
                  onChange={(event) =>
                    setValue({ ...value, [key]: Number(event.target.value) })
                  }
                />
              </label>
            ),
          )}
        </div>
        <label className="block text-sm">
          {t("domains.reservedPrefixes")}
          <input
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            value={reserved}
            onChange={(event) => setReserved(event.target.value)}
          />
        </label>
        <button className="rounded-xl bg-primary px-4 py-2 font-semibold text-white">
          {t("domains.save")}
        </button>
      </fieldset>
    </form>
  );
}
