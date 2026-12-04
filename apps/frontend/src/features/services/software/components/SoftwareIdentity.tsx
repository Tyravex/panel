import { useTranslation } from "react-i18next";
import type { ServiceSoftwareView } from "@shared/types";
export function SoftwareIdentity({ view }: { view: ServiceSoftwareView }) {
  const { t } = useTranslation();
  const { identity, egg } = view;
  const values = [
    ["engine", identity.detectedEngine ?? identity.engine],
    ["gameVersion", identity.gameVersion],
    ["engineVersion", identity.detectedVersion ?? identity.engineVersion],
    ["java", identity.javaMajor ? String(identity.javaMajor) : null],
    ["egg", egg ? `${egg.name} · ${egg.version}` : null],
    ["management", t(`services.software.management.${identity.management}`)],
  ];
  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{view.serviceName}</h2>
        <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
          {t(`services.software.detection.${identity.detection}`)}
        </span>
      </div>
      <dl className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {values.map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs text-text-secondary">
              {t(`services.software.fields.${key}`)}
            </dt>
            <dd className="mt-1 break-words text-sm font-medium">
              {value ?? "—"}
            </dd>
          </div>
        ))}
      </dl>
      {identity.detectedEngine &&
        identity.detectedEngine !== identity.engine && (
          <p
            role="status"
            className="mt-5 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-sm text-amber-200"
          >
            {t("services.software.engineMismatch", {
              configured: identity.engine,
              detected: identity.detectedEngine,
            })}
          </p>
        )}
    </section>
  );
}
