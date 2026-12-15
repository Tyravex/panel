import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ArtworkChoice, ArtworkLibrary } from "@shared/types";
import { api } from "@/shared/api/client";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { ArtworkAssetPicker } from "./ArtworkAssetPicker";
import { ArtworkLivePreview } from "../preview/ArtworkLivePreview";
import { initialArtworkDraft, draftPreview } from "./artworkDraft";
export function ArtworkChoiceEditor({
  library,
  choice,
  source,
  canEdit,
  initialEggId,
  initialBannerId,
  onSaved,
  onCancel,
}: {
  library: ArtworkLibrary;
  choice?: ArtworkChoice;
  source?: ArtworkChoice;
  canEdit: boolean;
  initialEggId?: string;
  initialBannerId?: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [draft, setDraft] = useState(() => {
    const value = initialArtworkDraft(library, choice, initialEggId, source);
    return initialBannerId &&
      library.assets.some((asset) => asset.id === initialBannerId)
      ? { ...value, bannerAssetId: initialBannerId }
      : value;
  });
  const [baseline] = useState(() => JSON.stringify(draft));
  const guard = useUnsavedChanges(JSON.stringify(draft) !== baseline);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = draftPreview(library, draft, choice?.id);
  const targets =
    draft.targetKind === "CATEGORY"
      ? library.categories
      : draft.targetKind === "SERVICE"
        ? library.services
        : library.eggs;
  const field =
    "mt-2 block w-full rounded-xl border border-border-subtle bg-background p-3 text-sm";
  return (
    <form
      className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || !canEdit) return;
        setBusy(true);
        setError("");
        const body = {
          ...draft,
          ...(choice ? { version: choice.version } : {}),
        };
        void (
          choice
            ? api.patch(
                `/admin/artwork/choices/${encodeURIComponent(choice.id)}`,
                body,
              )
            : api.post("/admin/artwork/choices", body)
        )
          .then(async () => {
            guard.markSaved();
            await client.invalidateQueries({ queryKey: ["admin-artwork"] });
            await client.invalidateQueries({ queryKey: ["service-artwork"] });
            onSaved();
          })
          .catch((reason) => setError(getApiErrorMessage(reason)))
          .finally(() => setBusy(false));
      }}
    >
      <div className="space-y-5">
        <fieldset
          disabled={busy || !canEdit}
          className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
        >
          <h2 className="text-lg font-semibold">
            1. {t("appearance.artworkUi.targetStep")}
          </h2>
          <label className="block text-sm">
            {t("appearance.name")}
            <input
              className={field}
              required
              maxLength={100}
              value={draft.name}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
            />
          </label>
          <label className="block text-sm">
            {t("appearance.target")}
            <select
              className={field}
              value={draft.targetKind}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  targetKind: event.target.value,
                  referenceId: "",
                  profileId: "",
                })
              }
            >
              {["CATEGORY", "EGG", "PROFILE", "SERVICE"].map((kind) => (
                <option key={kind} value={kind}>
                  {t(`appearance.targets.${kind}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {t(`appearance.targets.${draft.targetKind}`)}
            <select
              className={field}
              required
              value={draft.referenceId}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  referenceId: event.target.value,
                  profileId: "",
                })
              }
            >
              <option value="">{t("appearance.choose")}</option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.name}
                  {"version" in target ? ` · ${target.version}` : ""}
                  {"repositoryName" in target && target.repositoryName
                    ? ` · ${target.repositoryName}`
                    : ""}
                </option>
              ))}
            </select>
          </label>
          {draft.targetKind === "PROFILE" && (
            <label className="block text-sm">
              {t("appearance.targets.PROFILE")}
              <select
                className={field}
                required
                value={draft.profileId}
                onChange={(event) =>
                  setDraft({ ...draft, profileId: event.target.value })
                }
              >
                <option value="">{t("appearance.choose")}</option>
                {library.eggs
                  .find((egg) => egg.id === draft.referenceId)
                  ?.profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </fieldset>
        <fieldset
          disabled={busy || !canEdit}
          className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
        >
          <h2 className="text-lg font-semibold">
            2. {t("appearance.artworkUi.imagesStep")}
          </h2>
          {!draft.bannerAssetId && !draft.iconAssetId && (
            <p className="text-xs text-text-secondary">
              {t("appearance.errors.ARTWORK_ASSET_REQUIRED")}
            </p>
          )}
          {(["bannerAssetId", "iconAssetId"] as const).map((kind) => (
            <ArtworkAssetPicker
              key={kind}
              kind={kind}
              assets={library.assets}
              selected={draft[kind]}
              disabled={busy || !canEdit}
              onChange={(value) =>
                setDraft((current) => ({ ...current, [kind]: value }))
              }
            />
          ))}
        </fieldset>
        <fieldset
          disabled={busy || !canEdit}
          className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5"
        >
          <h2 className="text-lg font-semibold">
            3. {t("appearance.artworkUi.availabilityStep")}
          </h2>
          {(["isEnabled", "isDefault"] as const).map((key) => (
            <div className="flex items-center gap-2" key={key}>
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(event) =>
                    setDraft({ ...draft, [key]: event.target.checked })
                  }
                />
                {t(`appearance.${key}`)}
              </label>
              <InfoTip label={t(`appearance.${key}`)}>
                {t(`appearance.artworkUi.${key}Help`)}
              </InfoTip>
            </div>
          ))}
          <label className="block text-sm">
            {t("appearance.order")}
            <input
              type="number"
              min={-10000}
              max={10000}
              value={draft.sortOrder}
              onChange={(event) =>
                setDraft({ ...draft, sortOrder: Number(event.target.value) })
              }
              className={field}
            />
          </label>
        </fieldset>
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/25 p-4 text-sm text-rose-300"
          >
            {t(`appearance.errors.${error}`, {
              defaultValue: t("appearance.failed"),
            })}
          </p>
        )}
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={
              busy || !canEdit || (!draft.bannerAssetId && !draft.iconAssetId)
            }
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            {t("appearance.save")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => guard.requestAction(onCancel)}
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
          >
            {t("appearance.cancel")}
          </button>
        </div>
      </div>
      <aside className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 xl:sticky xl:top-20">
        <ArtworkLivePreview
          name={live.name}
          category={live.category}
          categoryKey={live.categoryKey}
          eggKey={live.eggKey}
          artwork={live.effective}
        />
        <div className="flex items-center gap-2 text-sm text-text-secondary">
          {t("appearance.artworkUi.inheritance")}
          <InfoTip label={t("appearance.artworkUi.inheritance")}>
            {t("appearance.hierarchy")}
          </InfoTip>
        </div>
        <dl className="space-y-2 text-xs">
          {(["bannerSource", "iconSource"] as const).map((key) => {
            const item = live[key];
            return (
              <div className="flex justify-between gap-3" key={key}>
                <dt className="text-text-secondary">
                  {t(
                    key === "bannerSource"
                      ? "appearance.bannerAssetId"
                      : "appearance.iconAssetId",
                  )}
                </dt>
                <dd className="text-right">
                  {item?.id === "__draft__"
                    ? t("appearance.artworkUi.ownAssignment")
                    : item
                      ? `${t(`appearance.targets.${item.targetKind}`)} · ${item.name}`
                      : t("appearance.artworkUi.builtIn")}
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="text-xs leading-5 text-text-secondary">
          {t("appearance.artworkUi.previewHelp")}
        </p>
        {!draft.isEnabled && (
          <p className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">
            {t("appearance.artworkUi.hiddenPreview")}
          </p>
        )}
        {source && (
          <p className="text-xs text-primary">
            {t("appearance.artworkUi.sourceCopy")}
          </p>
        )}
      </aside>
    </form>
  );
}
