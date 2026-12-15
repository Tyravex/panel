import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { DomainZone, DomainZoneInput } from "@shared/types";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";

export function DomainZoneForm({
  zone,
  initialProvider = "MANUAL",
  busy,
  onSave,
  onCancel,
}: {
  zone?: DomainZone;
  initialProvider?: DomainZoneInput["provider"];
  busy: boolean;
  onSave: (value: DomainZoneInput) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState<DomainZoneInput>(
    zone ?? {
      hostname: "",
      provider: initialProvider,
      providerZoneId: null,
      enabled: false,
      userSelectable: true,
      automatic: false,
    },
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const {
          hostname,
          provider,
          providerZoneId,
          enabled,
          userSelectable,
          automatic,
          allowedEggKeys,
        } = value;
        onSave({
          hostname,
          provider,
          providerZoneId: provider === "MANUAL" ? null : providerZoneId,
          enabled,
          userSelectable,
          automatic,
          allowedEggKeys,
        });
      }}
      className="space-y-4 rounded-2xl border border-primary/30 bg-surface p-5"
    >
      <h2 className="text-lg font-semibold">
        {t(zone ? "domains.editZone" : "domains.addZone")}
      </h2>
      <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
        <label className="block text-sm">
          {t("domains.zone")}
          <PrivateField>
            <input
              required
              maxLength={253}
              value={value.hostname}
              onChange={(event) =>
                setValue({ ...value, hostname: event.target.value })
              }
              className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </PrivateField>
        </label>
        <label className="block text-sm">
          {t("domains.provider")}
          <select
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            value={value.provider}
            onChange={(event) =>
              setValue({
                ...value,
                provider: event.target.value as DomainZoneInput["provider"],
                automatic: false,
              })
            }
          >
            <option value="MANUAL">{t("domains.manual")}</option>
            <option value="CLOUDFLARE">Cloudflare</option>
          </select>
        </label>
        {value.provider === "CLOUDFLARE" && (
          <label className="block text-sm">
            {t("domains.providerZoneId")}{" "}
            <InfoTip label={t("domains.providerZoneId")}>
              {t("domains.cloudflare.zoneHelp")}
            </InfoTip>
            <input
              required
              pattern="[a-fA-F0-9]{32}"
              className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
              value={value.providerZoneId ?? ""}
              onChange={(event) =>
                setValue({ ...value, providerZoneId: event.target.value })
              }
            />
          </label>
        )}
        {(["enabled", "userSelectable", "automatic"] as const).map((key) => (
          <label className="flex items-center gap-3 text-sm" key={key}>
            <input
              type="checkbox"
              disabled={key === "automatic" && value.provider !== "CLOUDFLARE"}
              checked={value[key]}
              onChange={(event) =>
                setValue({
                  ...value,
                  [key]: event.target.checked,
                  ...(key !== "automatic" && !event.target.checked
                    ? { automatic: false }
                    : {}),
                })
              }
            />
            {t(`domains.${key}`)}
          </label>
        ))}
        <p className="text-xs text-text-secondary md:col-span-2">
          {t("domains.automaticHelp")}
        </p>
        <div className="flex gap-3">
          <button className="rounded-xl bg-primary px-4 py-2 font-semibold text-white">
            {t("domains.save")}
          </button>
          <button type="button" className="px-4 py-2" onClick={onCancel}>
            {t("domains.cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
