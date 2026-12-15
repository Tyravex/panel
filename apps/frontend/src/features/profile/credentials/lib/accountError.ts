import type { TFunction } from "i18next";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
const messages: Record<string, string> = {
  ACCOUNT_INPUT_INVALID: "invalid",
  ACCOUNT_SCOPES_INVALID: "scopes",
  ACCOUNT_SERVICES_REQUIRED: "services",
  ACCOUNT_EXPIRY_INVALID: "expiry",
  ACCOUNT_SSH_KEY_INVALID: "ssh",
  ACCOUNT_SSH_KEY_DUPLICATE: "duplicate",
  ACCOUNT_KEY_LIMIT: "limit",
  ACCOUNT_MFA_REQUIRED: "mfa",
  PASSWORD_CONFIRMATION_REQUIRED: "password",
  PASSWORD_CONFIRMATION_INCORRECT: "password",
  PASSWORD_CONFIRMATION_RATE_LIMITED: "rate",
  ACCOUNT_MIGRATION_REQUIRED: "migration",
  ACCOUNT_EMAIL_UNCHANGED: "unchangedEmail",
  ACCOUNT_EMAIL_UNAVAILABLE: "emailUnavailable",
  ACCOUNT_EMAIL_LINK_INVALID: "emailLink",
  SMTP_CONFIGURATION_REQUIRED: "mail",
  INVALID_EMAIL: "email",
  SERVICE_PERMISSION_REQUIRED: "permissions",
  ACCOUNT_KEY_NOT_FOUND: "notFound",
  ACCOUNT_SESSION_CHANGED: "session",
};
export function accountError(error: unknown, t: TFunction) {
  return t(
    `profile.account.errors.${messages[getApiErrorMessage(error)] ?? "failed"}`,
  );
}
