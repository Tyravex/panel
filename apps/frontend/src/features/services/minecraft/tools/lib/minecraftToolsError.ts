import type { TFunction } from "i18next";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
export function minecraftToolsError(error: unknown, t: TFunction) {
  const message = getApiErrorMessage(error);
  return t(`services.minecraftTools.errors.${message}`, {
    defaultValue: t("services.minecraftTools.operationFailed"),
  });
}
