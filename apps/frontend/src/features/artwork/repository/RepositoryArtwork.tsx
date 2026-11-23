import { useTranslation } from "react-i18next";
import type { ArtworkChoice, ArtworkLibrary } from "@shared/types";
import { ArtworkAssignmentCard } from "../assignments/ArtworkAssignmentCard";
export function RepositoryArtwork({
  choices,
  library,
  canEdit,
  onPreview,
  hasPending = false,
  filtered = false,
}: {
  choices: ArtworkChoice[];
  library: ArtworkLibrary;
  canEdit: boolean;
  onPreview: (choice: ArtworkChoice) => void;
  hasPending?: boolean;
  filtered?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <section className="space-y-4">
      <p className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-text-secondary">
        {t("appearance.artworkUi.repositoryHelp")}
      </p>
      {!choices.length ? (
        !hasPending && (
          <p className="rounded-2xl border border-dashed border-border-subtle p-8 text-center text-text-secondary">
            {t(
              filtered
                ? "appearance.artworkUi.noRepositoryMatches"
                : "appearance.artworkUi.noRepository",
            )}
          </p>
        )
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {choices.map((choice) => (
            <ArtworkAssignmentCard
              key={choice.id}
              choice={choice}
              library={library}
              canEdit={canEdit}
              onPreview={() => onPreview(choice)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
