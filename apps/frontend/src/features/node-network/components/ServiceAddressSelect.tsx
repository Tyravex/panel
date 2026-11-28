import { useTranslation } from "react-i18next";
import type { ServiceAddressOption } from "@shared/types";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";

export function ServiceAddressSelect({
  value,
  addresses,
  onChange,
}: {
  value: string;
  addresses: ServiceAddressOption[];
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation(),
    hidden = usePrivateValue();
  const hasDefault = addresses.some(
    (address) => address.isDefault && address.isEnabled,
  );
  return (
    <label className="block space-y-2 text-sm">
      <span>{t("network.addresses.choose")}</span>
      <select
        value={value}
        required={addresses.length > 0 && !hasDefault}
        onChange={(event) => onChange(event.target.value)}
        className="block w-full rounded-xl border border-border-subtle bg-surface p-3"
      >
        <option value="" disabled={addresses.length > 0 && !hasDefault}>
          {t(
            hasDefault || !addresses.length
              ? "network.addresses.useDefault"
              : "network.addresses.choose",
          )}
        </option>
        {addresses.map((address) => (
          <option
            key={address.id}
            value={address.id}
            disabled={!address.isEnabled && address.id !== value}
          >
            {address.name} ·{" "}
            {hidden ? t("Navbar.Privacy.hiddenAddress") : address.host}
            {address.isDefault
              ? ` · ${t("network.addresses.defaultBadge")}`
              : ""}
            {!address.isEnabled ? ` · ${t("network.disabled")}` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
