import {
  PANEL_DOCUMENTATION_URL,
  panelFooterLinkKinds,
  type PanelFooterLink,
} from "./branding.types";

/** Footer links navigate in the browser; credentials and executable URL schemes are never accepted. */
export function normalizePanelFooterLinks(
  value: unknown,
): PanelFooterLink[] | null {
  if (!Array.isArray(value) || value.length > panelFooterLinkKinds.length)
    return null;
  const result: PanelFooterLink[] = [];
  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      Object.keys(item).length !== 2 ||
      !panelFooterLinkKinds.includes(item.kind) ||
      typeof item.url !== "string" ||
      result.some((link) => link.kind === item.kind)
    )
      return null;
    let url = item.url.trim();
    if (!url || url.length > 2048 || /[\p{Cc}\p{Cf}\\]/u.test(url)) return null;
    try {
      if (url.startsWith("/") && !url.startsWith("//")) {
        if (
          new URL(url, "https://panel.invalid").origin !==
          "https://panel.invalid"
        )
          return null;
      } else {
        const target = new URL(url);
        if (
          !["https:", "http:"].includes(target.protocol) ||
          target.username ||
          target.password
        )
          return null;
        url = target.href;
      }
    } catch {
      return null;
    }
    // Older installations saved the former built-in documentation location. Preserve custom links.
    if (
      item.kind === "documentation" &&
      /^https:\/\/github\.com\/Tyravex\/panel\/(?:tree\/main\/docs|blob\/main\/docs\/README\.md)\/?$/.test(
        url,
      )
    )
      url = PANEL_DOCUMENTATION_URL;
    result.push({ kind: item.kind, url });
  }
  return result.sort(
    (a, b) =>
      panelFooterLinkKinds.indexOf(a.kind) -
      panelFooterLinkKinds.indexOf(b.kind),
  );
}
