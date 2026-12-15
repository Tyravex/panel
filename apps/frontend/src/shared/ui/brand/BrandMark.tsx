import { useState } from "react";
import { usePanelBranding } from "@/shared/branding/branding";
import { brandingAssetUrl } from "@/shared/branding/branding.api";

const brandImages = {
  compact: "/branding/tyravex-symbol.png",
  detailed: "/branding/tyravex-logo.png",
  emblem: "/branding/tyravex-emblem.png",
} as const;

export function BrandMark({
  variant = "compact",
  className = "size-10",
  decorative = false,
}: {
  variant?: keyof typeof brandImages;
  className?: string;
  decorative?: boolean;
}) {
  const branding = usePanelBranding();
  const custom = brandingAssetUrl(
    variant === "detailed"
      ? (branding.logoUrl ?? branding.iconUrl)
      : branding.iconUrl,
  );
  const source = custom ?? brandImages[variant];
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <img
      src={failed === source ? brandImages[variant] : source}
      onError={() => setFailed(source)}
      alt={decorative ? "" : branding.panelName}
      aria-hidden={decorative || undefined}
      draggable={false}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
