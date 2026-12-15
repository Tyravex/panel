import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { usePanelBranding } from '@/shared/branding/branding';

export const TyravexLogo = () => {
  const { panelName, logoUrl } = usePanelBranding();
  return (
  <div className="flex min-w-0 flex-wrap items-center gap-4">
    <BrandMark decorative variant="detailed" className={logoUrl ? 'h-20 max-w-56' : 'size-20'} />

    <span className="max-w-full break-words text-4xl font-bold tracking-tight sm:text-5xl">
      {panelName}
    </span>
  </div>
  );
};
