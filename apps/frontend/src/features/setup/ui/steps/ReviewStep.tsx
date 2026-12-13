import { Pencil } from "lucide-react";
import type { useSetupWizard } from "../../model/useSetupWizard";
import { useSetupTranslation } from "../../model/useSetupTranslation";

export function ReviewStep({
  wizard,
}: {
  wizard: ReturnType<typeof useSetupWizard>;
}) {
  const { t, i18n } = useSetupTranslation();
  const { input } = wizard;
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  let zone = input.timeZone;
  try {
    const name = new Intl.DateTimeFormat(language, {
      timeZone: zone,
      timeZoneName: "longGeneric",
    })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    if (name && name !== zone) zone = `${name} (${zone})`;
  } catch {
    /* Preserve the selected IANA name when localized names are unavailable. */
  }
  const sections = [
    {
      step: 1,
      title: t("steps.1"),
      rows: [
        [t("username"), input.owner.username],
        [t("email"), input.owner.email],
      ],
    },
    {
      step: 2,
      title: t("steps.2"),
      rows: [
        [t("panelName"), input.panelName],
        [t("language"), input.language === "pl" ? "Polski" : "English"],
        [t("timeZone"), zone],
      ],
    },
    {
      step: 3,
      title: t("steps.3"),
      rows: [
        [
          t("registration"),
          t(input.registrationEnabled ? "enabled" : "DISABLED"),
        ],
        ...(["smtp", "mfa", "officialAddons"] as const).map((key) => [
          t(`optional_${key}`),
          t(input.preferences?.[key] ? "planned" : "skipped"),
        ]),
      ],
    },
  ];
  return (
    <>
      <p className="text-sm text-text-secondary">{t("reviewHelp")}</p>
      {sections.map((section) => (
        <section
          key={section.step}
          className="rounded-xl border border-border-subtle p-4"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="font-semibold">{section.title}</h3>
            <button
              type="button"
              onClick={() => wizard.setStep(section.step)}
              aria-label={`${t("edit")}: ${section.title}`}
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
              <Pencil size={14} aria-hidden="true" />
              {t("edit")}
            </button>
          </div>
          <dl className="space-y-3 text-sm">
            {section.rows.map(([key, value]) => (
              <div
                key={key}
                className="flex flex-wrap justify-between gap-x-6 gap-y-1"
              >
                <dt className="text-text-secondary">{key}</dt>
                <dd className="min-w-0 break-words font-medium sm:max-w-[60%] sm:text-right">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
