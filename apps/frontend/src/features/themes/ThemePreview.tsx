import { Bot, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { themeStyle, type ThemeTokens } from "./theme";
import { usePanelBranding } from "@/shared/branding/branding";
export function ThemePreview({ tokens }: { tokens: ThemeTokens }) {
  const { t } = useTranslation();
  const { panelName } = usePanelBranding();
  return (
    <div
      style={themeStyle(tokens)}
      className="overflow-hidden rounded-2xl border border-border-subtle bg-background text-text-primary"
    >
      <div className="flex items-center justify-between border-b border-border-subtle bg-surface p-4">
        <span className="flex items-center gap-2 font-semibold">
          <Bot size={20} className="text-primary" />
          {panelName}
        </span>
        <span className="size-2 rounded-full bg-status-success" />
      </div>
      <div className="space-y-3 p-4">
        <div className="h-2 w-2/3 rounded bg-text-secondary/30" />
        <div className="rounded-xl border border-border-subtle bg-surface-elevated p-3 font-mono text-xs text-text-secondary">
          $ {t("appearance.previewConsole")}
        </div>
        <span className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-background">
          <Play size={12} />
          {t("appearance.previewButton")}
        </span>
      </div>
    </div>
  );
}
