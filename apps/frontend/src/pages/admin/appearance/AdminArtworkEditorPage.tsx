import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useArtworkLibrary } from "@/features/artwork/library/useArtworkLibrary";
import { ArtworkChoiceEditor } from "@/features/artwork/editor/ArtworkChoiceEditor";
import { sourceTarget } from "@/features/artwork/assignments/artworkTargets";
export function AdminArtworkEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const query = useArtworkLibrary();
  const canEdit = !!useAuthStore((state) => state.user)?.permissions.includes(
    "settings:manage",
  );
  const choice = query.data?.choices.find((item) => item.id === id);
  const sourceId = params.get("sourceId");
  const source = query.data?.choices.find((item) => item.id === sourceId);
  const invalid = (!!id && !choice) || (!!sourceId && !source);
  return (
    <div className="space-y-5">
      <Link to="/admin/artwork" className="text-sm text-primary">
        {t("appearance.artworkUi.back")}
      </Link>
      <h1 className="text-2xl font-bold">
        {t(id ? "appearance.artworkUi.editAssignment" : "appearance.addChoice")}
      </h1>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && <p role="alert">{t("appearance.failed")}</p>}
      {query.data &&
        (invalid ? (
          <p role="alert">{t("appearance.artworkUi.notFound")}</p>
        ) : choice && sourceTarget(choice) ? (
          <div className="rounded-2xl border border-border-subtle bg-surface p-5">
            <p>{t("appearance.artworkUi.repositoryHelp")}</p>
            <Link
              to={`/admin/artwork/new?sourceId=${encodeURIComponent(choice.id)}`}
              className="mt-4 inline-flex text-primary"
            >
              {t("appearance.artworkUi.createVariant")}
            </Link>
          </div>
        ) : (
          <ArtworkChoiceEditor
            key={`${id ?? "new"}:${sourceId ?? ""}`}
            library={query.data}
            choice={choice}
            source={source}
            canEdit={canEdit}
            initialEggId={params.get("eggId") ?? undefined}
            initialBannerId={params.get("bannerAssetId") ?? undefined}
            onSaved={() => navigate("/admin/artwork")}
            onCancel={() => navigate("/admin/artwork")}
          />
        ))}
    </div>
  );
}
