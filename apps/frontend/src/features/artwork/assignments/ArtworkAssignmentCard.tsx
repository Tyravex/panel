import { Link } from "react-router-dom";
import { Eye, Pencil, Copy, GitBranch } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ArtworkChoice, ArtworkLibrary } from "@shared/types";
import { ArtworkPreview } from "../ArtworkPreview";
import { sourceTarget, targetDetails } from "./artworkTargets";
import { ArtworkChoiceRemoval } from "./ArtworkChoiceRemoval";
export function ArtworkAssignmentCard({
  choice,
  library,
  canEdit,
  onPreview,
}: {
  choice: ArtworkChoice;
  library: ArtworkLibrary;
  canEdit: boolean;
  onPreview: () => void;
}) {
  const { t } = useTranslation();
  const target = targetDetails(choice, library);
  const source = sourceTarget(choice);
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <ArtworkPreview {...choice} />
      <div className="flex flex-1 flex-col gap-4 p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
            {t(`appearance.targets.${choice.targetKind}`)}
          </p>
          <p className="mt-1 break-words text-sm font-semibold">
            {target.name}
          </p>
          {target.repository && (
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-text-secondary">
              <GitBranch size={12} />
              {target.repository}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 text-[11px]">
          {source && (
            <span className="rounded-lg border border-primary/20 bg-primary/10 px-2 py-1 text-primary">
              {t("appearance.artworkUi.repository")}
            </span>
          )}
          <span
            className={`rounded-lg px-2 py-1 ${choice.isEnabled ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-200"}`}
          >
            {t(
              choice.isEnabled
                ? "appearance.artworkUi.available"
                : "appearance.hidden",
            )}
          </span>
          {choice.isDefault && choice.isEnabled && (
            <span className="rounded-lg bg-primary/10 px-2 py-1 text-primary">
              {t(
                source
                  ? "appearance.artworkUi.repositoryDefault"
                  : "appearance.artworkUi.default",
              )}
            </span>
          )}
        </div>
        <div className="mt-auto flex flex-wrap gap-3 border-t border-border-subtle pt-3 text-xs">
          {canEdit && <ArtworkChoiceRemoval choice={choice} />}
          <button
            type="button"
            onClick={onPreview}
            className="inline-flex items-center gap-1.5 text-primary"
          >
            <Eye size={14} />
            {t("appearance.artworkUi.openPreview")}
          </button>
          {canEdit && (
            <Link
              to={
                source
                  ? `/admin/artwork/new?sourceId=${encodeURIComponent(choice.id)}`
                  : `/admin/artwork/${encodeURIComponent(choice.id)}/edit`
              }
              className="inline-flex items-center gap-1.5 text-text-secondary hover:text-primary"
            >
              {source ? <Copy size={14} /> : <Pencil size={14} />}{" "}
              {t(source ? "appearance.artworkUi.createVariant" : "common.edit")}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
