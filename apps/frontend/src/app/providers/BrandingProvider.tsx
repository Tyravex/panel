import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  defaultBranding,
  PanelBrandingContext,
  PANEL_BRANDING_QUERY_KEY,
} from "@/shared/branding/branding";
import {
  brandingAssetUrl,
  getPublicBranding,
} from "@/shared/branding/branding.api";

export function BrandingProvider({ children }: { children: ReactNode }) {
  const { data = defaultBranding } = useQuery({
    queryKey: PANEL_BRANDING_QUERY_KEY,
    queryFn: ({ signal }) => getPublicBranding(signal),
    staleTime: 60_000,
    retry: false,
    refetchInterval: (query) => (query.state.error ? false : 60_000),
  });

  useEffect(() => {
    const originalTitle = document.title;
    document.title = data.panelName;
    const restore: Array<() => void> = [];
    for (const [rel, href, sizes] of [
      [
        "icon",
        brandingAssetUrl(data.iconUrl, 32) ?? "/branding/tyravex-symbol.png",
        "32x32",
      ],
      [
        "apple-touch-icon",
        brandingAssetUrl(data.iconUrl, 180) ?? "/branding/tyravex-symbol.png",
        "180x180",
      ],
    ]) {
      const existing = document.head.querySelector<HTMLLinkElement>(
        `link[rel="${rel}"]`,
      );
      const link = existing ?? document.createElement("link");
      const previous = {
        href: link.getAttribute("href"),
        sizes: link.getAttribute("sizes"),
        type: link.getAttribute("type"),
      };
      link.rel = rel;
      link.href = href;
      link.type = "image/png";
      link.setAttribute("sizes", sizes);
      if (!existing) document.head.append(link);
      restore.push(() => {
        if (!existing) {
          link.remove();
          return;
        }
        for (const [attribute, value] of Object.entries(previous)) {
          if (value === null) link.removeAttribute(attribute);
          else link.setAttribute(attribute, value);
        }
      });
    }
    return () => {
      document.title = originalTitle;
      restore.forEach((reset) => reset());
    };
  }, [data.panelName, data.iconUrl]);

  return (
    <PanelBrandingContext.Provider value={data}>
      {children}
    </PanelBrandingContext.Provider>
  );
}
