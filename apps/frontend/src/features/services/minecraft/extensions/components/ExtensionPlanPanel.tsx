import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MinecraftExtensionPlan } from "@shared/types";

export function ExtensionPlanPanel({
  plan,
  busy,
  running,
  onApply,
  onCancel,
}: {
  plan: MinecraftExtensionPlan;
  busy: boolean;
  running: boolean;
  onApply: () => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [expired, setExpired] = useState(() => {
    const expires = Date.parse(plan.expiresAt);
    return !Number.isFinite(expires) || expires <= Date.now();
  });
  useEffect(() => {
    const remaining = Date.parse(plan.expiresAt) - Date.now();
    const timer = setTimeout(
      () => setExpired(true),
      Number.isFinite(remaining) ? Math.max(0, remaining) : 0,
    );
    return () => clearTimeout(timer);
  }, [plan.id, plan.expiresAt]);
  return (
    <section
      className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4"
      aria-label={t("services.minecraftExtensions.plan")}
    >
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {t("services.minecraftExtensions.plan")}
        </h3>
        <span className="text-xs text-primary">
          {t(
            `services.minecraftExtensions.actions.${plan.action ?? "INSTALL"}`,
          )}
        </span>
      </div>
      <p className="text-xs text-text-secondary">
        {plan.engine} · {plan.gameVersion} ·{" "}
        {new Intl.NumberFormat(i18n.resolvedLanguage, {
          maximumFractionDigits: 1,
        }).format(plan.bytes / 1048576)}{" "}
        MiB
      </p>
      {plan.target && (
        <p className="break-all font-mono text-xs">{plan.target}</p>
      )}
      {plan.pack && (
        <p className="text-xs">
          {t("services.minecraftExtensions.packLoader", {
            version: plan.pack.loaderVersion,
          })}
        </p>
      )}
      <p className="text-xs text-emerald-300">
        {t("services.minecraftExtensions.backupBefore")}
      </p>
      <details className="rounded-lg border border-border-subtle p-3 text-xs">
        <summary className="cursor-pointer">
          {t("services.minecraftExtensions.planFiles", {
            files: plan.files.length,
            removed: plan.remove.length,
          })}
        </summary>
        <ul className="mt-3 space-y-3">
          {plan.files.map((file) => (
            <li
              key={file.destination ?? `${file.kind}:${file.filename}`}
              className="break-all"
            >
              <span className="font-mono">
                {file.destination ??
                  `${file.kind === "plugin" ? "plugins" : "mods"}/${file.filename}`}
                {file.enabled === false && file.kind !== "config"
                  ? ".disabled"
                  : ""}
              </span>
              <span className="mt-1 block text-text-secondary">
                SHA-512: {file.sha512}
              </span>
            </li>
          ))}
        </ul>
        {plan.remove.length > 0 && (
          <p className="mt-2 break-all text-amber-300">
            {t("services.minecraftExtensions.replaced")}:{" "}
            {plan.remove.join(", ")}
          </p>
        )}
      </details>
      <p className="text-xs text-text-secondary">
        {t("services.minecraftExtensions.expires", {
          at: new Date(plan.expiresAt).toLocaleTimeString(
            i18n.resolvedLanguage,
          ),
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className="mc-primary"
          disabled={busy || running || expired}
          onClick={onApply}
        >
          {busy
            ? t("common.loading")
            : t("services.minecraftExtensions.install")}
        </button>
        <button className="mc-button" disabled={busy} onClick={onCancel}>
          {t("common.cancel")}
        </button>
      </div>
    </section>
  );
}
