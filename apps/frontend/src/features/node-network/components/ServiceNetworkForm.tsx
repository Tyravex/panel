import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ServiceNetworkView } from "@shared/types";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { networkApi } from "../network.api";
import { networkError } from "../networkError";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { ServiceAddressSelect } from "./ServiceAddressSelect";

interface Draft {
  addressId: string;
  revision: string;
  enabled: boolean;
  automatic: boolean;
  port: string;
}
export function ServiceNetworkForm({
  data,
  admin = false,
  disabled = false,
  onSaved,
  onEditingChange,
}: {
  data: ServiceNetworkView;
  admin?: boolean;
  disabled?: boolean;
  onSaved?: () => void | Promise<unknown>;
  onEditingChange?: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const guard = useUnsavedChanges(draft !== null);
  const primary =
    data.allocations.find((port) => port.primary) ?? data.allocations[0];
  const initial: Draft = {
    addressId: data.addressId ?? "",
    revision: data.expectedUpdatedAt ?? "",
    enabled: data.requirements?.mode === "required" || !!primary,
    automatic: true,
    port: String(primary?.port ?? ""),
  };
  const value = draft ?? initial;
  const locked =
    !admin || disabled || !data.editable || !data.expectedUpdatedAt;
  useEffect(() => {
    onEditingChange?.(draft !== null || busy);
  }, [draft, busy, onEditingChange]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);
  const change = (patch: Partial<Draft>) => {
    setDraft({ ...value, ...patch });
    setError(null);
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked || busy) return;
    setBusy(true);
    setError(null);
    try {
      await networkApi.configure(data.serviceId, admin, {
        expectedUpdatedAt: value.revision,
        enabled: value.enabled,
        ...(value.enabled &&
        (value.addressId ||
          data.addresses?.find((address) => address.isDefault)?.id)
          ? {
              addressId:
                value.addressId ||
                data.addresses?.find((address) => address.isDefault)?.id,
            }
          : {}),
        ...(!value.automatic && value.enabled
          ? { hostPort: Number(value.port) }
          : {}),
      });
      setDraft(null);
      guard.markSaved();
      await Promise.all([
        client.invalidateQueries({
          queryKey: ["service-network", data.serviceId],
        }),
        client.invalidateQueries({
          queryKey: ["service-domains", data.serviceId],
        }),
        client.invalidateQueries({ queryKey: ["user-services"] }),
        client.invalidateQueries({
          queryKey: ["service-installation-readiness"],
        }),
        onSaved?.(),
      ]);
    } catch (reason) {
      setError(networkError(reason, t));
    } finally {
      setBusy(false);
    }
  }
  if (!data.requirements || data.requirements.mode === "none") return null;
  if (!admin)
    return (
      <p className="text-sm text-text-secondary">
        {t("network.ui.adminManaged")}
      </p>
    );
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-4 rounded-xl border border-border-subtle bg-background p-4"
    >
      <h3 className="font-semibold">{t("network.ui.configure")}</h3>
      <p className="text-sm text-text-secondary">
        {t(
          data.requirements.mode === "required"
            ? "network.ui.requiredHelp"
            : "network.ui.optionalHelp",
        )}
      </p>
      {locked && (
        <p className="text-sm text-status-warning">{t("network.ui.locked")}</p>
      )}
      <fieldset disabled={locked || busy} className="space-y-4">
        {data.requirements.mode === "optional" && (
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={value.enabled}
              onChange={(event) => change({ enabled: event.target.checked })}
            />
            {t("network.ui.enableIncoming")}
          </label>
        )}
        {value.enabled && (
          <>
            <ServiceAddressSelect
              value={value.addressId}
              addresses={data.addresses ?? []}
              onChange={(addressId) => change({ addressId })}
            />
            <label className="block text-sm">
              {t("network.ui.assignment")}
              <select
                className="mt-2 block w-full rounded-xl border border-border-subtle bg-surface p-3"
                value={value.automatic ? "auto" : "manual"}
                onChange={(event) =>
                  change({ automatic: event.target.value === "auto" })
                }
              >
                <option value="auto">{t("network.ui.automatic")}</option>
                <option value="manual">{t("network.ui.manual")}</option>
              </select>
            </label>
            {!value.automatic && (
              <label className="block text-sm">
                {t("network.ui.hostPort")}
                <PrivateField>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    required
                    value={value.port}
                    onChange={(event) => change({ port: event.target.value })}
                    className="mt-2 w-full rounded-xl border border-border-subtle bg-surface p-3"
                  />
                </PrivateField>
              </label>
            )}
            <p className="text-xs text-text-secondary">
              {t("network.ui.groupHelp", {
                count: data.requirements.ports.length,
              })}
            </p>
          </>
        )}
        <div className="flex gap-3">
          <button
            disabled={
              locked || busy || (!draft && (!!primary || !value.enabled))
            }
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {t(primary ? "common.save" : "network.ui.allocate")}
          </button>
          {draft && (
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            >
              {t("common.cancel")}
            </button>
          )}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {error}
        </p>
      )}
    </form>
  );
}
