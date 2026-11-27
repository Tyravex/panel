import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import {
  usePrivateValue,
  type PrivacyValueKind,
} from "../model/privacyMode.store";

const labels = {
  address: "Navbar.Privacy.hiddenAddress",
  email: "Navbar.Privacy.hiddenEmail",
  secret: "Navbar.Privacy.hiddenSecret",
} as const;
const placeholders = {
  address: "•••.•••.•••:•••••",
  email: "••••••@••••••.•••",
  secret: "••••••••••••",
} as const;

export function PrivateValue({
  value,
  kind = "address",
  className = "",
}: {
  value: string | number | null | undefined;
  kind?: PrivacyValueKind;
  className?: string;
}) {
  const hidden = usePrivateValue(kind),
    { t } = useTranslation();
  if (!hidden) return <span className={className}>{value ?? "—"}</span>;
  return (
    <span
      className={`inline-block select-none ${className}`}
      aria-label={t(labels[kind])}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none inline-block blur-[4px]"
      >
        {placeholders[kind]}
      </span>
    </span>
  );
}

export function PrivateField({
  children,
  kind = "address",
  className = "",
}: {
  children: ReactNode;
  kind?: PrivacyValueKind;
  className?: string;
}) {
  const hidden = usePrivateValue(kind);
  const { t } = useTranslation();
  return hidden ? (
    <span
      title={t("Navbar.Privacy.editHint")}
      className={`block rounded-xl border border-border-subtle bg-surface p-3 text-sm text-text-secondary ${className}`}
    >
      <PrivateValue kind={kind} value="" />
    </span>
  ) : (
    <>{children}</>
  );
}
