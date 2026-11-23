import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { api } from "@/shared/api/client";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { ArtworkPreview } from "./ArtworkPreview";
import type { ServiceArtwork } from "./artwork.api";
export function useServiceArtwork(serviceId: string) {
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  return useQuery({
    queryKey: ["service-artwork", userId, session, serviceId],
    queryFn: async ({ signal }) =>
      (
        await api.get<ServiceArtwork>(
          `/services/${encodeURIComponent(serviceId)}/artwork`,
          { signal },
        )
      ).data,
    enabled: !!userId && !!serviceId,
    staleTime: 30000,
  });
}
export function ServiceArtworkPicker({ serviceId }: { serviceId: string }) {
  const { t } = useTranslation();
  const query = useServiceArtwork(serviceId);
  const client = useQueryClient();
  const [draft, setDraft] = useState<string | null | undefined>();
  const selected = draft === undefined ? query.data?.selectedChoiceId : draft;
  const dirty = draft !== undefined && draft !== query.data?.selectedChoiceId;
  const guard = useUnsavedChanges(dirty);
  const save = useMutation({
    mutationFn: async (choiceId: string | null) =>
      (
        await api.patch<ServiceArtwork>(
          `/services/${encodeURIComponent(serviceId)}/artwork`,
          { choiceId },
        )
      ).data,
    onSuccess: async () => {
      guard.markSaved();
      await client.invalidateQueries({ queryKey: ["service-artwork"] });
      setDraft(undefined);
    },
  });
  const candidate = selected
    ? (query.data?.choices.find((choice) => choice.id === selected) ??
      query.data?.effective)
    : (query.data?.defaultChoice ?? query.data?.effective);
  const preview = candidate
    ? {
        ...candidate,
        bannerAssetId:
          candidate.bannerAssetId ??
          query.data?.defaultChoice?.bannerAssetId ??
          null,
        iconAssetId:
          candidate.iconAssetId ??
          query.data?.defaultChoice?.iconAssetId ??
          null,
      }
    : null;
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="text-xl font-semibold">{t("appearance.artwork")}</h2>
      <p className="text-sm text-text-secondary">
        {t("appearance.artworkUserDescription")}
      </p>
      <p className="text-xs text-text-secondary">
        {t("appearance.eggInheritance")}
      </p>
      {(query.isError || save.isError) && (
        <p role="alert" className="text-status-danger">
          {t("appearance.failed")}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      <button
        disabled={save.isPending || !query.data}
        aria-pressed={selected === null}
        onClick={() => setDraft(null)}
        className="rounded-xl border border-border-subtle px-4 py-2"
      >
        {t("appearance.useDefault")}
      </button>
      {query.data?.choices.length === 0 && (
        <p className="text-sm text-text-secondary">
          {t("appearance.noArtwork")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {query.data?.choices.map((choice) => (
          <button
            key={choice.id}
            aria-label={choice.name}
            disabled={save.isPending}
            aria-pressed={selected === choice.id}
            onClick={() => setDraft(choice.id)}
            className={`rounded-2xl border p-2 text-left ${selected === choice.id ? "border-primary" : "border-border-subtle"}`}
          >
            <ArtworkPreview {...choice} />
            <p className="mt-2 text-xs text-text-secondary">
              {t(`appearance.targets.${choice.targetKind}`)}
            </p>
          </button>
        ))}
      </div>
      {preview && (
        <div className="max-w-xl space-y-2">
          <p className="text-sm text-text-secondary">
            {t("appearance.preview")}
          </p>
          <ArtworkPreview {...preview} />
        </div>
      )}
      <button
        disabled={!dirty || save.isPending}
        onClick={() => save.mutate(selected ?? null)}
        className="rounded-xl bg-primary px-4 py-2 font-semibold text-background disabled:opacity-50"
      >
        {t("appearance.save")}
      </button>
      {save.isSuccess && !dirty && (
        <p role="status" className="text-status-success">
          {t("appearance.saved")}
        </p>
      )}
    </section>
  );
}
