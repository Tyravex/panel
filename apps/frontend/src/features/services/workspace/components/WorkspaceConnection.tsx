import { Copy, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
export function WorkspaceConnection({ address }: { address?: string | null }) {
  const { t } = useTranslation();
  if (!address) return null;
  return (
    <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-xl border border-white/10 bg-background/70 px-3 py-2 text-sm backdrop-blur-sm">
      <Globe size={15} className="shrink-0 text-text-secondary" />
      <span className="min-w-0 break-all font-mono">
        <PrivateValue value={address} />
      </span>
      <button
        type="button"
        aria-label={t("domains.copy")}
        className="shrink-0 rounded-lg p-1 text-text-secondary hover:text-primary"
        onClick={() =>
          void navigator.clipboard.writeText(address).then(
            () => toast.success(t("domains.ui.copied")),
            () => toast.error(t("domains.copyFailed")),
          )
        }
      >
        <Copy size={15} />
      </button>
    </div>
  );
}
