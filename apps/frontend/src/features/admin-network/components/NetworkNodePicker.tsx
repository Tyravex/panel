import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNetworkNodes } from "../hooks/useNetworkLists";

export function NetworkNodePicker({
  value,
  onChange,
  required = false,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [search, setSearch] = useState("");
  const query = useNetworkNodes({ search });
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm">
        {t("network.admin.node")}
      </label>
      <input
        aria-label={t("network.admin.searchNodes")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        maxLength={100}
        placeholder={t("network.admin.searchNodes")}
        className="w-full rounded-xl border border-border-subtle bg-background p-3 text-sm"
        disabled={disabled}
      />
      <select
        id={id}
        value={value}
        required={required}
        disabled={disabled || query.isFetching}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-border-subtle bg-background p-3 text-sm"
      >
        <option value="">
          {t(required ? "network.chooseServiceNode" : "network.admin.allNodes")}
        </option>
        {value && !query.data?.items.some((node) => node.id === value) && (
          <option value={value}>{value}</option>
        )}
        {query.data?.items.map((node) => (
          <option key={node.id} value={node.id}>
            {node.name}
          </option>
        ))}
      </select>
      {query.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {t("network.failed")}
        </p>
      )}
    </div>
  );
}
