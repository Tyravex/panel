import { useTranslation } from 'react-i18next';
import { BrandMark } from "@/shared/ui/BrandMark";
import { PoweredByTyravex } from '@/shared/ui/PoweredByTyravex';
import { usePanelBranding } from '@/shared/branding/branding';
import { PanelFooterLinks } from '@/shared/ui/PanelFooterLinks';

export const Footer = () => {
  const { t } = useTranslation();
  const { panelName, showPoweredBy } = usePanelBranding();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-border-subtle bg-surface/50 px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <BrandMark decorative className="size-7" />

          <span title={panelName} className="min-w-0 break-words text-sm font-semibold tracking-tight text-text-primary">
            {panelName}
          </span>
        </div>

        <div className="flex flex-col items-center gap-1 sm:items-end">
          <PanelFooterLinks />
          <p className="text-xs text-text-secondary">
            {showPoweredBy ? t('adminSettings.branding.copyright', { year: currentYear, name: panelName }) : t('common.copyright', { year: currentYear })}
          </p>
          <PoweredByTyravex />
        </div>
      </div>
    </footer>
  );
};
