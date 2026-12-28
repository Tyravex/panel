import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { AdminEgg } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { eggsApi } from "../api/eggsApi";
import { eggAvailability } from "../lib/eggAvailability";
import { EggStatusBadge } from "./EggStatusBadge";
import { EggServiceUpdateAction } from "../catalog/EggServiceUpdateAction";

export const EggActivationCard = ({
  egg,
  refreshing = false,
  onChanged,
}: {
  egg: AdminEgg;
  refreshing?: boolean;
  onChanged: () => void;
}) => {
  const { t } = useTranslation();
  const permissions = useAuthStore((state) => state.user?.permissions ?? []);
  const [pending, setPending] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const ready = eggAvailability(egg) === "assignable";
  const repositoryReady =
    egg.repository?.status === "ENABLED" && !egg.repository.archivedAt;
  const action = egg.isEnabled ? "disable" : "enable";
  return (
    <section className="space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">{t("eggs.activation.title")}</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {egg.name} · v{egg.version}
          </p>
        </div>
        <EggStatusBadge
          label={egg.isEnabled ? "eggs.enabled" : "eggs.disabled"}
          tone={egg.isEnabled ? "success" : "muted"}
        />
      </div>
      <p className="text-sm text-text-secondary">
        {t("eggs.activation.availabilityHelp")}
      </p>
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
      {!repositoryReady && (
        <p className="text-amber-300">
          {t("eggs.activation.repositoryBlocked")}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {permissions.includes("egg:manage") && (
          <button
            type="button"
            disabled={
              busy || refreshing || (!egg.isEnabled && !repositoryReady)
            }
            className="rounded-xl bg-primary px-4 py-3 font-semibold text-white disabled:opacity-40"
            onClick={() => setPending(true)}
          >
            {t(egg.isEnabled ? "eggs.disable" : "eggs.activation.enableAction")}
          </button>
        )}
        {ready && permissions.includes("service:read:any") && (
          <Link
            className="rounded-xl border border-border-subtle px-4 py-3"
            to="/admin/services"
          >
            {t("eggs.activation.openServices")}
          </Link>
        )}
      </div>
      {ready && egg.sourceType === "OFFICIAL" && (
        <EggServiceUpdateAction key={egg.id} eggId={egg.id} />
      )}
      <p className="text-sm text-text-secondary">
        {t("eggs.activation.installationNote")}
      </p>
      <ConfirmDialog
        open={pending}
        busy={busy}
        title={t("eggs.activation.confirm." + action)}
        description={t("eggs.activation.confirmHelp." + action)}
        confirmLabel={t("common.confirm")}
        onCancel={() => setPending(false)}
        onConfirm={() => {
          if (busy || refreshing) return;
          setBusy(true);
          setError("");
          void eggsApi
            .enable(egg.id, !egg.isEnabled)
            .then(() => {
              setPending(false);
              onChanged();
            })
            .catch((reason) => {
              setPending(false);
              setError(getApiErrorMessage(reason));
            })
            .finally(() => setBusy(false));
        }}
      />
    </section>
  );
};
