import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { DomainAdministrationView } from "@shared/types";
import { domainsApi } from "../api/domainsApi";
import { domainError } from "../lib/domainError";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { CloudflareSetupGuide } from "./CloudflareSetupGuide";

export function DomainProvidersPanel({
  data,
  canEdit,
  onAdd,
}: {
  data: DomainAdministrationView;
  canEdit: boolean;
  onAdd?: (provider: "CLOUDFLARE" | "MANUAL") => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null),
    [results, setResults] = useState<
      Record<string, { ok: boolean; message: string }>
    >({});
  async function check(id: string) {
    setBusy(id);
    try {
      await domainsApi.checkZone(id);
      setResults((previous) => ({
        ...previous,
        [id]: { ok: true, message: t("domains.ui.providerChecked") },
      }));
    } catch (error) {
      setResults((previous) => ({
        ...previous,
        [id]: { ok: false, message: domainError(error, t) },
      }));
    } finally {
      setBusy(null);
    }
  }
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{t("domains.ui.providers")}</h2>
      <CloudflareSetupGuide configured={data.providerConfigured} />
      {canEdit && onAdd && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onAdd("CLOUDFLARE")}
            className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white"
          >
            {t("domains.cloudflare.add")}
          </button>
          <button
            type="button"
            onClick={() => onAdd("MANUAL")}
            className="rounded-xl border border-border-subtle px-4 py-3 text-sm"
          >
            {t("domains.cloudflare.addManual")}
          </button>
        </div>
      )}
      <article className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5">
        <h3 className="font-semibold">Cloudflare</h3>
        <p
          className={
            data.providerConfigured
              ? "text-sm text-status-success"
              : "text-sm text-status-warning"
          }
        >
          {t(
            data.providerConfigured
              ? "domains.providerReady"
              : "domains.providerMissing",
          )}
        </p>
        <p className="text-sm text-text-secondary">
          {t("domains.ui.providerHelp")}
        </p>
      </article>
      {data.zones
        .filter((zone) => zone.provider === "CLOUDFLARE")
        .map((zone) => (
          <article
            key={zone.id}
            className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-medium">
                <PrivateValue value={zone.hostname} />
              </h3>
              {canEdit && (
                <button
                  type="button"
                  disabled={!!busy || !data.providerConfigured}
                  onClick={() => void check(zone.id)}
                  className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
                >
                  {t("domains.ui.checkProvider")}
                </button>
              )}
            </div>
            {results[zone.id] && (
              <p
                role="status"
                className={
                  results[zone.id].ok
                    ? "text-sm text-status-success"
                    : "text-sm text-status-danger"
                }
              >
                {results[zone.id].message}
              </p>
            )}
          </article>
        ))}
      <p className="text-sm text-text-secondary">
        {t("domains.ui.manualProviderHelp")}
      </p>
    </section>
  );
}
