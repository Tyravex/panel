import type { TFunction } from "i18next";
import { getApiErrorMessage } from "@/shared/lib/getApiErrorMessage";

/** Provider response bodies never become user-facing diagnostics. */
export function gameError(error: unknown, t: TFunction): string {
  const code = getApiErrorMessage(error);
  const key = `services.games.errors.${code}`;
  return t(key, { defaultValue: t("services.games.errors.generic") });
}
