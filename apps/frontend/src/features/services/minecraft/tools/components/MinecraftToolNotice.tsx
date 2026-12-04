import { useTranslation } from "react-i18next";
export function MinecraftToolNotice({
  readiness,
}: {
  readiness: "offline" | "restart" | "import";
}) {
  const { t } = useTranslation();
  return (
    <p
      role="note"
      className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-6 text-amber-200"
    >
      {t(`services.minecraftTools.notices.${readiness}`)}
    </p>
  );
}
