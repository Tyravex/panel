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
  return (
    <img
      src={brandImages[variant]}
      alt={decorative ? "" : "Tyravex"}
      aria-hidden={decorative || undefined}
      draggable={false}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
