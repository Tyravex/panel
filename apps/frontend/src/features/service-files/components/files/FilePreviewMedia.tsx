import { useEffect, useRef } from "react";

export function FilePreviewMedia({
  binary,
  mime,
  name,
}: {
  binary: Blob;
  mime: string;
  name: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const target = mime === "application/pdf" ? frame.current : image.current;
    if (!target) return;
    // Uploaded Blobs may use application/octet-stream; use the expected preview MIME.
    const url = URL.createObjectURL(new Blob([binary], { type: mime }));
    target.src = url;
    return () => {
      target.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [binary, mime]);
  return mime === "application/pdf" ? (
    <iframe
      ref={frame}
      title={name}
      className="h-full min-h-[350px] w-full rounded-lg bg-white"
    />
  ) : (
    <img
      ref={image}
      alt={name}
      className="max-h-full max-w-full object-contain"
    />
  );
}
