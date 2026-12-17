import { Copy, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCopyToast } from "@/shared/ui/toast/useCopyToast";
import type { ToastContext } from "@/shared/ui/toast";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
export function WorkspaceConnection({
  address,
  context,
}: {
  address?: string | null;
  context?: ToastContext;
}) {
  const { t } = useTranslation();
  const copy = useCopyToast(context);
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
        onClick={() => {
          void copy(address);
        }}
      >
        <Copy size={15} />
      </button>
    </div>
  );
}
