import { useTranslation } from "react-i18next";
import {
  addressKinds,
  parseAddressFilter,
  type AddressFilter,
} from "../config/addressOptions";

export function NetworkAddressFilter({
  value,
  onChange,
}: {
  value: AddressFilter;
  onChange: (value: AddressFilter) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="space-y-2 text-sm">
      <span>{t("network.admin.addressType")}</span>
      <select
        value={value}
        onChange={(event) => onChange(parseAddressFilter(event.target.value))}
        className="block w-full rounded-xl border border-border-subtle bg-background p-3"
      >
        <option value="all">{t("network.admin.allAddressTypes")}</option>
        {addressKinds.map((kind) => (
          <option key={kind} value={kind}>
            {t(`network.admin.addressKind.${kind}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
