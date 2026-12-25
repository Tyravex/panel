import type { PanelReleaseStatus } from "@shared/types";
import { ExternalLink, FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UpdateSurface, updateButton } from "./UpdateSurface";
import { ReadOnlyMarkdown } from "@/shared/ui/markdown/ReadOnlyMarkdown";
export function UpdateReleaseNotes({
  release,
}: {
  release?: PanelReleaseStatus["latest"];
}) {
  const { t, i18n } = useTranslation();
  return (
    <UpdateSurface
      title={t("panelUpdates.workspace.releaseNotes")}
      icon={FileText}
      actions={
        release && (
          <span className="rounded-full bg-primary/15 px-3 py-1 font-mono text-xs text-primary">
            {release.version}
          </span>
        )
      }
    >
      {!release ? (
        <p className="text-sm text-text-secondary">
          {t("panelUpdates.noNotes")}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-text-secondary">
            <span>
              {t(
                release.prerelease
                  ? "panelUpdates.workspace.prerelease"
                  : "panelUpdates.channels.stable",
              )}
            </span>
            <time dateTime={release.publishedAt}>
              {new Date(release.publishedAt).toLocaleDateString(
                i18n.resolvedLanguage,
              )}
            </time>
          </div>
          <div className="max-h-96 min-w-0 overflow-auto rounded-xl bg-background/50 p-4">
            {release.notes ? (
              <ReadOnlyMarkdown>{release.notes}</ReadOnlyMarkdown>
            ) : (
              <p className="text-sm text-text-secondary">
                {t("panelUpdates.noNotes")}
              </p>
            )}
          </div>
          <a
            className={updateButton}
            href={release.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("panelUpdates.github")}
            <ExternalLink size={14} />
          </a>
        </>
      )}
    </UpdateSurface>
  );
}
