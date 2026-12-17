import { useTranslation } from "react-i18next";
import { countryCodeForCountry } from "@/shared/lib/geography/countries";

/** Local SVG flags avoid sending the viewer's address to an external flag CDN. */
export function ServiceCardLocationFlag({
  country,
}: {
  country?: string | null;
}) {
  const { t, i18n } = useTranslation();
  const code = country ? countryCodeForCountry(country) : null;
  if (!code) return null;

  const name =
    new Intl.DisplayNames([i18n.resolvedLanguage ?? i18n.language ?? "en"], {
      type: "region",
    }).of(code) ?? country;
  const label = t("dashboard.cards.location", { country: name });
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`fi fi-${code.toLowerCase()} shrink-0 rounded-sm shadow-sm`}
      style={{ width: 20, height: 15 }}
    />
  );
}
