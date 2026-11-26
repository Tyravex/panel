import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { PanelFooterLink } from '@shared/types';
import { usePanelBranding } from '@/shared/branding/branding';
export function PanelFooterLinks({ links, preview = false }: { links?: PanelFooterLink[]; preview?: boolean }) {
  const branding = usePanelBranding(); const { t } = useTranslation(); const items = links ?? branding.footerLinks ?? [];
  if (!items.length) return null;
  return <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">{items.map((link) => {
    const label = t(`adminSettings.branding.footerLabels.${link.kind}`); const className = 'text-text-secondary hover:text-primary';
    return preview ? <span key={link.kind} className={className}>{label}</span> : link.url.startsWith('/') ? <Link key={link.kind} to={link.url} className={className}>{label}</Link> : <a key={link.kind} href={link.url} target="_blank" rel="noopener noreferrer" className={className}>{label}</a>;
  })}</div>;
}
