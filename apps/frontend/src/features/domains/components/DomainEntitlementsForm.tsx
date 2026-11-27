import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ServiceDomainEntitlementsView } from "@shared/types";
import { api } from "@/shared/api/client";
import { domainError } from "../lib/domainError";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function DomainEntitlementsForm({ serviceId }: { serviceId: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/admin/services/${serviceId}/domains/policy/entitlements`;
  const query = useQuery({
    queryKey: ["domain-entitlements", serviceId],
    queryFn: async ({ signal }) =>
      (await api.get<ServiceDomainEntitlementsView>(path, { signal })).data,
    retry: false,
  });
  return (
    <details className="rounded-2xl border border-border-subtle bg-surface p-5">
      <summary className="cursor-pointer font-semibold">
        {t("domains.entitlements")}
      </summary>
      <p className="my-4 text-xs text-text-secondary">
        {t("domains.entitlementsHelp")}
      </p>
      {(error || query.isError) && (
        <p role="alert" className="text-rose-300">
          {error || domainError(query.error, t)}
        </p>
      )}
      {query.data && (
        <form
          key={query.dataUpdatedAt}
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const input = {
              managedLimit: Number(form.get("managedLimit")),
              customLimit: Number(form.get("customLimit")),
              allowCustom: form.has("allowCustom"),
              allowedZoneIds: form.getAll("zone") as string[],
            };
            setBusy(true);
            setError(null);
            void api
              .patch(path, input)
              .then(async () => {
                await query.refetch();
                await client.invalidateQueries({
                  queryKey: ["service-domains", serviceId],
                });
              })
              .catch((failure) => setError(domainError(failure, t)))
              .finally(() => setBusy(false));
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
            <p className="text-sm text-primary">
              {t(
                query.data.inherited
                  ? "domains.inherited"
                  : "domains.overridden",
              )}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {(["managedLimit", "customLimit"] as const).map((key) => (
                <label key={key} className="block text-sm">
                  {t(`domains.${key}`)}
                  <input
                    name={key}
                    required
                    type="number"
                    min={0}
                    max={20}
                    defaultValue={query.data!.policy[key]}
                    className="mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3"
                  />
                </label>
              ))}
            </div>
            <label className="flex gap-2 text-sm">
              <input
                name="allowCustom"
                type="checkbox"
                defaultChecked={query.data.policy.allowCustom}
              />
              {t("domains.allowCustom")}
            </label>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm">
                {t("domains.allowedZones")}
              </legend>
              {query.data.zones.map((zone) => (
                <label className="flex gap-2 text-sm" key={zone.id}>
                  <input
                    name="zone"
                    type="checkbox"
                    value={zone.id}
                    defaultChecked={query.data!.policy.allowedZoneIds.includes(
                      zone.id,
                    )}
                  />
                  <PrivateValue value={zone.hostname} />
                </label>
              ))}
            </fieldset>
            <div className="flex flex-wrap gap-3">
              <button className="rounded-xl bg-primary px-4 py-2 text-white">
                {t("domains.save")}
              </button>
              <button
                type="button"
                disabled={query.data.inherited}
                className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
                onClick={() => {
                  setBusy(true);
                  setError(null);
                  void api
                    .delete(path)
                    .then(async () => {
                      await query.refetch();
                      await client.invalidateQueries({
                        queryKey: ["service-domains", serviceId],
                      });
                    })
                    .catch((failure) => setError(domainError(failure, t)))
                    .finally(() => setBusy(false));
                }}
              >
                {t("domains.resetPolicy")}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </details>
  );
}
