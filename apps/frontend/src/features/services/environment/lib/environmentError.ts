import type { TFunction } from "i18next";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { workspaceError } from "@/entities/service/lib/workspaceError";

export function environmentError(cause: unknown, t: TFunction): string {
  const message = getApiErrorMessage(cause);
  if (["ENV_FILE_TOO_LARGE", "INVALID_ENV_FILE"].includes(message))
    return t("services.environment.errors.fileSize");
  if (
    [
      "Too many environment variables",
      "Environment exceeds the allowed size",
    ].includes(message)
  )
    return t("services.environment.errors.limit");
  if (
    [
      "Invalid or undeclared environment value",
      "Expected declared environment values",
    ].includes(message)
  )
    return t("services.environment.errors.invalidValue");
  return workspaceError(cause, t);
}
