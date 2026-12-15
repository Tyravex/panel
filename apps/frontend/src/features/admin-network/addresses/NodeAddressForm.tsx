import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { NodeAddressInput, NodeAddressView } from "@shared/types";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";

export function NodeAddressForm({
  initial,
  busy,
  onDirtyChange,
  onSave,
}: {
  initial?: NodeAddressView;
  busy: boolean;
  onDirtyChange: () => void;
  onSave: (data: NodeAddressInput) => void;
}) {
  const { t } = useTranslation(),
    id = useId();
  const [value, setValue] = useState<NodeAddressInput>({
    name: initial?.name ?? "",
    host: initial?.host ?? "",
    alias: initial?.alias ?? null,
    bindIp: initial?.bindIp === "0.0.0.0" ? null : (initial?.bindIp ?? null),
    ipv4: initial?.ipv4 ?? null,
    ipv6: initial?.ipv6 ?? null,
    isEnabled: initial?.isEnabled ?? true,
    isDefault: initial?.isDefault ?? true,
  });
  const bound =
    !!initial && !!(initial.pools + initial.allocations + initial.reservations);
  function change(patch: Partial<NodeAddressInput>) {
    setValue({ ...value, ...patch });
    onDirtyChange();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(value);
  }
  return (
    <form className="space-y-5" onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
        {(["name", "host", "alias", "bindIp", "ipv4", "ipv6"] as const).map(
          (key) => (
            <div key={key} className="space-y-2">
              <div className="flex items-center gap-1">
                <label htmlFor={`${id}-${key}`} className="text-sm">
                  {t(`network.addresses.fields.${key}`)}
                </label>
                <InfoTip
                  label={t("network.admin.addressInfo", {
                    type: t(`network.addresses.fields.${key}`),
                  })}
                >
                  {t(`network.addresses.help.${key}`)}
                </InfoTip>
              </div>
              {key === "name" ? (
                <input
                  id={`${id}-${key}`}
                  required
                  maxLength={80}
                  value={value.name}
                  onChange={(event) => change({ name: event.target.value })}
                  className="w-full rounded-xl border border-border-subtle bg-background p-3"
                />
              ) : (
                <PrivateField>
                  <input
                    id={`${id}-${key}`}
                    required={key === "host"}
                    disabled={key === "bindIp" && bound}
                    maxLength={253}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={value[key] ?? ""}
                    onChange={(event) =>
                      change({ [key]: event.target.value || null })
                    }
                    className="w-full rounded-xl border border-border-subtle bg-background p-3 font-mono text-sm disabled:opacity-50"
                  />
                </PrivateField>
              )}
            </div>
          ),
        )}
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={value.isEnabled}
            onChange={(event) =>
              change({
                isEnabled: event.target.checked,
                ...(!event.target.checked ? { isDefault: false } : {}),
              })
            }
          />
          {t("network.addresses.enabled")}
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={value.isDefault}
            onChange={(event) =>
              change({
                isDefault: event.target.checked,
                ...(event.target.checked ? { isEnabled: true } : {}),
              })
            }
          />
          {t("network.addresses.default")}
        </label>
      </fieldset>
      <p className="rounded-xl border border-border-subtle bg-background p-3 text-xs leading-5 text-text-secondary">
        {t("network.addresses.mappingHelp")}
      </p>
      {bound && (
        <p className="text-xs text-status-warning">
          {t("network.addresses.bindLocked")}
        </p>
      )}
      <button
        disabled={busy}
        className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
      >
        {t(busy ? "common.saving" : "common.save")}
      </button>
    </form>
  );
}
