import type { TFunction } from "i18next";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { workspaceError } from "@/entities/service/lib/workspaceError";
export function softwareError(error: unknown, t: TFunction) {
  const message = getApiErrorMessage(error);
  return /^(SOFTWARE_|MINECRAFT_PREFLIGHT_FAILED)/.test(message)
    ? t(`services.software.errors.${message}`, {
        defaultValue: t("services.software.operationFailed"),
      })
    : workspaceError(error, t);
}
