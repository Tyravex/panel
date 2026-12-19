import { ExternalLink, Package, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MinecraftExtensionSearchHit } from "@shared/types";

export function ExtensionCatalogCard({
  hit,
  installed,
  busy,
  onSelect,
}: {
  hit: MinecraftExtensionSearchHit;
  installed: boolean;
  busy: boolean;
  onSelect: () => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-border-subtle bg-surface">
      <div className="flex gap-3 p-4">
        <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-border-subtle bg-background text-primary">
          {hit.iconUrl ? (
            <img
              src={hit.iconUrl}
              alt=""
              className="h-full w-full object-contain"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          ) : (
            <Package size={23} />
          )}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold" title={hit.title}>
            {hit.title}
          </h3>
          <p className="mt-1 truncate text-xs text-text-secondary">
            {hit.author ?? "Modrinth"}
          </p>
          <span className="mt-1 inline-block text-[11px] text-primary">
            {t(`services.minecraftExtensions.kinds.${hit.kind}`)}
          </span>
        </div>
      </div>
      <p className="line-clamp-3 px-4 text-xs leading-5 text-text-secondary">
        {hit.description}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 p-4 text-xs text-text-secondary">
        <span>
          {hit.downloads !== undefined
            ? t("services.minecraftExtensions.downloads", {
                value: new Intl.NumberFormat(i18n.resolvedLanguage).format(
                  hit.downloads,
                ),
              })
            : "Modrinth"}
        </span>
        {installed && (
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <Check size={12} />
            {t("services.minecraftExtensions.catalogInstalled")}
          </span>
        )}
      </div>
      <footer className="flex flex-wrap gap-2 border-t border-border-subtle p-3">
        <button
          type="button"
          className="mc-primary"
          disabled={busy}
          onClick={onSelect}
        >
          {t("services.minecraftExtensions.chooseVersion")}
        </button>
        <a
          className="mc-button inline-flex items-center gap-1"
          href={`https://modrinth.com/${hit.kind}/${encodeURIComponent(hit.projectId)}`}
          target="_blank"
          rel="noreferrer"
        >
          {t("services.minecraftExtensions.project")}
          <ExternalLink size={12} />
        </a>
      </footer>
    </article>
  );
}
