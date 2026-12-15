import { useState } from "react";
export function Avatar({
  src,
  name,
  className = "size-16",
  variant = "soft",
}: {
  src?: string | null;
  name: string;
  className?: string;
  variant?: "soft" | "solid";
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const allowed =
    src &&
    (/^data:image\/(webp|png|jpeg);base64,/.test(src) ||
      src.startsWith("https://") ||
      (src.startsWith("/") && !src.startsWith("//")));
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl font-semibold ${variant === "solid" ? "bg-primary text-white" : "bg-primary/15 text-primary"} ${className}`}
    >
      {allowed && src !== failed ? (
        <img
          src={src}
          alt={name}
          className="size-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
