import { Copy, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCopyToast } from "@/shared/ui/toast/useCopyToast";
import type { ToastContext } from "@/shared/ui/toast";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ServiceCardAddress({
  address,
  context,
}: {
  address?: string | null;
  context?: ToastContext;
}) {
  const { t } = useTranslation();
  const copy = useCopyToast(context);
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-border-subtle bg-background/50 px-3 py-2 text-xs text-text-secondary">
      <Globe size={14} aria-hidden="true" className="shrink-0" />
      {address ? (
        <>
          <code className="min-w-0 flex-1 truncate">
            <PrivateValue value={address} />
          </code>
          <button
            type="button"
            onClick={() => {
              void copy(address, {
                success: t("dashboard.cards.addressCopied"),
                error: t("dashboard.cards.copyFailed"),
              });
            }}
            aria-label={t("dashboard.cards.copyAddress")}
            title={t("dashboard.cards.copyAddress")}
            className="pointer-events-auto relative z-10 shrink-0 rounded-lg p-2 text-text-secondary hover:bg-primary/10 hover:text-primary focus-visible:outline focus-visible:outline-primary"
          >
            <Copy size={14} aria-hidden="true" />
          </button>
        </>
      ) : (
        <span>{t("dashboard.cards.noAddress")}</span>
      )}
    </div>
  );
}
