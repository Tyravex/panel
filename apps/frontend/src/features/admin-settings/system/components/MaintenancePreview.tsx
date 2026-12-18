import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Info, Wrench } from "lucide-react";
import { activeMaintenance, type MaintenanceSettings } from "@shared/types";

export function MaintenancePreview({ value }: { value: MaintenanceSettings }) {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState<"pl" | "en">(
    (i18n.resolvedLanguage ?? i18n.language)?.startsWith("pl") ? "pl" : "en",
  );
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const message = language === "pl" ? value.messagePl : value.messageEn;
  const active = activeMaintenance(value, now);
  const status =
    value.mode === "off"
      ? "off"
      : active
        ? "active"
        : value.startsAt && Date.parse(value.startsAt) > now
          ? "scheduled"
          : "finished";
  const date = (raw: string | null) => {
    const parsed = raw ? new Date(raw) : null;
    return parsed && Number.isFinite(parsed.getTime())
      ? parsed.toLocaleString(i18n.resolvedLanguage ?? i18n.language)
      : t("adminSettings.overview.notSet");
  };
  return (
    <section
      aria-label={t("adminSettings.workspace.maintenancePreview")}
      className="space-y-3 rounded-xl border border-border-subtle bg-background/50 p-3"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold">
          <Info size={15} aria-hidden="true" />
          {t("adminSettings.workspace.maintenancePreview")}
        </h3>
        <div
          role="group"
          aria-label={t("adminSettings.workspace.previewLanguage")}
          className="flex gap-1"
        >
          {(["pl", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={language === code}
              onClick={() => setLanguage(code)}
              className={`min-h-10 rounded-lg border px-3 text-xs font-medium lg:min-h-8 ${language === code ? "border-primary/40 bg-primary/10 text-primary" : "border-border-subtle text-text-secondary"}`}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>
      <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
        <Wrench
          size={20}
          className="mt-0.5 shrink-0 text-amber-300"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="font-medium">
            {t(`adminSettings.configuration.modes.${value.mode}`)}
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-text-secondary">
            {message?.trim() ||
              t("adminSettings.workspace.emptyMaintenanceMessage")}
          </p>
        </div>
      </div>
      <dl className="grid gap-3 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-text-secondary">
            {t("adminSettings.workspace.currentState")}
          </dt>
          <dd className="mt-1 font-medium">
            {t(`adminSettings.overview.maintenance.${status}`)}
          </dd>
        </div>
        <div>
          <dt className="text-text-secondary">
            {t("adminSettings.configuration.fields.startsAt")}
          </dt>
          <dd className="mt-1 font-medium">{date(value.startsAt)}</dd>
        </div>
        <div>
          <dt className="text-text-secondary">
            {t("adminSettings.configuration.fields.endsAt")}
          </dt>
          <dd className="mt-1 font-medium">{date(value.endsAt)}</dd>
        </div>
      </dl>
      <p className="text-xs text-text-secondary">
        {t("adminSettings.workspace.previewOnly")}
      </p>
    </section>
  );
}
