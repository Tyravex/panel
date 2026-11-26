import { usePanelBranding } from "@/shared/branding/branding";

export function PoweredByTyravex({ visible }: { visible?: boolean }) {
  const { showPoweredBy } = usePanelBranding();
  if (!(visible ?? showPoweredBy)) return null;
  return (
    <span className="text-xs text-text-secondary">
      Powered by{" "}
      <span className="font-semibold text-text-primary">Tyravex</span>
    </span>
  );
}
