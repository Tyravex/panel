import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Image, Layers, GitBranch } from "lucide-react";
export type ArtworkTab = "assignments" | "library" | "repositories";
export function ArtworkNavigation({
  tab,
  eggId,
}: {
  tab: ArtworkTab;
  eggId?: string;
}) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("appearance.artwork")}
      className="flex gap-2 overflow-x-auto rounded-2xl border border-border-subtle bg-surface p-2"
    >
      {(["assignments", "library", "repositories"] as const).map((id) => {
        const Icon =
          id === "assignments" ? Layers : id === "library" ? Image : GitBranch;
        const params = new URLSearchParams({
          tab: id,
          ...(eggId ? { eggId } : {}),
        });
        return (
          <Link
            key={id}
            to={`/admin/artwork?${params}`}
            aria-current={tab === id ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-3 text-sm ${tab === id ? "bg-primary/15 font-semibold text-primary" : "text-text-secondary hover:bg-white/5"}`}
          >
            <Icon size={17} />
            {t(`appearance.artworkUi.tabs.${id}`)}
          </Link>
        );
      })}
    </nav>
  );
}
