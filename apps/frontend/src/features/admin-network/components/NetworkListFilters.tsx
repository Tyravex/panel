import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { NetworkNodePicker } from "./NetworkNodePicker";

export function NetworkListFilters({
  values,
  change,
  ports = false,
  children,
}: {
  values: Record<string, string>;
  change: (key: string, value: string) => void;
  ports?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid items-end gap-4 rounded-2xl border border-border-subtle bg-surface p-4 md:grid-cols-3">
      <label className="space-y-2 text-sm">
        <span>{t("network.admin.search")}</span>
        <input
          type="search"
          maxLength={100}
          value={values.search ?? ""}
          onChange={(event) => change("search", event.target.value)}
          className="block w-full rounded-xl border border-border-subtle bg-background p-3"
        />
      </label>
      <NetworkNodePicker
        value={values.nodeId ?? ""}
        onChange={(value) => change("nodeId", value)}
      />
      {ports && (
        <label className="space-y-2 text-sm">
          <span>{t("network.protocol")}</span>
          <select
            value={values.protocol ?? ""}
            onChange={(event) => change("protocol", event.target.value)}
            className="block w-full rounded-xl border border-border-subtle bg-background p-3"
          >
            <option value="">{t("network.admin.allProtocols")}</option>
            <option value="tcp">TCP</option>
            <option value="udp">UDP</option>
          </select>
        </label>
      )}
      {children}
    </div>
  );
}
