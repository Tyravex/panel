import { useTranslation } from "react-i18next";
import { minecraftMotdSegments } from "./minecraftMotd";

export function MinecraftServerListPreview({
  motd,
  icon,
}: {
  motd: string;
  icon?: string;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("services.minecraftTools.serverPreview.title")}
      className="mt-3 rounded-xl border border-border-subtle bg-[#171717] p-4"
    >
      <p className="mb-3 text-xs text-gray-400">
        {t("services.minecraftTools.serverPreview.title")}
      </p>
      <div className="flex gap-3 font-mono">
        {icon ? (
          <img
            src={icon}
            alt=""
            className="size-16 shrink-0 rounded"
            style={{ imageRendering: "pixelated" }}
          />
        ) : (
          <div className="size-16 shrink-0 rounded bg-gray-700" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex justify-between gap-3">
            <span className="text-sm text-white">
              {t("services.minecraftTools.serverPreview.name")}
            </span>
            <span className="text-xs text-gray-400">0 / 20 ▂▄▆</span>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">
            {minecraftMotdSegments(motd).map((part, index) => (
              <span
                key={index}
                style={{
                  color: part.color,
                  fontWeight: part.bold ? 700 : 400,
                  fontStyle: part.italic ? "italic" : "normal",
                }}
              >
                {part.text}
              </span>
            ))}
          </p>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-gray-400">
        {t("services.minecraftTools.serverPreview.help")}
      </p>
    </section>
  );
}
