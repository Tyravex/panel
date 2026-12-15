import { BrandMark } from "@/shared/ui/brand/BrandMark";
import { FooterContent } from "@/shared/ui/footer";
import { usePanelBranding } from "@/shared/branding/branding";

export const Footer = () => {
  const { panelName } = usePanelBranding();

  return (
    <footer className="w-full shrink-0 border-t border-border-subtle bg-surface/50 px-[var(--panel-page-gutter)] py-4 lg:py-3">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <BrandMark decorative className="size-7" />

          <span
            title={panelName}
            className="min-w-0 break-words text-sm font-semibold tracking-tight text-text-primary"
          >
            {panelName}
          </span>
        </div>

        <FooterContent className="flex flex-col items-center gap-2 sm:items-end" />
      </div>
    </footer>
  );
};
