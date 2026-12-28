import { pendingArtworkEggs } from "../repository/pendingArtworkEggs";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ArtworkAsset, ArtworkChoice } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { useArtworkLibrary } from "./useArtworkLibrary";
import { ArtworkNavigation, type ArtworkTab } from "./ArtworkNavigation";
import { ArtworkAssets } from "./ArtworkAssets";
import { ArtworkUpload } from "./ArtworkUpload";
import { ArtworkAssignmentCard } from "../assignments/ArtworkAssignmentCard";
import {
  sourceTarget,
  matchesArtworkEgg,
  targetDetails,
} from "../assignments/artworkTargets";
import { RepositoryArtwork } from "../repository/RepositoryArtwork";
import { RepositoryArtworkDownloads } from "../repository/RepositoryArtworkDownloads";
import { ArtworkPreviewDialog } from "../preview/ArtworkPreviewDialog";
export function ArtworkLibraryScreen() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const query = useArtworkLibrary();
  const canEdit = !!useAuthStore((state) => state.user)?.permissions.includes(
    "settings:manage",
  );
  const tab: ArtworkTab =
    params.get("tab") === "library"
      ? "library"
      : params.get("tab") === "repositories"
        ? "repositories"
        : "assignments";
  const eggId = params.get("eggId") ?? undefined,
    search = params.get("q") ?? "",
    kind = params.get("kind") ?? "",
    status = params.get("status") ?? "";
  const [upload, setUpload] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [preview, setPreview] = useState<ArtworkAsset | ArtworkChoice | null>(
    null,
  );
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const library = query.data;
  const canImport = !!useAuthStore((state) => state.user)?.permissions.some(
    (permission) => ["egg:manage", "settings:manage"].includes(permission),
  );
  const pending = library
    ? pendingArtworkEggs(library).filter(
        (egg) =>
          (!eggId || egg.id === eggId) &&
          !status &&
          (!kind ||
            egg.artwork?.targetKeys.some(
              (key) =>
                (JSON.parse(key).length === 4 ? "PROFILE" : "EGG") ===
                kind.replace(/_SOURCE$/, ""),
            )) &&
          `${egg.name} ${egg.repositoryName ?? ""}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      )
    : [];
  const choices =
    library?.choices.filter((choice) => {
      if (
        (tab === "repositories" && !sourceTarget(choice)) ||
        (kind &&
          (tab === "repositories"
            ? choice.targetKind
            : choice.targetKind.replace(/_SOURCE$/, "")) !== kind) ||
        !matchesArtworkEgg(choice, library, eggId)
      )
        return false;
      if (
        (status === "default" && (!choice.isDefault || !choice.isEnabled)) ||
        (status === "available" && !choice.isEnabled) ||
        (status === "hidden" && choice.isEnabled)
      )
        return false;
      return `${choice.name} ${targetDetails(choice, library).name}`
        .toLowerCase()
        .includes(search.toLowerCase());
    }) ?? [];
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t("appearance.artwork")}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">
            {t("appearance.artworkUi.intro")}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setUpload(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm"
            >
              <Upload size={16} />
              {t("appearance.upload")}
            </button>
            <Link
              to={`/admin/artwork/new${eggId ? `?eggId=${encodeURIComponent(eggId)}` : ""}`}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Plus size={17} />
              {t("appearance.addChoice")}
            </Link>
          </div>
        )}
      </header>
      <ArtworkNavigation tab={tab} eggId={eggId} />
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert">
          {t("appearance.failed")}{" "}
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="ml-3 text-primary"
          >
            {t("appearance.artworkUi.retry")}
          </button>
        </p>
      )}
      {library && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <input
              aria-label={t("appearance.search")}
              placeholder={t("appearance.search")}
              value={search}
              onChange={(event) => filter("q", event.target.value)}
              className="min-w-[180px] flex-1 rounded-xl border border-border-subtle bg-surface p-3 text-sm"
            />
            {tab !== "library" && (
              <>
                <select
                  aria-label={t("appearance.target")}
                  value={kind}
                  onChange={(event) => filter("kind", event.target.value)}
                  className="rounded-xl border border-border-subtle bg-surface p-3 text-sm"
                >
                  <option value="">{t("appearance.all")}</option>
                  {(tab === "repositories"
                    ? ["EGG_SOURCE", "PROFILE_SOURCE"]
                    : ["CATEGORY", "EGG", "PROFILE", "SERVICE"]
                  ).map((value) => (
                    <option key={value} value={value}>
                      {t(`appearance.targets.${value}`)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t("appearance.artworkUi.status")}
                  value={status}
                  onChange={(event) => filter("status", event.target.value)}
                  className="rounded-xl border border-border-subtle bg-surface p-3 text-sm"
                >
                  <option value="">
                    {t("appearance.artworkUi.allStatuses")}
                  </option>
                  <option value="default">
                    {t("appearance.artworkUi.default")}
                  </option>
                  <option value="available">
                    {t("appearance.artworkUi.available")}
                  </option>
                  <option value="hidden">{t("appearance.hidden")}</option>
                </select>
                <select
                  aria-label={t("appearance.targets.EGG")}
                  value={eggId ?? ""}
                  onChange={(event) => filter("eggId", event.target.value)}
                  className="max-w-full rounded-xl border border-border-subtle bg-surface p-3 text-sm"
                >
                  <option value="">{t("appearance.artworkUi.allEggs")}</option>
                  {library.eggs.map((egg) => (
                    <option key={egg.id} value={egg.id}>
                      {egg.name} · {egg.version}
                    </option>
                  ))}
                </select>
                <InfoTip label={t("appearance.artworkUi.inheritance")}>
                  {t("appearance.hierarchy")}
                </InfoTip>
              </>
            )}
            {(search || kind || status || eggId) && (
              <button
                type="button"
                onClick={() => setParams({ tab })}
                className="text-xs text-primary"
              >
                {t("appearance.artworkUi.clearFilters")}
              </button>
            )}
          </div>
          {tab !== "library" && (
            <RepositoryArtworkDownloads eggs={pending} canImport={canImport} />
          )}
          {tab === "library" ? (
            <ArtworkAssets
              library={library}
              search={search}
              canEdit={canEdit}
              onPreview={setPreview}
            />
          ) : tab === "repositories" ? (
            <RepositoryArtwork
              hasPending={pending.length > 0}
              filtered={!!(search || kind || status || eggId)}
              choices={choices}
              library={library}
              canEdit={canEdit}
              onPreview={setPreview}
            />
          ) : (
            <div className="space-y-7">
              {!choices.length && !pending.length && (
                <p className="rounded-2xl border border-dashed border-border-subtle p-8 text-center text-sm text-text-secondary">
                  {t("appearance.artworkUi.noAssignments")}
                </p>
              )}
              {["CATEGORY", "EGG", "PROFILE", "SERVICE"].map((group) => {
                const rows = choices.filter(
                  (choice) =>
                    choice.targetKind.replace(/_SOURCE$/, "") === group,
                );
                return rows.length ? (
                  <section key={group} className="space-y-3">
                    <h2 className="flex items-center gap-2 text-lg font-semibold">
                      {t(`appearance.targets.${group}`)}{" "}
                      <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-xs text-primary">
                        {rows.length}
                      </span>
                    </h2>
                    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                      {rows.map((choice) => (
                        <ArtworkAssignmentCard
                          key={choice.id}
                          choice={choice}
                          library={library}
                          canEdit={canEdit}
                          onPreview={() => setPreview(choice)}
                        />
                      ))}
                    </div>
                  </section>
                ) : null;
              })}
            </div>
          )}
          <ArtworkPreviewDialog
            item={preview}
            library={library}
            onClose={() => setPreview(null)}
          />
        </>
      )}
      <Modal
        open={upload}
        busy={uploadBusy}
        title={t("appearance.upload")}
        description={t("appearance.artworkUi.uploadDoesNotAssign")}
        onClose={() => setUpload(false)}
      >
        <ArtworkUpload
          onBusyChange={setUploadBusy}
          disabled={!canEdit}
          onUploaded={() => {
            setUpload(false);
            filter("tab", "library");
          }}
        />
      </Modal>
    </div>
  );
}
