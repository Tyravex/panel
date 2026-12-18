import { useEffect, useState } from "react";
import { brandingAssetUrl } from "@/shared/branding/branding.api";

export function useBrandingPreview(
  choice: File | null | undefined,
  currentUrl: string | null,
): string | null {
  const [local, setLocal] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!(choice instanceof File)) return;
    const url = URL.createObjectURL(choice);
    // Blob URLs are external resources: publish after allocation and revoke on effect cleanup.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocal({ file: choice, url });
    return () => URL.revokeObjectURL(url);
  }, [choice]);
  if (choice instanceof File) return local?.file === choice ? local.url : null;
  return choice === null ? null : brandingAssetUrl(currentUrl);
}
