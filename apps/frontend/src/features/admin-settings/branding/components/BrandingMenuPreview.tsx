import { Boxes, LayoutDashboard, Library, Settings, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

/** A miniature shell previews identity only; it does not pretend to show live system metrics. */
export function BrandingMenuPreview({
  name,
  shortName,
  logo,
  icon,
}: {
  name: string;
  shortName?: string;
  logo: string | null;
  icon: string | null;
}) {
  const { t } = useTranslation();
  const tiles = [
    { icon: Boxes, label: "adminSettings.personalization.editor.services" },
    { icon: Users, label: "adminSettings.tabs.users" },
    { icon: Library, label: "eggs.library" },
  ] as const;
  return (
    <div className="grid min-h-72 grid-cols-[84px_minmax(0,1fr)] bg-background sm:grid-cols-[112px_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4 border-r border-border-subtle bg-surface p-2.5">
        <div
          className="flex min-h-10 min-w-0 flex-wrap items-center gap-1.5"
          title={name}
        >
          {logo ? (
            <img
              src={logo}
              alt={name}
              className="max-h-9 w-full object-contain"
            />
          ) : (
            <>
              <img
                src={icon ?? "/branding/tyravex-symbol.png"}
                alt=""
                className="size-6 shrink-0 object-contain"
              />
              <span className="min-w-0 truncate text-xs font-bold">
                {shortName?.trim() || name}
              </span>
            </>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-1.5 rounded-lg bg-primary/15 p-2 text-primary">
          <LayoutDashboard size={14} className="shrink-0" aria-hidden="true" />
          <span className="truncate text-[10px]">
            {t("navigation.overview")}
          </span>
        </div>
        {[Boxes, Users, Library, Settings].map((Icon, index) => (
          <div
            key={index}
            className="flex items-center gap-2 p-1.5 text-text-secondary"
            aria-hidden="true"
          >
            <Icon size={13} className="shrink-0" />
            <span className="h-1.5 w-full rounded bg-text-secondary/20" />
          </div>
        ))}
      </div>
      <div className="min-w-0 space-y-3 p-3 sm:p-4">
        <p className="text-sm font-semibold">{t("navigation.overview")}</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {tiles.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-border-subtle bg-surface p-2"
            >
              <Icon
                size={16}
                className="shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="min-w-0 truncate text-[10px]">{t(label)}</span>
            </div>
          ))}
        </div>
        <div
          className="space-y-3 rounded-xl border border-border-subtle bg-surface p-3"
          aria-hidden="true"
        >
          {[1, 2, 3].map((index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="size-5 shrink-0 rounded bg-primary/10" />
              <span className="h-1.5 w-2/3 rounded bg-text-secondary/20" />
            </div>
          ))}
        </div>
        <span className="inline-flex rounded-lg bg-primary px-3 py-1.5 text-[10px] font-medium text-white">
          {t("adminSettings.personalization.editor.sampleAction")}
        </span>
      </div>
    </div>
  );
}
