import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
export function NodeConnectionForm({
  host,
  busy,
  canEdit,
  onSave,
}: {
  host: string | null;
  busy: boolean;
  canEdit: boolean;
  onSave: (host: string | null) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(host ?? "");
  return (
    <form
      className="space-y-4 rounded-2xl border border-primary/25 bg-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(value.trim() || null);
      }}
    >
      <h3 className="text-lg font-semibold">{t("network.connectionTitle")}</h3>
      <p className="text-sm text-text-secondary">
        {t("network.connectionHelp")}
      </p>
      <fieldset disabled={busy || !canEdit} className="space-y-4">
        <div className="flex items-center gap-1">
          <label htmlFor="node-connection-host" className="text-sm">
            {t("network.connectionHost")}
          </label>
          <InfoTip label={t("network.connectionHostInfo")}>
            {t("network.connectionHostHelp")}
          </InfoTip>
        </div>
        <PrivateField>
          <input
            id="node-connection-host"
            maxLength={253}
            placeholder="localhost"
            autoCapitalize="none"
            autoCorrect="off"
            className="block w-full rounded-xl border border-border-subtle bg-background p-3 font-mono text-sm"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </PrivateField>
        <p className="text-xs text-text-secondary">{t("network.localHelp")}</p>
        <button className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white">
          {t("network.save")}
        </button>
      </fieldset>
    </form>
  );
}
