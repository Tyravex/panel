import { CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ThemeTokens } from "../theme";
import { paletteHex, themeContrast } from "../lib/contrast";

export function ThemeContrastPanel({ tokens }: { tokens: ThemeTokens }) {
  const { t, i18n } = useTranslation();
  const checks = themeContrast(tokens),
    warnings = checks.filter((check) => !check.passed).length;
  const number = new Intl.NumberFormat(i18n.resolvedLanguage ?? i18n.language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const label = (foreground: string) =>
    foreground === "whiteButtonText"
      ? t("appearance.contrast.whiteButtonText")
      : t(`appearance.colors.${foreground}`);
  return (
    <section
      aria-label={t("appearance.contrast.title")}
      className="space-y-3 rounded-xl border border-border-subtle bg-background/40 p-3"
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Info size={16} aria-hidden="true" />
        {t("appearance.contrast.title")}
      </h3>
      <p className="text-xs leading-5 text-text-secondary">
        {t("appearance.contrast.help")}
      </p>
      <p
        role="status"
        aria-live="polite"
        className={`flex items-center gap-2 text-xs ${warnings ? "text-status-warning" : "text-status-success"}`}
      >
        {warnings ? (
          <TriangleAlert size={15} aria-hidden="true" />
        ) : (
          <CheckCircle2 size={15} aria-hidden="true" />
        )}
        {t(
          warnings
            ? "appearance.contrast.warnings"
            : "appearance.contrast.passed",
          { count: warnings },
        )}
      </p>
      <div className="overflow-x-auto rounded-lg border border-border-subtle">
        <table className="w-full text-left text-xs">
          <thead className="bg-surface text-text-secondary">
            <tr>
              <th scope="col" className="p-2">
                {t("appearance.contrast.pair")}
              </th>
              <th scope="col" className="p-2">
                {t("appearance.contrast.ratio")}
              </th>
              <th scope="col" className="p-2">
                {t("appearance.contrast.minimum")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {checks.map((check) => (
              <tr key={check.id}>
                <th scope="row" className="p-2 font-normal">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="shrink-0 rounded px-1.5 py-1 font-semibold"
                      style={{
                        color: paletteHex(check.foregroundColor) ?? undefined,
                        backgroundColor:
                          paletteHex(check.backgroundColor) ?? undefined,
                      }}
                    >
                      Aa
                    </span>
                    <span>
                      {label(check.foreground)} / {label(check.background)}
                    </span>
                  </span>
                </th>
                <td
                  className={`whitespace-nowrap p-2 font-mono ${check.passed ? "text-status-success" : "text-status-warning"}`}
                >
                  <span className="sr-only">
                    {t(
                      check.passed
                        ? "appearance.contrast.meets"
                        : "appearance.contrast.review",
                    )}{" "}
                  </span>
                  {check.ratio === null
                    ? t("appearance.contrast.invalid")
                    : `${number.format(check.ratio)}:1`}
                </td>
                <td className="whitespace-nowrap p-2 text-text-secondary">
                  {check.minimum}:1{" "}
                  <span className="block text-[10px]">
                    {t(
                      check.minimum === 4.5
                        ? "appearance.contrast.text"
                        : "appearance.contrast.interface",
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {t("appearance.contrast.scope")}
      </p>
    </section>
  );
}
