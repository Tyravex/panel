import { useTranslation } from "react-i18next";
import { minecraftToolsError } from "../lib/minecraftToolsError";
export function MinecraftActionFeedback({
  error,
  success,
}: {
  error: unknown;
  success?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      {!!error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/25 p-3 text-sm text-red-300"
        >
          {minecraftToolsError(error, t)}
        </p>
      )}
      {success && (
        <p role="status" className="text-sm text-emerald-300">
          {t("services.minecraftTools.saved")}
        </p>
      )}
    </>
  );
}
