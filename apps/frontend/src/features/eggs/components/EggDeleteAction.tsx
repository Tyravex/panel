import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { AdminEgg } from "@shared/types";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { eggsApi } from "../api/eggsApi";

export function EggDeleteAction({ egg }: { egg: AdminEgg }) {
  const { t } = useTranslation(),
    navigate = useNavigate();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const used = (egg._count?.services ?? 0) > 0;
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={used || busy}
        title={used ? t("eggs.deleteUsed") : undefined}
        className="rounded-xl border border-rose-400/30 px-4 py-2 text-rose-300 disabled:opacity-40"
        onClick={() => setOpen(true)}
      >
        {t("eggs.deleteVersion")}
      </button>
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={open}
        busy={busy}
        destructive
        title={t("eggs.deleteVersion")}
        description={t("eggs.deleteHelp", {
          name: egg.name,
          version: egg.version,
        })}
        confirmLabel={t("common.confirm")}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          if (busy || used) return;
          setBusy(true);
          setError("");
          void eggsApi
            .remove(egg.id)
            .then(() => navigate("/admin/eggs"))
            .catch((reason) => {
              setOpen(false);
              setError(
                getApiErrorMessage(reason) === "EGG_IN_USE"
                  ? t("eggs.deleteUsed")
                  : t("eggs.operationFailed"),
              );
            })
            .finally(() => setBusy(false));
        }}
      />
    </div>
  );
}
