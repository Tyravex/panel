import { requiresPanelAttribution, type PanelBranding } from "@shared/types";
import { usePanelBranding } from "@/shared/branding/branding";
import { FooterLinks } from "./FooterLinks";
import { FooterCopyright } from "./FooterCopyright";
import { FooterAttribution } from "./FooterAttribution";

export function FooterContent({
  branding,
  includeLinks = true,
  preview = false,
  className = "flex flex-col items-center gap-2",
  year,
}: {
  branding?: PanelBranding;
  includeLinks?: boolean;
  preview?: boolean;
  className?: string;
  year?: number;
}) {
  const current = usePanelBranding();
  const value = branding ?? current;
  return (
    <div className={className}>
      {includeLinks && (
        <FooterLinks links={value.footerLinks} preview={preview} />
      )}
      <FooterCopyright year={year} />
      <FooterAttribution visible={requiresPanelAttribution(value)} />
    </div>
  );
}
