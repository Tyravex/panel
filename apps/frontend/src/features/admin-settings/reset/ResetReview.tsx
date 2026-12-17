import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PanelResetPlan } from "@shared/types";
import { ResetPluginReview } from "./ResetPluginReview";

export function ResetReview({
  plan,
  busy,
  onCancel,
  onExecute,
}: {
  plan: PanelResetPlan;
  busy: boolean;
  onCancel(): void;
  onExecute(confirmation: string, password: string, mfa: string): Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [confirmation, setConfirmation] = useState(""),
    [password, setPassword] = useState(""),
    [mfa, setMfa] = useState("");
  return (
    <section className="space-y-5 rounded-2xl border border-amber-500/30 bg-surface p-6">
      <h2 className="text-lg font-semibold">{t("panelReset.review")}</h2>
      <p className="text-sm text-text-secondary">
        {t("panelReset.expires", {
          at: new Date(plan.expiresAt).toLocaleString(i18n.language),
        })}
      </p>
      <p className="text-sm">
        {t("panelReset.effectiveKeep")}:{" "}
        {plan.effectiveKeep.length
          ? plan.effectiveKeep
              .map((group) => t(`panelReset.groups.${group}.title`))
              .join(", ")
          : t("panelReset.none")}
      </p>
      {plan.blockers.length > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-400"
        >
          {plan.blockers.map((code) => (
            <p key={code}>
              {t(`panelReset.errors.${code}`, {
                defaultValue: t("panelReset.genericError"),
              })}
            </p>
          ))}
        </div>
      )}
      <ResetPluginReview plan={plan} />
      <details className="rounded-xl border border-border-subtle p-4 text-sm">
        <summary className="cursor-pointer">
          {t("panelReset.dataDetails")}
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th className="p-2">{t("panelReset.table")}</th>
                <th>{t("panelReset.records")}</th>
                <th>{t("panelReset.action")}</th>
              </tr>
            </thead>
            <tbody>
              {plan.tables.map((table) => (
                <tr key={table.name} className="border-t border-border-subtle">
                  <td className="p-2 font-mono">{table.name}</td>
                  <td>{table.count}</td>
                  <td
                    className={
                      table.retained ? "text-emerald-400" : "text-red-400"
                    }
                  >
                    {t(
                      table.ownerOnly
                        ? "panelReset.ownerRetained"
                        : table.retained
                          ? "panelReset.retain"
                          : "panelReset.remove",
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="text-sm text-amber-400">{t("panelReset.backupHelp")}</p>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onExecute(confirmation, password, mfa).finally(() => {
            setPassword("");
            setMfa("");
          });
        }}
      >
        <label className="block text-sm">
          {t("panelReset.confirmPhrase", { phrase: plan.confirmation })}
          <input
            className="mt-2 w-full rounded-xl border border-border-subtle bg-background p-3"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            disabled={busy}
          />
        </label>
        <label className="block text-sm">
          {t("panelReset.password")}
          <input
            type="password"
            autoComplete="current-password"
            className="mt-2 w-full rounded-xl border border-border-subtle bg-background p-3"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
        </label>
        {plan.mfaRequired && (
          <label className="block text-sm">
            {t("panelReset.mfa")}
            <input
              autoComplete="one-time-code"
              className="mt-2 w-full rounded-xl border border-border-subtle bg-background p-3"
              value={mfa}
              onChange={(event) => setMfa(event.target.value)}
              disabled={busy}
            />
          </label>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            disabled={busy}
            onClick={onCancel}
          >
            {t("panelReset.back")}
          </button>
          <button
            type="submit"
            disabled={
              busy ||
              plan.blockers.length > 0 ||
              confirmation !== plan.confirmation ||
              !password ||
              (plan.mfaRequired && !mfa) ||
              Date.parse(plan.expiresAt) <= now
            }
            className="rounded-xl bg-red-600 px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            {t(busy ? "panelReset.preparing" : "panelReset.execute")}
          </button>
        </div>
      </form>
    </section>
  );
}
