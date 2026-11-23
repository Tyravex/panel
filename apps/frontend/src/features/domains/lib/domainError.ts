import { isAxiosError } from "axios";
import type { TFunction } from "i18next";

export function domainError(error: unknown, t: TFunction): string {
  const code = isAxiosError(error) ? error.response?.data?.message : null;
  return typeof code === "string" && /^DOMAIN_[A-Z_]+$/.test(code)
    ? t(`domains.errors.${code}`, { defaultValue: t("domains.failed") })
    : t("domains.failed");
}
