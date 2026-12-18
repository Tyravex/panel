import { RotateCcw, ScanEye } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formStyles } from "@/shared/ui/form/styles";

export function ConfigurationDraftBar({
  busy,
  discard,
}: {
  busy: boolean;
  discard(): void;
}) {
  const { t } = useTranslation();
  return (
    <footer className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-surface p-3 shadow-lg">
      <p role="status" className="text-sm font-medium text-text-primary">
        {t("adminSettings.workspace.unsaved")}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={discard}
          className={formStyles.secondary}
        >
          <RotateCcw size={15} aria-hidden="true" />
          {t("adminSettings.workspace.discard")}
        </button>
        <button type="submit" disabled={busy} className={formStyles.primary}>
          <ScanEye size={15} aria-hidden="true" />
          {t("adminSettings.configuration.preview")}
        </button>
      </div>
    </footer>
  );
}
