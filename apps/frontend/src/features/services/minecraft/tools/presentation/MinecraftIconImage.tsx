import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { MinecraftServerIcon } from "@shared/types";

/** Both cards and the workspace use the same fallback without extra card requests. */
export function MinecraftIconImage({
  icon,
  fallback = null,
}: {
  icon?: MinecraftServerIcon | null;
  fallback?: ReactNode;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState("");
  const content = icon?.contentBase64;
  if (
    !content ||
    content.length > 7_000_000 ||
    !content.startsWith("iVBORw0KGgo")
  )
    return fallback;
  const url = `data:image/png;base64,${content}`;
  if (failed === url) return fallback;
  return (
    <img
      src={url}
      alt=""
      title={t("services.minecraftTools.currentIcon")}
      onError={() => setFailed(url)}
      className="size-full rounded-2xl object-contain [image-rendering:pixelated]"
    />
  );
}
