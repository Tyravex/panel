import { LockKeyhole, Eye } from "lucide-react";
import { useTranslation } from "react-i18next";

export function ServicePermissionNotice({
  readOnly = false,
  console = false,
}: {
  readOnly?: boolean;
  console?: boolean;
}) {
  const { t } = useTranslation();
  const key = readOnly ? "readOnly" : console ? "consoleDenied" : "denied";
  const Icon = readOnly ? Eye : LockKeyhole;
  return (
    <section
      role="note"
      className={`flex items-start gap-3 rounded-2xl border border-border-subtle bg-surface ${readOnly ? "p-4" : "p-6"}`}
    >
      <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
        <Icon size={20} aria-hidden="true" />
      </span>
      <div>
        <h2 className="font-semibold">{t(`services.access.${key}.title`)}</h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          {t(`services.access.${key}.help`)}
        </p>
      </div>
    </section>
  );
}
