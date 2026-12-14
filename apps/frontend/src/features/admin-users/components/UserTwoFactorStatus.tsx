import { LockKeyhole, LockKeyholeOpen, Minus } from "lucide-react";
import { useTranslation } from "react-i18next";

export function UserTwoFactorStatus({ enabled }: { enabled?: boolean }) {
  const { t } = useTranslation();
  const label = t(
    enabled === true
      ? "adminUsers.twoFactorEnabled"
      : enabled === false
        ? "adminUsers.twoFactorDisabled"
        : "adminUsers.twoFactorUnknown",
  );
  const Icon =
    enabled === true ? LockKeyhole : enabled === false ? LockKeyholeOpen : Minus;

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      tabIndex={0}
      className={`inline-flex rounded-md p-1.5 align-middle focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
        enabled === true
          ? "text-emerald-400"
          : enabled === false
            ? "text-red-400"
            : "text-text-secondary"
      }`}
    >
      <Icon size={18} aria-hidden="true" />
    </span>
  );
}
