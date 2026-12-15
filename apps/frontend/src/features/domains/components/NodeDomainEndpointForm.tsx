import { useId, useState } from "react";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useTranslation } from "react-i18next";
import type { NodeDomainEndpointInput } from "@shared/types";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";

export function NodeDomainEndpointForm({
  node,
  busy,
  canEdit,
  onSave,
  activeField,
}: {
  node: { id: string; name: string; endpoint: NodeDomainEndpointInput | null };
  busy: boolean;
  canEdit: boolean;
  onSave: (value: NodeDomainEndpointInput) => void;
  activeField?: keyof NodeDomainEndpointInput;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [value, setValue] = useState<NodeDomainEndpointInput>(
    node.endpoint ?? { hostname: "", ipv4: null, ipv6: null },
  );
  return (
    <form
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          hostname: value.hostname,
          ipv4: value.ipv4,
          ipv6: value.ipv6,
        });
      }}
    >
      <h3 className="font-semibold">{node.name}</h3>
      <fieldset disabled={busy || !canEdit} className="space-y-4">
        {(["hostname", "ipv4", "ipv6"] as const).map((key) => (
          <div
            className={`block text-sm ${activeField === key ? "rounded-xl bg-primary/5 p-3 ring-1 ring-primary/30" : ""}`}
            key={key}
          >
            <div className="flex items-center gap-1">
              <label htmlFor={`${fieldId}-${key}`}>{t(`domains.${key}`)}</label>
              <InfoTip label={t(`network.${key}Info`)}>
                {t(`network.${key}Help`)}
              </InfoTip>
            </div>
            <PrivateField>
              <input
                id={`${fieldId}-${key}`}
                required={key === "hostname"}
                className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3 font-mono text-sm"
                value={value[key] ?? ""}
                onChange={(event) =>
                  setValue({ ...value, [key]: event.target.value || null })
                }
              />
            </PrivateField>
          </div>
        ))}
        <p className="text-xs text-text-secondary">
          {t("domains.endpointHelp")}
        </p>
        <button className="rounded-xl border border-border-subtle px-4 py-2 text-sm">
          {t("domains.save")}
        </button>
      </fieldset>
    </form>
  );
}
