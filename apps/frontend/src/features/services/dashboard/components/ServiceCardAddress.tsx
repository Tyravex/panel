import { Copy, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ServiceCardAddress({ address }: { address?: string | null }) {
  const { t } = useTranslation();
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
              void (async () => {
                try {
                  await navigator.clipboard.writeText(address);
                  toast.success(t("dashboard.cards.addressCopied"));
                } catch {
                  toast.error(t("dashboard.cards.copyFailed"));
                }
              })();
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
