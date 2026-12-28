import { DialogFrame } from "@/shared/ui/dialog/DialogFrame";
import type { AgentUpdatePlan } from "@shared/types";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
export function AgentUpdatePlanDialog({
  plan,
  password,
  onPassword,
  busy,
  error,
  onClose,
  onInstall,
}: {
  plan: AgentUpdatePlan;
  password: string;
  onPassword: (value: string) => void;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onInstall: () => void;
}) {
  const { t } = useTranslation();
  const [expired, setExpired] = useState(
    () => Date.parse(plan.expiresAt) <= Date.now(),
  );
  useEffect(() => {
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(plan.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [plan.expiresAt]);
  return (
    <DialogFrame
      open
      onClose={onClose}
      busy={busy}
      labelledBy="agent-update-plan-title"
      className="w-full max-w-xl rounded-xl border border-border-subtle bg-surface p-5 shadow-xl"
    >
      <h3 id="agent-update-plan-title" className="font-semibold">
        {t("adminNodes.updates.plan")}
      </h3>
      <p className="my-3 font-mono text-sm">
        {plan.previousVersion} → {plan.version} · {plan.platform}
      </p>
      <p className="text-sm text-text-secondary">
        {t("adminNodes.updates.planHelp")}
      </p>
      <p className="my-3 text-xs text-status-warning">
        {t("adminNodes.updates.planExpiry")}
      </p>
      {error && (
        <p role="alert" className="mb-3 text-sm text-status-danger">
          {t(`adminNodes.updates.errors.${error}`, {
            defaultValue: t("adminNodes.updates.errors.REQUEST_FAILED"),
          })}
        </p>
      )}
      <label className="block text-sm">
        {t("adminNodes.updates.password")}
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          disabled={busy}
          className="mt-2 w-full rounded-lg border border-border-subtle bg-background px-3 py-2"
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="rounded-lg border border-border-subtle px-3 py-2 text-sm"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          disabled={busy || !password || expired}
          onClick={onInstall}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {t("adminNodes.updates.install")}
        </button>
      </div>
    </DialogFrame>
  );
}
