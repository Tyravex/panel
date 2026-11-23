import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAdminEgg } from "@/features/eggs/hooks/useAdminEgg";
import { EggActivationCard } from "@/features/eggs/components/EggActivationCard";
import { EggManifestEditor } from "@/features/eggs/components/EggManifestEditor";
import { EggArtworkPanel } from "@/features/artwork/eggs/EggArtworkPanel";

export const AdminEggEditPage = () => {
  const { id } = useParams();
  const { t } = useTranslation();
  const { egg, error, loading, refresh } = useAdminEgg(id);
  return (
    <div className="space-y-6">
      <Link to={`/admin/eggs/${id}`}>← {t("eggs.details")}</Link>
      <h1 className="text-3xl font-bold">{t("eggs.activation.manageTitle")}</h1>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">{t("common.loading")}</p>}
      {egg && (
        <>
          <EggActivationCard
            egg={egg}
            refreshing={loading}
            onChanged={refresh}
          />
          <EggArtworkPanel eggId={egg.id} />
          <section className="space-y-3">
            <h2 className="text-2xl font-semibold">
              {t("eggs.activation.newVersionTitle")}
            </h2>
            <p className="text-text-secondary">
              {t("eggs.activation.newVersionHelp")}
            </p>
            <EggManifestEditor key={egg.id} egg={egg} />
          </section>
        </>
      )}
    </div>
  );
};
