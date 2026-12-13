import { isAxiosError } from "axios";

export function configurationError(error: unknown, fallback: string) {
  if (isAxiosError<{ message?: unknown }>(error)) {
    const code = error.response?.data?.message;
    if (
      code === "MAIL_ENABLE_REQUIRED" ||
      code === "PANEL_UPDATE_EXECUTOR_UNAVAILABLE" ||
      code === "PANEL_UPDATE_DOWNLOAD_REQUIRED" ||
      code === "EMAIL_POLICY_ENABLED" ||
      code === "CONFIGURATION_CONFLICT"
    )
      return code;
  }
  return fallback;
}
