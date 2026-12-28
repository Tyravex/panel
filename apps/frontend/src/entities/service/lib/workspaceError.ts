import type { TFunction } from "i18next";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";

export function workspaceError(error: unknown, t: TFunction) {
  const message = getApiErrorMessage(error);
  const fallback = t("common.error");
  if (!/^[A-Z][A-Z_0-9]{0,95}$/.test(message)) return fallback;
  return t(
    message.startsWith("MC_")
      ? `services.minecraftTools.errors.${message}`
      : `services.live.errors.${message}`,
    { defaultValue: fallback },
  );
}
