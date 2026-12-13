import { useTranslation } from "react-i18next";

export function FooterCopyright({
  year = new Date().getFullYear(),
}: {
  year?: number;
}) {
  const { t } = useTranslation();
  return (
    <p className="text-xs text-text-secondary">
      {t("common.copyright", { year })}
    </p>
  );
}
