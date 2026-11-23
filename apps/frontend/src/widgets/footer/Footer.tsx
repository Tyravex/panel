import { useTranslation } from 'react-i18next';
import { BrandMark } from "@/shared/ui/BrandMark";

export const Footer = () => {
  const { t } = useTranslation();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-border-subtle bg-surface/50 px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
        <div className="flex items-center gap-2">
          <BrandMark decorative className="size-7" />

          <span className="text-sm font-semibold tracking-tight text-text-primary">
            Tyravex
          </span>
        </div>

        <p className="text-xs text-text-secondary">
          {t('common.copyright', { year: currentYear })}
        </p>
      </div>
    </footer>
  );
};
