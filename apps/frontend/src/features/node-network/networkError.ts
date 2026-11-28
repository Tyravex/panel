import { isAxiosError } from "axios";
import type { TFunction } from "i18next";
export function networkError(error: unknown, t: TFunction): string {
  const code = isAxiosError(error) ? error.response?.data?.message : undefined;
  if (typeof code === "string" && /^DOMAIN_[A-Z_]+$/.test(code))
    return t(`domains.errors.${code}`, { defaultValue: t("network.failed") });
  return typeof code === "string" && /^NETWORK_[A-Z_]+$/.test(code)
    ? t(`network.errors.${code}`, { defaultValue: t("network.failed") })
    : t("network.failed");
}
