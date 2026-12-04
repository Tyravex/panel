import { useTranslation } from "react-i18next";
import type { SoftwareChangePreview as Preview } from "@shared/types";
export function SoftwareChangePreview({ preview }: { preview: Preview }) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4 rounded-2xl border border-primary/30 bg-primary/5 p-5">
      <h2 className="text-lg font-semibold">
        {t("services.software.preview")}
      </h2>
      <p className="text-sm">
        {preview.target.engine} · {preview.target.gameVersion ?? "—"} ·{" "}
        {preview.target.engineVersion ?? "—"}
      </p>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-text-secondary">
            {t("services.software.replaces")}
          </dt>
          <dd className="mt-2">
            {preview.replaces.length
              ? preview.replaces
                  .map((p) => t(`services.software.paths.${p}`))
                  .join(", ")
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-text-secondary">
            {t("services.software.preserves")}
          </dt>
          <dd className="mt-2">
            {preview.preserves.length
              ? preview.preserves
                  .map((p) => t(`services.software.paths.${p}`))
                  .join(", ")
              : "—"}
          </dd>
        </div>
      </dl>
      {preview.download && (
        <details className="rounded-xl border border-border-subtle p-3 text-xs">
          <summary className="cursor-pointer font-medium">
            {t("services.software.downloadDetails")}
          </summary>
          <p className="mt-3">Java {preview.download.javaMajor}</p>
          <a
            href={preview.download.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 block break-all text-primary"
          >
            {preview.download.url}
          </a>
          <p className="mt-2 break-all font-mono">
            {preview.download.checksum ??
              t("services.software.httpsVerification")}
          </p>
        </details>
      )}
      {preview.backupRequired && (
        <p className="rounded-xl border border-emerald-400/25 bg-emerald-400/5 p-3 text-sm text-emerald-200">
          {t("services.software.backupBefore")}
        </p>
      )}
      {preview.warnings.map((code) => (
        <p key={code} className="text-sm text-amber-200">
          {t(`services.software.errors.${code}`, {
            defaultValue: t("services.software.compatibilityWarning"),
          })}
        </p>
      ))}
      <p className="text-xs text-text-secondary">
        {t("services.software.previewExpiry")}
      </p>
    </section>
  );
}
