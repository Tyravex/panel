import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { AddServiceDomain, ServiceDomainsView } from "@shared/types";
import { PrivateField, PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";

export function AddDomainForm({
  data,
  busy,
  kind: lockedKind,
  title,
  onAdd,
}: {
  data: ServiceDomainsView;
  busy: boolean;
  kind?: "MANAGED" | "CUSTOM";
  title?: string;
  onAdd: (input: AddServiceDomain) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const privateAddresses = usePrivateValue();
  const [kind, setKind] = useState<"MANAGED" | "CUSTOM">(
    lockedKind ?? "MANAGED",
  );
  const [zoneId, setZone] = useState("");
  const [name, setName] = useState("");
  const [alias, setAlias] = useState("");
  const count = data.domains.filter(
    (domain) => domain.kind === kind && domain.status !== "RELEASED",
  ).length;
  const limit = kind === "MANAGED" ? data.limits.managed : data.limits.custom;
  const available =
    data.enabled &&
    count < limit &&
    (kind === "MANAGED" ? data.zones.length > 0 : data.allowCustom);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (
      await onAdd(
        kind === "MANAGED"
          ? { kind, zoneId: zoneId || data.zones[0]?.id, prefix: name, alias }
          : { kind, hostname: name, alias },
      )
    ) {
      setName("");
      setAlias("");
    }
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
    >
      <h2 className="text-lg font-semibold">{title ?? t("domains.add")}</h2>
      <fieldset disabled={busy} className="space-y-4">
        <label className="block text-sm">
          {t("domains.addressType")}
          <select
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            value={kind}
            disabled={!!lockedKind}
            onChange={(event) => {
              setKind(event.target.value as typeof kind);
              setName("");
            }}
          >
            <option value="MANAGED">{t("domains.managed")}</option>
            <option value="CUSTOM" disabled={!data.allowCustom}>
              {t("domains.custom")}
            </option>
          </select>
        </label>
        <p className="text-xs text-text-secondary">
          {t("domains.quota", { count, limit })}
        </p>
        {kind === "MANAGED" && (
          <label className="block text-sm">
            {t("domains.zone")}
            <select
              required
              className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
              value={zoneId || data.zones[0]?.id || ""}
              onChange={(event) => setZone(event.target.value)}
            >
              {!data.zones.length && (
                <option value="">{t("domains.noZones")}</option>
              )}
              {data.zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {privateAddresses
                    ? t("Navbar.Privacy.hiddenAddress")
                    : zone.hostname}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-sm">
          {t(kind === "MANAGED" ? "domains.prefix" : "domains.hostname")}
          <PrivateField>
            <input
              required
              maxLength={kind === "MANAGED" ? 32 : 253}
              pattern={
                kind === "MANAGED" ? "[a-z0-9]([a-z0-9-]*[a-z0-9])?" : undefined
              }
              autoCapitalize="none"
              autoCorrect="off"
              className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
              value={name}
              onChange={(event) => setName(event.target.value.toLowerCase())}
            />
          </PrivateField>
        </label>
        <label className="block text-sm">
          {t("domains.alias")}
          <input
            maxLength={80}
            className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
            value={alias}
            onChange={(event) => setAlias(event.target.value)}
          />
        </label>
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-4">
          <p className="mb-2 text-xs text-text-secondary">
            {t("domains.ui.preview")}
          </p>
          <code className="break-all text-sm">
            <PrivateValue
              value={
                kind === "MANAGED"
                  ? `${name || "play"}.${data.zones.find((zone) => zone.id === (zoneId || data.zones[0]?.id))?.hostname ?? "example.net"}`
                  : name || "play.example.net"
              }
            />
          </code>
          <p className="mt-2 text-xs text-text-secondary">
            {t(
              kind === "CUSTOM" ? "domains.customHelp" : "domains.managedHelp",
            )}
          </p>
        </div>
        <button
          disabled={!available}
          className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {title ?? t("domains.add")}
        </button>
      </fieldset>
    </form>
  );
}
