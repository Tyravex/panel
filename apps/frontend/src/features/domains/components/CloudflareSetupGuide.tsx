import { useTranslation } from "react-i18next";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";

export function CloudflareSetupGuide({ configured }: { configured: boolean }) {
  const { t } = useTranslation();
  return (
    <details
      open={!configured}
      className="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-5"
    >
      <summary className="cursor-pointer font-semibold">
        {t("domains.cloudflare.setup")}{" "}
        <InfoTip label={t("domains.cloudflare.dnsOnly")}>
          {t("domains.cloudflare.proxyHelp")}
        </InfoTip>
      </summary>
      <ol className="ml-5 list-decimal space-y-3 text-sm text-text-secondary">
        <li>
          {t("domains.cloudflare.token")}{" "}
          <a
            href="https://developers.cloudflare.com/fundamentals/api/get-started/create-token/"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            {t("domains.cloudflare.documentation")}
          </a>
        </li>
        <li>{t("domains.cloudflare.permissions")}</li>
        <li>
          {t("domains.cloudflare.backend")}{" "}
          <code className="select-all rounded bg-background px-2 py-1 text-xs">
            DOMAIN_CLOUDFLARE_API_TOKEN
          </code>
        </li>
        <li>{t("domains.cloudflare.zone")}</li>
        <li>{t("domains.cloudflare.check")}</li>
      </ol>
      <p className="text-xs text-text-secondary">
        {t("domains.cloudflare.manualHelp")}
      </p>
    </details>
  );
}
