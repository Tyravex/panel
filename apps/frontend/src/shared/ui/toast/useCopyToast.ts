import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "./index";
import type { ToastContext } from "./model";

export function useCopyToast(context?: ToastContext) {
  const { t } = useTranslation();
  return useCallback(
    async function copy(
      value: string,
      messages?: { success: string; error: string },
    ) {
      const id = `clipboard:${context?.id ?? "account"}`;
      try {
        await navigator.clipboard.writeText(value);
        toast.success(messages?.success ?? t("domains.ui.copied"), {
          id,
          context,
        });
      } catch {
        // The copied value stays in the callback; addresses and secrets are never displayed by the toast.
        toast.error(messages?.error ?? t("domains.copyFailed"), {
          id,
          context,
          action: {
            label: t("common.retry"),
            onClick: () => {
              void copy(value, messages);
            },
          },
        });
      }
    },
    [context, t],
  );
}
