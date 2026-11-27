import { EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";

export function PrivateFileNotice({
  hasDraft = false,
}: {
  hasDraft?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-3 p-6 text-center text-text-secondary"
    >
      <EyeOff className="text-primary" size={28} aria-hidden="true" />
      <p className="font-semibold text-text-primary">
        {t("Navbar.Privacy.fileHidden")}
      </p>
      <p className="max-w-md text-sm">{t("Navbar.Privacy.fileHelp")}</p>
      {hasDraft && (
        <p className="text-sm text-primary">
          {t("Navbar.Privacy.draftPreserved")}
        </p>
      )}
    </div>
  );
}
