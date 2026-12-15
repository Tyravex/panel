import { CheckCircle2, CircleAlert } from "lucide-react";
import type { SetupChecks, SetupInput } from "@shared/types";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { downloadSetupReport } from "../../model/setupReport";

export function EnvironmentChecks({
  checks,
  input,
}: {
  checks: SetupChecks;
  input: SetupInput;
}) {
  const { t, i18n } = useSetupTranslation();
  const major = checks.report?.runtime.nodeMajor;
  const bytes = checks.report?.storage.freeBytes;
  const warnings = checks.checks.filter((check) => check.status === "warning");
  return (
    <section className="space-y-4">
      {checks.report && (
        <dl
          className="grid gap-3 sm:grid-cols-2"
          aria-label={t("environmentDetails")}
        >
          {Number.isSafeInteger(major) && Number(major) > 0 && (
            <div className="rounded-xl border border-border-subtle p-3">
              <dt className="text-xs text-text-secondary">{t("runtime")}</dt>
              <dd className="mt-1 font-semibold">Node.js {major}</dd>
            </div>
          )}
          {typeof bytes === "number" &&
            Number.isFinite(bytes) &&
            bytes >= 0 && (
              <div className="rounded-xl border border-border-subtle p-3">
                <dt className="text-xs text-text-secondary">{t("disk")}</dt>
                <dd className="mt-1 font-semibold">
                  {new Intl.NumberFormat(
                    i18n.resolvedLanguage ?? i18n.language ?? "en",
                    { maximumFractionDigits: 1 },
                  ).format(bytes / 1024 ** 3)}{" "}
                  GiB
                </dd>
              </div>
            )}
        </dl>
      )}
      {warnings.length > 0 && (
        <div className="space-y-1 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-sm text-amber-300">
          {warnings.map((check) => (
            <p key={check.key}>
              {t(check.key)}:{" "}
              {t(check.key === "https" ? "localOnly" : "warning")}
            </p>
          ))}
        </div>
      )}
      <details
        open={!checks.ready}
        className="rounded-xl border border-border-subtle p-4"
      >
        <summary className="cursor-pointer text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
          {t(checks.ready ? "environmentReady" : "checkFailed")} ·{" "}
          {t("checkCount", { count: checks.checks.length })}
        </summary>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {checks.checks.map((check) => (
            <li
              key={check.key}
              className="flex items-center justify-between gap-3 rounded-lg bg-background/50 p-3 text-sm"
            >
              <span className="flex items-center gap-1">
                {t(check.key)}
                <InfoTip label={t("infoAbout", { field: t(check.key) })}>
                  {t(`checkHelp.${check.key}`)}
                </InfoTip>
              </span>
              <span
                className={`flex shrink-0 items-center gap-1.5 ${check.status === "passed" ? "text-emerald-400" : check.status === "failed" ? "text-red-400" : "text-amber-300"}`}
              >
                {check.status === "passed" ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <CircleAlert size={16} aria-hidden="true" />
                )}
                {t(
                  check.status === "failed"
                    ? "checkFailed"
                    : check.status === "warning" && check.key === "https"
                      ? "localOnly"
                      : check.status,
                )}
              </span>
            </li>
          ))}
        </ul>
      </details>
      <button
        type="button"
        onClick={() => downloadSetupReport(checks, input)}
        className="rounded text-sm text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        {t("downloadReport")}
      </button>
    </section>
  );
}
