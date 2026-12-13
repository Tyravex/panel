import { useSetupTranslation } from "../model/useSetupTranslation";

export function SetupErrorNotice({
  error,
  retrySeconds,
}: {
  error: string;
  retrySeconds: number;
}) {
  const { t } = useSetupTranslation();
  if (!error) return null;
  return (
    <div role="alert" className="setup-alert mb-5">
      <p>{t(error)}</p>
      {error === "rateLimited" && (
        <p role="timer" aria-live="off" className="mt-2 text-sm">
          {retrySeconds > 0
            ? t("retryCountdown", { seconds: retrySeconds })
            : t("retryReady")}
        </p>
      )}
    </div>
  );
}
