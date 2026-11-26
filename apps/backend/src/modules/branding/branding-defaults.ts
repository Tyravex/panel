import {
  createDefaultPanelFooterLinks,
  DEFAULT_PANEL_NAME,
  normalizePanelFooterLinks,
} from '@shared/types';

/** Explicit operator action only: never refill values during regular reads or saves. */
export function fillEmptyBrandingDefaults(current: {
  shortName: string | null;
  footerLinks: unknown;
}) {
  const existing = normalizePanelFooterLinks(current.footerLinks);
  if (!existing)
    throw new Error(
      'Existing branding links are invalid; refusing to replace them.',
    );
  const defaults = createDefaultPanelFooterLinks();
  return {
    shortName: current.shortName?.trim()
      ? current.shortName
      : DEFAULT_PANEL_NAME,
    footerLinks: defaults.map(
      (fallback) =>
        existing.find((link) => link.kind === fallback.kind) ?? fallback,
    ),
  };
}
