import { Link } from "react-router-dom";
import { Boxes, ArrowUpRight } from "lucide-react";
import { useTranslation } from "react-i18next";
export function ServiceSoftwareCard({ serviceId }: { serviceId: string }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-surface p-6">
      <div className="flex items-start gap-4">
        <span className="rounded-xl bg-primary/15 p-3 text-primary">
          <Boxes size={22} />
        </span>
        <div>
          <h2 className="text-lg font-semibold">
            {t("services.software.title")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
            {t("services.software.cardDescription")}
          </p>
        </div>
      </div>
      <Link
        className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/20"
        to={`/services/${serviceId}/software`}
      >
        {t("services.software.configure")}
        <ArrowUpRight size={16} />
      </Link>
    </section>
  );
}
