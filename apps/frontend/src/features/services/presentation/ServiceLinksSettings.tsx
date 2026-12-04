import { useState } from "react";
import { Link2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ServiceLinksDialog } from "./ServiceLinksDialog";
export function ServiceLinksSettings({
  id,
  disabled = false,
  admin = false,
}: {
  id: string;
  disabled?: boolean;
  admin?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <section
      id="service-links"
      className="scroll-mt-24 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            {t("dashboard.cards.serviceLinks")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">
            {t("dashboard.cards.linksHelp")}
          </p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm text-primary disabled:opacity-40"
        >
          <Link2 size={16} />
          {t("dashboard.cards.editLinks")}
        </button>
      </div>
      {open && (
        <ServiceLinksDialog
          id={id}
          admin={admin}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
